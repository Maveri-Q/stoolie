// ALL of Stoolie's notification-reading code is in this one file.
//
// What it does:
//   1. Android hands us each new notification, but only after the user turns on
//      Notification Access for Stoolie in system settings.
//   2. We ignore every app the user has not picked (for example: only Telegram).
//   3. We ignore every message that does not look like it has a coin in it
//      (a Solana address or a $TICKER). Those messages are never stored.
//   4. Messages that pass are saved on this phone only, and shown in the app.
//
// What it never does: send message text anywhere, read the clipboard, reply,
// dismiss notifications, or touch money. There is no network code in this file.
// Call alerts (Stoolie's own notification with the group's record) live in CallAlerts.kt.

package com.maverick.stoolie.catcher

import android.app.Notification
import android.content.ClipData
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log
import androidx.core.content.FileProvider
import java.io.File
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray
import org.json.JSONObject

/** Saves caught messages and the user's app choices on the phone (private app storage). */
object CatchStore {
  private const val PREFS = "stoolie_catcher"
  private const val KEY_ITEMS = "items"
  private const val KEY_APPS = "watched_apps"
  private const val MAX_ITEMS = 300

  /** Set while the app is open, so new catches show up straight away. */
  @Volatile var listener: ((Map<String, Any?>) -> Unit)? = null

  /** Goes up by one for every new catch. The app checks it to spot anything it missed. */
  @Volatile var version = 0

  private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun watchedApps(ctx: Context): Set<String> =
    prefs(ctx).getStringSet(KEY_APPS, emptySet())?.toSet() ?: emptySet()

  fun setWatchedApps(ctx: Context, apps: List<String>) {
    prefs(ctx).edit().putStringSet(KEY_APPS, apps.toSet()).apply()
  }

  // Kept in memory after the first read, so a new message never unpacks the whole list.
  // Storage is written on a background thread, at most every SAVE_DELAY_MS.
  private const val SAVE_DELAY_MS = 1500L
  private var cache: ArrayList<JSONObject>? = null
  private val keys = HashSet<String>()
  private var saveQueued = false

  /** Background thread for all reading work, so the phone's screen never waits on us. */
  val worker: Handler by lazy { Handler(HandlerThread("StoolieCatcher").apply { start() }.looper) }

  @Synchronized
  private fun load(ctx: Context): ArrayList<JSONObject> {
    cache?.let { return it }
    val list = ArrayList<JSONObject>()
    try {
      val raw = JSONArray(prefs(ctx).getString(KEY_ITEMS, "[]"))
      for (i in 0 until raw.length()) list.add(raw.getJSONObject(i))
    } catch (e: Exception) {
      Log.w("StoolieCatcher", "Saved list unreadable, starting fresh", e)
    }
    keys.clear()
    list.forEach { keys.add(it.optString("key")) }
    cache = list
    return list
  }

  @Synchronized
  fun items(ctx: Context): JSONArray = JSONArray(load(ctx))

  /** Adds one caught message. Returns false if we already have it. */
  @Synchronized
  fun add(ctx: Context, item: JSONObject): Boolean {
    val list = load(ctx)
    if (!keys.add(item.getString("key"))) return false
    list.add(item)
    version++
    while (list.size > MAX_ITEMS) keys.remove(list.removeAt(0).optString("key"))
    scheduleSave(ctx)
    return true
  }

  @Synchronized
  private fun scheduleSave(ctx: Context) {
    if (saveQueued) return
    saveQueued = true
    val app = ctx.applicationContext
    worker.postDelayed({
      val text = synchronized(this) {
        saveQueued = false
        JSONArray(cache ?: emptyList<JSONObject>()).toString()
      }
      prefs(app).edit().putString(KEY_ITEMS, text).apply()
    }, SAVE_DELAY_MS)
  }

  @Synchronized
  fun clear(ctx: Context) {
    load(ctx).clear()
    keys.clear()
    prefs(ctx).edit().putString(KEY_ITEMS, "[]").apply()
  }
}

internal fun JSONObject.toMap(): Map<String, Any?> =
  keys().asSequence().associateWith { k -> get(k).takeUnless { it == JSONObject.NULL } }

