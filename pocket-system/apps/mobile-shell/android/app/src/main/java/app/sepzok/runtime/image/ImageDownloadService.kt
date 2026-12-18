package app.sepzok.runtime.image

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import app.sepzok.runtime.BuildConfig
import app.sepzok.runtime.MainActivity
import app.sepzok.runtime.R

/** Foreground notice so leaving Settings does not cancel a 5GB image-pack download. */
class ImageDownloadService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
            return START_NOT_STICKY
        }
        ensureChannel()
        val notification =
            NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_download)
                .setContentTitle(getString(R.string.image_download_title))
                .setContentText(getString(R.string.image_download_text))
                .setOngoing(true)
                .setContentIntent(
                    PendingIntent.getActivity(
                        this,
                        0,
                        Intent(this, MainActivity::class.java),
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                    ),
                )
                .build()
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC,
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
        return START_STICKY
    }

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT < 26) return
        val mgr = getSystemService(NotificationManager::class.java) ?: return
        val channel =
            NotificationChannel(
                CHANNEL_ID,
                getString(R.string.image_download_channel_name),
                NotificationManager.IMPORTANCE_LOW,
            )
        channel.description = getString(R.string.image_download_channel_desc)
        mgr.createNotificationChannel(channel)
    }

    companion object {
        private const val CHANNEL_ID = "pocket-image-download"
        private const val NOTIFICATION_ID = 72021
        private val ACTION_STOP: String
            get() = BuildConfig.IMAGE_STOP_ACTION

        fun start(context: Context, packId: String) {
            val intent =
                Intent(context, ImageDownloadService::class.java).putExtra("packId", packId)
            ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context) {
            val intent = Intent(context, ImageDownloadService::class.java).setAction(ACTION_STOP)
            try {
                context.startService(intent)
            } catch (_: Exception) {
                context.stopService(Intent(context, ImageDownloadService::class.java))
            }
        }
    }
}
