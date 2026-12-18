package app.sepzok.runtime.keepalive

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Looper
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import app.sepzok.runtime.MainActivity
import app.sepzok.runtime.R
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Ref-counted foreground-service keep-alive for Studio Agent / AI streams.
 * SPA talks via [SepzokAndroid.taskKeepAliveRpc].
 *
 * Uses [Context.getApplicationContext] so leases outlive the Activity.
 * Off the main thread, [start] waits briefly for [Service.startForeground]
 * confirmation so SPA never receives a token when FGS failed.
 * On the main thread (WebView bridge sometimes invokes there) it returns the
 * token immediately — awaiting would deadlock [Service.onStartCommand].
 */
class TaskKeepAliveCore(
    appContext: Context,
) {
    private val context = appContext.applicationContext
    private val lock = Any()
    private var foregroundConfirmed = false
    private val tokens = LinkedHashMap<String, TokenEntry>()

    fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "start" -> ok(start(body))
                "update" -> ok(update(body))
                "stop" -> ok(stop(body))
                "stopAll" -> ok(stopAll())
                "available" ->
                    ok(available())
                else -> err(400, "未知任务保活方法：$method")
            }
        } catch (e: KeepAliveException) {
            err(e.status, e.message ?: "任务保活失败")
        } catch (e: Throwable) {
            Log.e(TAG, "taskKeepAliveRpc failed", e)
            err(500, "任务保活异常，请稍后再试")
        }
    }

    /**
     * Mutate [tokens] under [lock], then notify the lease-count listener
     * *outside* the lock (MainActivity must not re-enter [hasActiveLeases]).
     */
    private fun <T> mutateTokens(block: () -> T): T {
        var count = 0
        try {
            val result: T
            synchronized(lock) {
                try {
                    result = block()
                } finally {
                    count = tokens.size
                }
            }
            return result
        } finally {
            emitLeaseCount(count)
        }
    }

    /** Called from [TaskKeepAliveService.onTimeout] — clear leases and drop the shade item. */
    fun onServiceTimeout() {
        mutateTokens {
            tokens.clear()
            activeInstance = null
            stopServiceLocked()
        }
        Log.w(TAG, "dataSync FGS timed out; cleared keep-alive leases")
    }

    fun onStartForegroundSucceeded(token: String?) {
        val key = token?.trim().orEmpty()
        if (key.isEmpty()) return
        synchronized(lock) {
            if (tokens.containsKey(key)) foregroundConfirmed = true
            pendingStarts[key]?.complete(foregroundConfirmed)
        }
        Log.i(TAG, "startForeground confirmed token=$key")
    }

    /**
     * [TaskKeepAliveService] failed [Service.startForeground].
     * Completes any pending start wait and rolls back that lease.
     */
    fun onStartForegroundFailed(token: String?) {
        val key = token?.trim().orEmpty()
        if (key.isNotEmpty()) {
            pendingStarts[key]?.complete(false)
        }
        mutateTokens {
            foregroundConfirmed = false
            if (key.isNotEmpty()) {
                tokens.remove(key)
            }
            if (tokens.isEmpty()) {
                activeInstance = null
                stopServiceLocked()
            } else {
                applyPresentationLocked()
                // Restart FGS for remaining leases (best-effort; not awaiting confirm).
                try {
                    startServiceIntentLocked(tokens.keys.lastOrNull())
                } catch (e: Throwable) {
                    Log.w(TAG, "restart after startForeground failure failed", e)
                }
                publishNotificationLocked()
            }
        }
        Log.w(TAG, "startForeground failed; rolled back token=${token ?: "?"}")
    }

    private fun start(body: JSONObject): JSONObject {
        val kind = body.optString("kind").trim().ifEmpty { KIND_AI_STREAM }
        if (kind != KIND_STUDIO && kind != KIND_AI_STREAM && kind != KIND_LIGHT_APP) {
            throw KeepAliveException(400, "start 需要 kind=studio-agent|ai-stream|light-app")
        }
        val title =
            body.optString("title").trim().ifEmpty {
                defaultTitle(kind)
            }
        val text = body.optString("text").trim()
        val appId = body.optString("appId").trim()
        val progress = readProgress(body)
        val token = UUID.randomUUID().toString()
        val onMain = Looper.myLooper() == Looper.getMainLooper()
        val pending = if (onMain) null else PendingStart()
        if (pending != null) pendingStarts[token] = pending

        try {
            mutateTokens {
                tokens[token] = TokenEntry(kind, title, text, appId, progress)
                activeInstance = this
                applyPresentationLocked()
                // A running FGS can cover overlapping Studio / stream leases.
                // Restarting it after Home can be denied by Android.
                if (foregroundConfirmed) {
                    publishNotificationLocked()
                    pending?.complete(true)
                    return@mutateTokens
                }
                try {
                    startServiceIntentLocked(token)
                } catch (e: Throwable) {
                    tokens.remove(token)
                    if (tokens.isEmpty()) activeInstance = null else applyPresentationLocked()
                    val msg = e.message ?: e.javaClass.simpleName
                    Log.w(TAG, "startForegroundService failed: $msg", e)
                    throw KeepAliveException(403, "无法启动前台保活服务：$msg")
                }
            }

            if (onMain) {
                val count = synchronized(lock) { tokens.size }
                Log.i(
                    TAG,
                    "start optimistic on main thread token=$token kind=$kind count=$count",
                )
                return JSONObject()
                    .put("token", token)
                    .put("count", count)
                    .put("kind", kind)
            }

            val confirmed = pending!!.await(START_FOREGROUND_TIMEOUT_MS)
            if (!confirmed) {
                mutateTokens {
                    tokens.remove(token)
                    if (tokens.isEmpty()) {
                        activeInstance = null
                        stopServiceLocked()
                    } else {
                        applyPresentationLocked()
                        publishNotificationLocked()
                    }
                }
                Log.w(
                    TAG,
                    "startForeground confirm failed or timed out token=$token kind=$kind",
                )
                throw KeepAliveException(403, "前台保活服务未能进入前台（startForeground 失败或超时）")
            }

            synchronized(lock) {
                Log.i(TAG, "start confirmed token=$token kind=$kind count=${tokens.size}")
                return JSONObject()
                    .put("token", token)
                    .put("count", tokens.size)
                    .put("kind", kind)
            }
        } finally {
            pendingStarts.remove(token)
        }
    }

    private fun update(body: JSONObject): JSONObject {
        val token = body.optString("token").trim()
        if (token.isEmpty()) throw KeepAliveException(400, "update 需要 token")
        synchronized(lock) {
            val entry = tokens[token] ?: throw KeepAliveException(404, "未知保活 token")
            val title = body.optString("title").trim()
            val text = body.optString("text").trim()
            if (title.isNotEmpty()) entry.title = title
            if (body.has("text")) entry.text = text
            if (body.has("progress")) entry.progress = readProgress(body)
            applyPresentationLocked()
            publishNotificationLocked()
            return JSONObject()
                .put("token", token)
                .put("count", tokens.size)
        }
    }

    private fun stop(body: JSONObject): JSONObject {
        val token = body.optString("token").trim()
        if (token.isEmpty()) throw KeepAliveException(400, "stop 需要 token")
        return mutateTokens {
            val removed = tokens.remove(token) != null
            if (tokens.isEmpty()) {
                activeInstance = null
                stopServiceLocked()
            } else {
                applyPresentationLocked()
                publishNotificationLocked()
            }
            Log.i(TAG, "stop token=$token removed=$removed count=${tokens.size}")
            JSONObject()
                .put("stopped", removed)
                .put("count", tokens.size)
        }
    }

    /** Drop every lease (WebView remount lost JS tokens). */
    private fun stopAll(): JSONObject {
        return mutateTokens {
            val n = tokens.size
            tokens.clear()
            activeInstance = null
            stopServiceLocked()
            Log.i(TAG, "stopAll cleared=$n")
            JSONObject().put("stopped", n).put("count", 0)
        }
    }

    /**
     * When no leases remain, cancel any leftover shade item. Querying
     * available() must not keep an ongoing notification up with count=0.
     */
    private fun available(): JSONObject {
        val count = synchronized(lock) {
            if (tokens.isEmpty()) stopServiceLocked()
            tokens.size
        }
        return JSONObject()
            .put("available", true)
            .put("persistent", true)
            .put("count", count)
    }

    private fun applyPresentationLocked() {
        val studio = tokens.values.firstOrNull { it.kind == KIND_STUDIO }
        val chosen = studio ?: tokens.values.lastOrNull() ?: return
        setPresentation(
            chosen.title.ifEmpty { defaultTitle(chosen.kind) },
            chosen.text,
            chosen.kind,
            chosen.appId,
            chosen.progress,
        )
    }

    private fun startServiceIntentLocked(token: String?) {
        val intent =
            Intent(context, TaskKeepAliveService::class.java)
                .putExtra(TaskKeepAliveService.EXTRA_TITLE, presentationTitle)
                .putExtra(TaskKeepAliveService.EXTRA_TEXT, presentationText)
                .putExtra(TaskKeepAliveService.EXTRA_TOKEN, token.orEmpty())
        ContextCompat.startForegroundService(context, intent)
    }

    private fun stopServiceLocked() {
        foregroundConfirmed = false
        try {
            context.stopService(Intent(context, TaskKeepAliveService::class.java))
        } catch (e: Throwable) {
            Log.w(TAG, "stopService failed", e)
        }
        try {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.cancel(TaskKeepAliveService.NOTIFICATION_ID)
        } catch (e: Throwable) {
            Log.w(TAG, "cancel notification failed", e)
        }
    }

    private fun publishNotificationLocked() {
        try {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.notify(
                TaskKeepAliveService.NOTIFICATION_ID,
                buildNotification(
                    context,
                    presentationTitle,
                    presentationText,
                    presentationAppId,
                    presentationProgress,
                ),
            )
        } catch (e: Throwable) {
            Log.w(TAG, "notify update failed", e)
        }
    }

    private fun defaultTitle(kind: String): String {
        return when (kind) {
            KIND_STUDIO -> context.getString(R.string.task_keepalive_title_studio)
            KIND_LIGHT_APP -> context.getString(R.string.task_keepalive_title_app)
            else -> context.getString(R.string.task_keepalive_title_stream)
        }
    }

    private fun readProgress(body: JSONObject): Int? {
        if (!body.has("progress") || body.isNull("progress")) return null
        return body.optInt("progress").coerceIn(0, 100)
    }

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(status: Int, message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()

    private data class TokenEntry(
        val kind: String,
        var title: String,
        var text: String,
        var appId: String = "",
        var progress: Int? = null,
    )

    private class KeepAliveException(
        val status: Int,
        message: String,
    ) : Exception(message)

    private class PendingStart {
        private val latch = CountDownLatch(1)
        private val ok = AtomicBoolean(false)

        fun complete(success: Boolean) {
            ok.set(success)
            latch.countDown()
        }

        fun await(timeoutMs: Long): Boolean {
            val signaled = latch.await(timeoutMs, TimeUnit.MILLISECONDS)
            return signaled && ok.get()
        }
    }

    companion object {
        private const val TAG = "TaskKeepAlive"
        private const val START_FOREGROUND_TIMEOUT_MS = 3_000L
        const val KIND_STUDIO = "studio-agent"
        const val KIND_AI_STREAM = "ai-stream"
        const val KIND_LIGHT_APP = "light-app"
        const val CHANNEL_ID = "zaoget_task_keepalive"

        private val pendingStarts = ConcurrentHashMap<String, PendingStart>()

        @Volatile
        private var leaseCountListener: ((Int) -> Unit)? = null

        fun setLeaseCountListener(listener: ((Int) -> Unit)?) {
            leaseCountListener = listener
        }

        fun clearLeaseCountListener(listener: ((Int) -> Unit)?) {
            if (leaseCountListener === listener) {
                leaseCountListener = null
            }
        }

        @Volatile
        private var webViewResumeListener: (() -> Unit)? = null

        fun setWebViewResumeListener(listener: (() -> Unit)?) {
            webViewResumeListener = listener
        }

        fun clearWebViewResumeListener(listener: (() -> Unit)?) {
            if (webViewResumeListener === listener) {
                webViewResumeListener = null
            }
        }

        fun requestWebViewResume() {
            webViewResumeListener?.invoke()
        }

        private fun emitLeaseCount(count: Int) {
            leaseCountListener?.invoke(count)
        }

        @Volatile
        var presentationTitle: String = ""
            private set

        @Volatile
        var presentationText: String = ""
            private set

        @Volatile
        var presentationKind: String = KIND_AI_STREAM
            private set

        @Volatile
        var presentationAppId: String = ""
            private set

        @Volatile
        var presentationProgress: Int? = null
            private set

        @Volatile
        private var activeInstance: TaskKeepAliveCore? = null

        fun hasActiveLeases(): Boolean {
            val core = activeInstance ?: return false
            return synchronized(core.lock) { core.tokens.isNotEmpty() }
        }

        private fun setPresentation(
            title: String,
            text: String,
            kind: String,
            appId: String = "",
            progress: Int? = null,
        ) {
            presentationTitle = title
            presentationText = text
            presentationKind = kind
            presentationAppId = appId
            presentationProgress = progress
        }

        fun notifyTimeoutFromService() {
            activeInstance?.onServiceTimeout()
        }

        fun notifyStartForegroundSucceeded(token: String?) {
            activeInstance?.onStartForegroundSucceeded(token)
        }

        fun notifyStartForegroundFailed(token: String?) {
            activeInstance?.onStartForegroundFailed(token)
        }

        fun ensureChannel(context: Context) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val existing = nm.getNotificationChannel(CHANNEL_ID)
            if (existing != null) return
            val channel =
                NotificationChannel(
                    CHANNEL_ID,
                    context.getString(R.string.task_keepalive_channel_name),
                    NotificationManager.IMPORTANCE_DEFAULT,
                ).apply {
                    description = context.getString(R.string.task_keepalive_channel_desc)
                    setShowBadge(false)
                    enableVibration(false)
                }
            nm.createNotificationChannel(channel)
        }

        fun buildNotification(
            context: Context,
            title: String,
            text: String,
            openAppId: String = presentationAppId,
            progress: Int? = presentationProgress,
        ): Notification {
            ensureChannel(context)
            val launch =
                Intent(context, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                    if (openAppId.isNotBlank()) {
                        putExtra(MainActivity.EXTRA_OPEN, openAppId)
                    }
                }
            val piFlags =
                PendingIntent.FLAG_UPDATE_CURRENT or
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        PendingIntent.FLAG_IMMUTABLE
                    } else {
                        0
                    }
            val contentPi =
                PendingIntent.getActivity(context, 0, launch, piFlags)
            val body =
                text.ifEmpty {
                    context.getString(R.string.task_keepalive_default_text)
                }
            val builder =
                NotificationCompat.Builder(context, CHANNEL_ID)
                    .setSmallIcon(android.R.drawable.ic_popup_sync)
                    .setContentTitle(title.ifEmpty { context.getString(R.string.app_name) })
                    .setContentText(body)
                    .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                    .setOngoing(true)
                    .setOnlyAlertOnce(true)
                    .setCategory(NotificationCompat.CATEGORY_SERVICE)
                    .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                    .setContentIntent(contentPi)
                    .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            if (progress != null) {
                builder.setProgress(100, progress.coerceIn(0, 100), false)
            }
            return builder.build()
        }

        fun startForegroundWithType(service: Service, notification: Notification) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                service.startForeground(
                    TaskKeepAliveService.NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC,
                )
            } else {
                @Suppress("DEPRECATION")
                service.startForeground(TaskKeepAliveService.NOTIFICATION_ID, notification)
            }
        }
    }
}
