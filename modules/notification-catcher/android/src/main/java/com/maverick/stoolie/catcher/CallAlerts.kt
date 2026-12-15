// Call alerts: the moment a group posts a coin, Stoolie posts its own notification
// with that group's record. Runs inside the notification reader, so it works even
// when the app is closed.
//
// What leaves the phone: only the coin address and the call time, sent to Stoolie's
// price server (our Cloudflare Worker, which asks CoinGecko). Never the message text,
// the sender or the chat name.
//
// The rules mirror the app's TypeScript code (calls.ts, detect.ts, first-calls.ts,
// runup.ts). Group records come from the app: it saves them here each time it grades.

package com.maverick.stoolie.catcher

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONObject
import java.math.BigInteger
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.roundToInt

object CallAlerts {
  private const val PREFS = "stoolie_alerts"
  private const val CHANNEL = "call_alerts"
  private const val WORKER = "https://stoolie.stoolie-worker.workers.dev"
  private const val TELEGRAM = "org.telegram.messenger"
  private const val HOUR = 3_600_000L
  /** Only alert for calls sent in the last 30 minutes. Older catches (catch-up after a restart) stay quiet. */
  private const val FRESH_MS = 30 * 60_000L
  private const val CLOCK_SKEW_MS = 2 * 60_000L
  private const val MAX_COINS = 3
  private const val MAX_ALERTED = 3000

  private val net = Executors.newSingleThreadExecutor()

  private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun isOn(ctx: Context) = prefs(ctx).getBoolean("on", false)
  fun setOn(ctx: Context, on: Boolean) { prefs(ctx).edit().putBoolean("on", on).apply() }

  /** The app sends {records: {groupKey: {m, n, e}}, ignored: [groupKey]}. */
  fun setData(ctx: Context, json: String) { prefs(ctx).edit().putString("data", json).apply() }

  // ---- Same rules as calls.ts ----

  fun telegramChatId(chatKey: String): String? {
    Regex("^ndid_(-?)(\\d+)$").find(chatKey)?.let {
      return "${if (it.groupValues[1] == "-") "chat" else "user"}:${it.groupValues[2]}"
    }
    Regex("^tg(chat|user)(\\d+)(_\\d+)?$").find(chatKey)?.let { return "${it.groupValues[1]}:${it.groupValues[2]}" }
    return null
  }

  fun groupKey(app: String, chatKey: String, chatName: String): String {
    if (app == TELEGRAM) telegramChatId(chatKey)?.let { return "tg:$it" }
    if (chatKey.startsWith("$app:")) return "$app:name:${chatName.trim().lowercase()}"
    return "$app:$chatKey"
  }

  private fun callTime(messageTime: Long, caughtAt: Long): Long =
    if (messageTime > 0 && messageTime <= caughtAt + CLOCK_SKEW_MS) messageTime else caughtAt

  // ---- Same rules as detect.ts ----

  private const val B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
  private val CANDIDATE = Regex("(?<![1-9A-HJ-NP-Za-km-z])[1-9A-HJ-NP-Za-km-z]{32,44}(?![1-9A-HJ-NP-Za-km-z])")
  private val LINK_EXTRAS = Regex("([A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)+/[^\\s?#]*)[?#]\\S*")
  private val TICKER = Regex("(?<![A-Za-z0-9])\\$([A-Za-z][A-Za-z0-9]{1,9})(?![A-Za-z0-9])")

  private fun isSolanaAddress(s: String): Boolean {
    if (s.length < 32 || s.length > 44 || s.all { it == '1' }) return false
    var n = BigInteger.ZERO
    val b58 = BigInteger.valueOf(58)
    for (ch in s) {
      val v = B58.indexOf(ch)
      if (v < 0) return false
      n = n.multiply(b58).add(BigInteger.valueOf(v.toLong()))
    }
    val zeros = s.takeWhile { it == '1' }.length
    val bytes = if (n.signum() == 0) 0 else (n.bitLength() + 7) / 8
    return zeros + bytes == 32
  }

  fun findAddresses(text: String): List<String> =
    CANDIDATE.findAll(LINK_EXTRAS.replace(text, "$1")).map { it.value }.filter(::isSolanaAddress).distinct().toList()

