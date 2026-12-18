package app.sepzok.runtime.keepalive

import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.util.Log

/**
 * Ongoing dataSync foreground service so Studio Agent / AI streams are less
 * likely to be process-killed while the user switches apps.
 *
 * Also ticks [android.webkit.WebView.onResume]/[android.webkit.WebView.resumeTimers]
 * so Chromium does not freeze the Agent loop the moment the activity window is hidden.
 */
class TaskKeepAliveService : Service() {
    private var cpuWakeLock: PowerManager.WakeLock? = null
    private val resumeHandler = Handler(Looper.getMainLooper())
    private val resumeTick =
        object : Runnable {
            override fun run() {
                TaskKeepAliveCore.requestWebViewResume()
                resumeHandler.postDelayed(this, KeepAliveWebViewPolicy.RESUME_TICK_MS)
            }
        }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val token = intent?.getStringExtra(EXTRA_TOKEN)
        val title =
            intent?.getStringExtra(EXTRA_TITLE)?.takeIf { it.isNotBlank() }
                ?: TaskKeepAliveCore.presentationTitle.ifBlank {
                    getString(app.sepzok.runtime.R.string.task_keepalive_title_studio)
                }
        val text =
            intent?.getStringExtra(EXTRA_TEXT)
                ?: TaskKeepAliveCore.presentationText
        val notification = TaskKeepAliveCore.buildNotification(this, title, text)
        try {
            TaskKeepAliveCore.startForegroundWithType(this, notification)
            Log.i(TAG, "startForeground ok token=${token ?: "?"}")
            TaskKeepAliveCore.notifyStartForegroundSucceeded(token)
            try {
                acquireCpuWakeLock()
            } catch (e: Throwable) {
                Log.w(TAG, "CPU wake lock failed; foreground service still running", e)
            }
            startResumeTick()
        } catch (e: Throwable) {
            Log.e(TAG, "startForeground failed", e)
            stopResumeTick()
            releaseCpuWakeLock()
            TaskKeepAliveCore.notifyStartForegroundFailed(token)
            stopSelf()
            return START_NOT_STICKY
        }
        return START_NOT_STICKY
    }

    /**
     * Android 15+ dataSync quota exhausted. Must stop promptly.
     */
    override fun onTimeout(startId: Int, fgsType: Int) {
        Log.w(TAG, "onTimeout startId=$startId fgsType=$fgsType")
        TaskKeepAliveCore.notifyTimeoutFromService()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        stopResumeTick()
        releaseCpuWakeLock()
        try {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } catch (e: Throwable) {
            Log.w(TAG, "stopForeground failed", e)
        }
        super.onDestroy()
    }

    private fun startResumeTick() {
        resumeHandler.removeCallbacks(resumeTick)
        resumeHandler.post(resumeTick)
    }

    private fun stopResumeTick() {
        resumeHandler.removeCallbacks(resumeTick)
    }

    private fun acquireCpuWakeLock() {
        if (cpuWakeLock?.isHeld == true) return
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        val lock =
            pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, WAKE_LOCK_TAG).apply {
                setReferenceCounted(false)
            }
        @Suppress("DEPRECATION")
        lock.acquire()
        cpuWakeLock = lock
    }

    private fun releaseCpuWakeLock() {
        val lock = cpuWakeLock
        cpuWakeLock = null
        if (lock?.isHeld == true) {
            try {
                lock.release()
            } catch (e: Throwable) {
                Log.w(TAG, "release wake lock failed", e)
            }
        }
    }

    companion object {
        private const val TAG = "TaskKeepAliveSvc"
        private const val WAKE_LOCK_TAG = "sepzap:task-keepalive"
        const val NOTIFICATION_ID = 71001
        const val EXTRA_TITLE = "title"
        const val EXTRA_TEXT = "text"
        const val EXTRA_TOKEN = "token"
    }
}
