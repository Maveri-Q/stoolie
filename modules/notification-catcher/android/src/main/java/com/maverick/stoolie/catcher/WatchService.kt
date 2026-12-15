// Keeps Stoolie awake while it watches for calls.
//
// Why: phones like Xiaomi/Redmi (HyperOS) freeze or close apps soon after you leave them.
// The notification reader (CatcherService) lives inside the app, so a frozen app misses
// calls until it is opened again. A foreground service is Android's official way to say
// "this app is doing work for the user right now": the phone keeps it running, and Android
// shows a small, silent notification so the user always knows. Tapping it opens Stoolie.
//
// It reads nothing and sends nothing by itself. All reading stays in NotificationCatcher.kt.

package com.maverick.stoolie.catcher

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.service.notification.NotificationListenerService
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

class WatchService : Service() {
  companion object {
    private const val CHANNEL = "watching"
    private const val ID = 7001

    /** Starts the service if notification access is on. Safe to call often. */
    fun start(ctx: Context) {
      try {
        if (!CatcherService.hasAccess(ctx)) return
        val i = Intent(ctx, WatchService::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) ctx.startForegroundService(i) else ctx.startService(i)
      } catch (e: Exception) {
        // Android refuses to start it while the app is in the background. It starts next time the app opens.
        Log.w("StoolieCatcher", "Watch service not started", e)
      }
    }

    fun stop(ctx: Context) {
      ctx.stopService(Intent(ctx, WatchService::class.java))
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val nm = getSystemService(NotificationManager::class.java)
    if (nm.getNotificationChannel(CHANNEL) == null) {
      nm.createNotificationChannel(
        NotificationChannel(CHANNEL, "Watching for calls", NotificationManager.IMPORTANCE_MIN).apply {
          description = "Shows while Stoolie watches your chat apps for coin calls."
          setShowBadge(false)
        }
      )
    }
    val open = packageManager.getLaunchIntentForPackage(packageName)
    val tap = PendingIntent.getActivity(this, ID, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    val n = NotificationCompat.Builder(this, CHANNEL)
      .setSmallIcon(R.drawable.stoolie_alert)
      .setContentTitle("Watching your call groups")
      .setContentText("Your messages stay on this phone.")
      .setContentIntent(tap)
      .setOngoing(true)
      .setSilent(true)
      .setPriority(NotificationCompat.PRIORITY_MIN)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
      .build()
    try {
      val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0
      ServiceCompat.startForeground(this, ID, n, type)
    } catch (e: Exception) {
      Log.w("StoolieCatcher", "Could not stay in the foreground", e)
      stopSelf()
      return START_NOT_STICKY
    }
    // While we're here, make sure the reader is connected.
    try { NotificationListenerService.requestRebind(ComponentName(this, CatcherService::class.java)) } catch (_: Exception) {}
    return START_STICKY
  }
}