  // ---- Called by the notification reader for each new coin message ----

  fun onCaught(ctx: Context, item: JSONObject) {
    if (!isOn(ctx)) return
    if (Build.VERSION.SDK_INT >= 33 &&
      ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return

    val app = item.getString("app")
    val chatName = item.getString("chatName")
    val group = groupKey(app, item.getString("chatKey"), chatName)
    val data = try { JSONObject(prefs(ctx).getString("data", "{}") ?: "{}") } catch (e: Exception) { JSONObject() }
    val ignored = data.optJSONArray("ignored")
    if (ignored != null && (0 until ignored.length()).any { ignored.optString(it) == group }) return

    val text = item.getString("text")
    val addresses = findAddresses(text)
    if (addresses.isEmpty() || addresses.size > MAX_COINS) return
    val caughtAt = item.getLong("caughtAt")
    val t = callTime(item.getLong("messageTime"), caughtAt)
    if (System.currentTimeMillis() - t > FRESH_MS) return

    // Everything else this phone caught recently, to find first posts and other groups.
    val all = CatchStore.items(ctx)
    val others = (0 until all.length()).map { all.getJSONObject(it) }.filter { it.optString("key") != item.getString("key") }

    for (coin in addresses) {
      // Only a group's FIRST post of a coin is a call. Later posts are brags or reminders.
      if (!markAlerted(ctx, "$group|$coin")) continue
      val earlier = others.filter { it.optString("text").contains(coin) }
      if (earlier.any { groupKey(it.optString("app"), it.optString("chatKey"), it.optString("chatName")) == group }) continue

      // Shill radar: the same coin in the user's other groups in the hour before.
      val elsewhere = earlier
        .map { Triple(groupKey(it.optString("app"), it.optString("chatKey"), it.optString("chatName")), it.optString("chatName"), callTime(it.optLong("messageTime"), it.optLong("caughtAt"))) }
        .filter { (g, _, at) -> g != group && t - at in 0..HOUR && ignored?.let { arr -> (0 until arr.length()).none { arr.optString(it) == g } } != false }
        .groupBy { it.first }
        .map { (_, posts) -> posts.minBy { it.third } }
        .sortedBy { it.third }

      val record = data.optJSONObject("records")?.optJSONObject(group)
      val ticker = TICKER.find(text)?.groupValues?.get(1)?.uppercase()
      net.execute { post(ctx, group, chatName, coin, ticker, t, record, elsewhere.map { it.second to it.third }) }
    }
  }

  /** Remembers which (group, coin) pairs already got an alert. Returns false if this one did. */
  @Synchronized
  private fun markAlerted(ctx: Context, id: String): Boolean {
    val p = prefs(ctx)
    val list = (p.getString("alerted", "") ?: "").split('\n').filter { it.isNotEmpty() }.toMutableList()
    if (id in list) return false
    list.add(id)
    while (list.size > MAX_ALERTED) list.removeAt(0)
    p.edit().putString("alerted", list.joinToString("\n")).apply()
    return true
  }

  // ---- Price before the post (same rules as runup.ts) ----

  private data class Before(val change: Double, val windowMs: Long, val symbol: String?)

  private fun fetchBefore(coin: String, t: Long): Before? {
    return try {
      val url = URL("$WORKER/cg/onchain/networks/solana/tokens/$coin/ohlcv/minute?before_timestamp=${t / 1000 + 60}&limit=100")
      val c = (url.openConnection() as HttpURLConnection).apply { connectTimeout = 15000; readTimeout = 15000 }
      if (c.responseCode != 200) return null
      val body = JSONObject(c.inputStream.bufferedReader().use { it.readText() })
      val symbol = body.optJSONObject("meta")?.optJSONObject("base")?.optString("symbol")?.removePrefix("$")?.takeIf { it.isNotEmpty() }
      val rows = body.optJSONObject("data")?.optJSONObject("attributes")?.optJSONArray("ohlcv_list") ?: return Before(0.0, 0, symbol)
      val candles = (0 until rows.length()).mapNotNull { i ->
        val r = rows.optJSONArray(i) ?: return@mapNotNull null
        val close = r.optDouble(4)
        if (close.isNaN() || close <= 0) null else r.optLong(0) * 1000 to close
      }.sortedBy { it.first }
      val entry = candles.lastOrNull { it.first <= t }?.second ?: return Before(0.0, 0, symbol)
      val first = candles.firstOrNull { it.first >= t - HOUR && it.first <= t } ?: return Before(0.0, 0, symbol)
      Before(entry / first.second - 1, t - first.first, symbol)
    } catch (e: Exception) {
      Log.w("StoolieAlerts", "No price before the call", e)
      null
    }
  }

  // ---- Words (same as the app's formatChange and windowWords) ----

  private fun change(c: Double): String {
    if (c >= 1) return String.format(java.util.Locale.US, "%.1fx", c + 1)
    val pct = (c * 100).roundToInt()
    return if (pct > 0) "+$pct%" else "$pct%".replace('-', '−')
  }

  private fun windowWords(ms: Long): String {
    val m = (ms / 60_000.0).roundToInt()
    return if (m >= 58) "the hour" else "the $m minutes"
  }

  private fun minutesAgo(ms: Long): String {
    val m = (ms / 60_000.0).roundToInt()
    return if (m <= 1) "a minute" else "$m minutes"
  }

  private fun post(
    ctx: Context, group: String, chatName: String, coin: String, ticker: String?, t: Long,
    record: JSONObject?, elsewhere: List<Pair<String, Long>>,
  ) {
    val before = fetchBefore(coin, t)
    val name = before?.symbol?.uppercase() ?: ticker ?: "${coin.take(4)}…${coin.takeLast(4)}"
    val lines = mutableListOf<String>()

    val n = record?.optInt("n", 0) ?: 0
    val m = record?.let { if (it.isNull("m")) null else it.optDouble("m") }
    lines += when {
      record == null -> "No record for this group yet."
      n == 0 || m == null -> "None of their calls is 24 hours old yet."
      record?.optBoolean("e", true) != false -> "Usual result 24 hours after their calls: ${change(m)}. Only $n checked so far."
      else -> "Usual result 24 hours after their calls: ${change(m)} ($n checked)."
    }

    if (before != null && before.windowMs >= 5 * 60_000 && abs(before.change) >= 0.05) {
      val amount = change(abs(before.change)).replace("+", "")
      lines += "${if (before.change > 0) "Already up" else "Down"} $amount in ${windowWords(before.windowMs)} before they posted."
    }

    when (elsewhere.size) {
      0 -> {}
      1 -> lines += "Also posted in ${elsewhere[0].first} ${minutesAgo(t - elsewhere[0].second)} earlier."
      else -> lines += "Also posted in ${elsewhere.size} of your other groups in the last hour. First: ${elsewhere[0].first}."
    }

    val title = "$chatName posted \$$name"
    val body = lines.joinToString("\n")
    show(ctx, (group + coin).hashCode(), title, body, group)
  }

  private fun show(ctx: Context, id: Int, title: String, body: String, group: String) {
    val nm = ctx.getSystemService(NotificationManager::class.java)
    if (nm.getNotificationChannel(CHANNEL) == null) {
      nm.createNotificationChannel(
        NotificationChannel(CHANNEL, "Call alerts", NotificationManager.IMPORTANCE_HIGH).apply {
          description = "When a group posts a coin, see that group's record."
        }
      )
    }
    // Tapping opens that group's page in Stoolie.
    val open = Intent(Intent.ACTION_VIEW, Uri.parse("stoolie://group/${Uri.encode(group)}")).setPackage(ctx.packageName)
    val tap = PendingIntent.getActivity(ctx, id, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    val n = NotificationCompat.Builder(ctx, CHANNEL)
      .setSmallIcon(R.drawable.stoolie_alert)
      .setContentTitle(title)
      .setContentText(body.lineSequence().first())
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setSubText("Stoolie")
      .setContentIntent(tap)
      .setAutoCancel(true)
      .setCategory(NotificationCompat.CATEGORY_RECOMMENDATION)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setGroup("stoolie_calls")
      .build()
    try {
      NotificationManagerCompat.from(ctx).notify(id, n)
    } catch (e: SecurityException) {
      Log.w("StoolieAlerts", "Not allowed to post", e)
    }
  }
}