/** The part Android talks to. It runs only while Notification Access is on. */
class CatcherService : NotificationListenerService() {
  companion object {
    // Rough first filter. The exact check (is it a real Solana address?) runs in
    // src/detect.ts. This one only decides whether a message is worth keeping.
    private val COIN_HINT = Regex("[1-9A-HJ-NP-Za-km-z]{32,44}|\\$[A-Za-z][A-Za-z0-9]{1,9}")

    /** Is Notification Access turned on for Stoolie? */
    fun hasAccess(ctx: Context): Boolean {
      val enabled = Settings.Secure.getString(ctx.contentResolver, "enabled_notification_listeners") ?: ""
      return enabled.split(":").any { ComponentName.unflattenFromString(it)?.packageName == ctx.packageName }
    }

    /** Asks Android to connect the reader (if access is on) and keeps the app awake to watch. */
    fun reconnect(ctx: Context) {
      if (!hasAccess(ctx)) { WatchService.stop(ctx); return }
      try {
        NotificationListenerService.requestRebind(ComponentName(ctx, CatcherService::class.java))
      } catch (e: Exception) {
        Log.w("StoolieCatcher", "Reconnect failed", e)
      }
      WatchService.start(ctx)
    }
  }

  // Called when Android (re)connects the reader: after turning access on, after a
  // restart, or after an app update. Check what's already on screen so calls that
  // arrived while we were disconnected aren't lost. Repeats are skipped by CatchStore.
  override fun onListenerConnected() {
    val ctx = applicationContext
    val now = try { activeNotifications?.toList() ?: emptyList() } catch (e: Exception) {
      Log.w("StoolieCatcher", "Catch-up failed", e); emptyList()
    }
    CatchStore.worker.post { now.forEach { handle(ctx, it) } }
  }

  // Android (or a phone maker's battery saver) can cut the reader off. Ask to be
  // connected again, or it stays off until the user turns access off and on.
  override fun onListenerDisconnected() {
    Log.w("StoolieCatcher", "Reader disconnected, asking Android to reconnect")
    try {
      requestRebind(ComponentName(applicationContext, CatcherService::class.java))
    } catch (e: Exception) {
      Log.w("StoolieCatcher", "Reconnect request failed", e)
    }
  }

  override fun onNotificationPosted(sbn: StatusBarNotification) {
    // Android calls this on the phone's screen thread. Do all the work in the background.
    val ctx = applicationContext
    CatchStore.worker.post { handle(ctx, sbn) }
  }

  private fun handle(ctx: Context, sbn: StatusBarNotification) {
    try {
      if (sbn.packageName !in CatchStore.watchedApps(ctx)) return
      val n = sbn.notification
      // Summary notifications ("120 new messages from 9 chats") mix many chats
      // together, so we can't tell which group said what. Skip them.
      if (n.flags and Notification.FLAG_GROUP_SUMMARY != 0) return

      val ex = n.extras
      val title = ex.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
      val chatName = ex.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE)?.toString() ?: title
      val chatKey = n.shortcutId
        ?: ex.getBundle("android.wearable.EXTENSIONS")?.getString("dismissalId")
        ?: "${sbn.packageName}:${sbn.id}:${sbn.tag ?: ""}"
      val isGroup = ex.getBoolean(Notification.EXTRA_IS_GROUP_CONVERSATION)

      // Chat apps put each message in a list with its own sender and time.
      data class Msg(val text: String, val sender: String?, val time: Long)
      val msgs = mutableListOf<Msg>()
      @Suppress("DEPRECATION")
      ex.getParcelableArray(Notification.EXTRA_MESSAGES)?.forEach { p ->
        val b = p as? Bundle ?: return@forEach
        val text = b.getCharSequence("text")?.toString() ?: return@forEach
        msgs.add(Msg(text, b.getCharSequence("sender")?.toString(), b.getLong("time", n.`when`)))
      }
      if (msgs.isEmpty()) {
        val text = (ex.getCharSequence(Notification.EXTRA_BIG_TEXT)
          ?: ex.getCharSequence(Notification.EXTRA_TEXT))?.toString()
        if (text != null) msgs.add(Msg(text, null, n.`when`))
      }

      for (m in msgs) {
        if (!COIN_HINT.containsMatchIn(m.text)) continue
        val item = JSONObject()
          .put("key", "${sbn.packageName}|$chatKey|${m.time}|${m.text.hashCode()}")
          .put("app", sbn.packageName)
          .put("chatKey", chatKey)
          .put("chatName", chatName)
          .put("isGroup", isGroup)
          .put("sender", m.sender ?: JSONObject.NULL)
          .put("text", m.text)
          .put("messageTime", m.time)
          .put("caughtAt", System.currentTimeMillis())
        if (CatchStore.add(ctx, item)) {
          CatchStore.listener?.invoke(item.toMap())
          try { CallAlerts.onCaught(ctx, item) } catch (e: Exception) { Log.w("StoolieAlerts", "Alert skipped", e) }
        }
      }
    } catch (e: Exception) {
      // Never crash the phone's notification system over one odd notification.
      Log.w("StoolieCatcher", "Skipped a notification", e)
    }
  }
}

/** The part the app's JavaScript talks to. */
/** The text from a Share intent, capped so a huge share can't slow the app. */
private fun sharedText(intent: Intent?): String? {
  if (intent?.action != Intent.ACTION_SEND || intent.type?.startsWith("text/") != true) return null
  val text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()?.trim()
  return if (text.isNullOrEmpty()) null else text.take(4000)
}

class NotificationCatcherModule : Module() {
  private val emit: (Map<String, Any?>) -> Unit = { sendEvent("onCaught", it) }

  private val ctx: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun launch(intent: Intent) {
    val activity = appContext.currentActivity
    if (activity != null) activity.startActivity(intent)
    else ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  override fun definition() = ModuleDefinition {
    Name("NotificationCatcher")
    Events("onCaught", "onShared")

    // When Android rebuilds the app screen, the new module can start before the old one stops.
    // Only clear the listener if it is still ours, or the new screen would stop getting calls.
    OnCreate {
      CatchStore.listener = emit
      // Each time the app opens, make sure the reader is connected and the app stays awake to
      // watch. After an app update or a phone maker's cleanup, Android may leave it off.
      CatcherService.reconnect(ctx)
    }
    OnDestroy { if (CatchStore.listener === emit) CatchStore.listener = null }

    // Share to Stoolie while the app is already open.
    OnNewIntent { intent ->
      val text = sharedText(intent) ?: return@OnNewIntent
      appContext.currentActivity?.intent = intent
      sendEvent("onShared", mapOf("text" to text))
    }

    /** Text shared to Stoolie that hasn't been handled yet, or null. Handles it, so it is returned once. */
    /**
     * Shares a picture (a file in the app's cache) with a caption, through Android's share menu.
     * Uses the file provider that expo-sharing adds. ClipData here only passes read access to the
     * picked app; it is not the clipboard.
     */
    Function("shareImage") { path: String, text: String, title: String ->
      val file = File(Uri.parse(path).path ?: path)
      val uri = FileProvider.getUriForFile(ctx, "${ctx.packageName}.SharingFileProvider", file)
      val send = Intent(Intent.ACTION_SEND)
        .setType("image/png")
        .putExtra(Intent.EXTRA_STREAM, uri)
        .putExtra(Intent.EXTRA_TEXT, text)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      send.clipData = ClipData.newRawUri("", uri)
      launch(Intent.createChooser(send, title).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
    }

    Function("takeSharedText") {
      val activity = appContext.currentActivity ?: return@Function null
      val text = sharedText(activity.intent) ?: return@Function null
      activity.intent = Intent(activity.intent).setAction(Intent.ACTION_MAIN).also { it.removeExtra(Intent.EXTRA_TEXT) }
      text
    }

    /** Is Notification Access turned on for Stoolie? */
    Function("hasAccess") { CatcherService.hasAccess(ctx) }

    /** Connects the reader again and keeps Stoolie awake to watch. The app calls it whenever it comes to the front. */
    Function("reconnect") { CatcherService.reconnect(ctx) }

    /** Opens the system screen where the user turns access on or off. */
    Function("openAccessSettings") {
      val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(
          Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
          ComponentName(ctx, CatcherService::class.java).flattenToString()
        )
      } else {
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
      }
      launch(intent)
    }

    /** Opens Stoolie's App info page (needed to allow "restricted settings"). */
    Function("openAppInfo") {
      launch(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx.packageName}")))
    }

    Function("getWatchedApps") { CatchStore.watchedApps(ctx).toList() }

    Function("setWatchedApps") { apps: List<String> -> CatchStore.setWatchedApps(ctx, apps) }

    /** Changes whenever something new is caught. Cheap to ask often. */
    Function("caughtVersion") { CatchStore.version }

    Function("getCaught") {
      val all = CatchStore.items(ctx)
      (0 until all.length()).map { all.getJSONObject(it).toMap() }
    }

    Function("clearCaught") { CatchStore.clear(ctx) }

    /** Call alerts on or off. Android 13+ also needs the notification permission, asked by the app. */
    Function("alertsOn") { CallAlerts.isOn(ctx) }
    Function("setAlertsOn") { on: Boolean -> CallAlerts.setOn(ctx, on) }

    /** Group records for the alerts, saved by the app after grading. JSON, no message text. */
    Function("setAlertData") { json: String -> CallAlerts.setData(ctx, json) }
  }
}
