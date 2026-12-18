package app.sepzok.runtime

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.webkit.WebResourceResponse
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.PrintWriter
import java.io.StringWriter
import java.nio.charset.StandardCharsets
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Central Android crash-containment entry points:
 * 1. Global uncaught exception policy (background Exception contained, Error forwarded).
 * 2. Guarded main-thread Looper loop with fuse (contains runtime UI Exceptions,
 *    never traps startup/lifecycle fatal crashes or infinite crash loops).
 * 3. Unified WebViewClient.shouldInterceptRequest & @JavascriptInterface wrappers
 *    so Chromium IO/Binder threads never abort the host process on Kotlin exceptions.
 */
object HostCrashGuard {
    private const val TAG = "HostCrashGuard"
    private const val MAX_STACK = 8_000
    internal const val FUSE_WINDOW_MS = 10_000L
    internal const val FUSE_MAX_ERRORS = 3

    private val mainLooperInstalled = AtomicBoolean(false)
    private val mainLoopPolicy = MainLoopPolicy()

    /**
     * Decide whether an uncaught exception reaching Thread.UncaughtExceptionHandler
     * must be forwarded to the OS default handler (which kills the process).
     *
     * Background non-Error exceptions are recorded and contained so a single worker
     * or third-party thread cannot crash the whole app. Errors (OOM, LinkageError,
     * VirtualMachineError) and main-thread escapes still forward to the OS handler.
     */
    internal fun shouldForwardToDefaultHandler(
        isMainThread: Boolean,
        error: Throwable,
    ): Boolean {
        if (error is Error) return true
        return isMainThread
    }

    /**
     * Pure, unit-testable fuse policy for the main-thread Looper guard.
     * Returns true when the error can be safely contained without leaving a
     * broken Activity or spinning in an infinite crash loop.
     */
    internal class MainLoopPolicy(
        private val windowMs: Long = FUSE_WINDOW_MS,
        private val maxErrorsInWindow: Int = FUSE_MAX_ERRORS,
    ) {
        private val timestamps = ArrayDeque<Long>()

        @Synchronized
        fun shouldContain(error: Throwable, nowMs: Long): Boolean {
            if (error is Error) return false
            if (isFatalStartupOrWindowError(error)) return false
            while (timestamps.isNotEmpty() && nowMs - timestamps.first() > windowMs) {
                timestamps.removeFirst()
            }
            if (timestamps.size >= maxErrorsInWindow) {
                return false
            }
            timestamps.addLast(nowMs)
            return true
        }

        @Synchronized
        fun reset() {
            timestamps.clear()
        }
    }

    internal fun isFatalStartupOrWindowError(error: Throwable): Boolean {
        var cur: Throwable? = error
        var depth = 0
        while (cur != null && depth < 8) {
            val name = cur.javaClass.name
            if (name.endsWith("BadTokenException") || name.endsWith("SuperNotCalledException")) {
                return true
            }
            for (frame in cur.stackTrace) {
                val cls = frame.className
                val method = frame.methodName
                if (cls == "android.app.ActivityThread" &&
                    (
                        method == "handleBindApplication" ||
                            method == "performLaunchActivity" ||
                            method == "handleLaunchActivity"
                    )
                ) {
                    return true
                }
            }
            cur = cur.cause
            depth += 1
        }
        return false
    }

    /**
     * Keep the main Looper alive on recoverable runtime UI exceptions.
     * Installed once from PocketApp.onCreate().
     */
    fun installMainLooperGuard(
        context: Context,
        onFatalEscape: ((Thread, Throwable) -> Unit)? = null,
    ) {
        if (!mainLooperInstalled.compareAndSet(false, true)) return
        val app = context.applicationContext
        Handler(Looper.getMainLooper()).post {
            while (true) {
                try {
                    Looper.loop()
                } catch (e: Throwable) {
                    val now = System.currentTimeMillis()
                    val contained = mainLoopPolicy.shouldContain(e, now)
                    val kind = if (contained) "uncaught_main" else "uncaught"
                    safeLogError("main looper exception contained=$contained", e)
                    NativeCrashLog.write(
                        app,
                        kind = kind,
                        message = e.message ?: e.javaClass.simpleName,
                        stack = stackOf(e),
                        extra =
                            JSONObject()
                                .put("thread", Thread.currentThread().name)
                                .put("contained", contained),
                    )
                    if (!contained) {
                        val escape = onFatalEscape
                        if (escape != null) {
                            escape(Thread.currentThread(), e)
                        } else {
                            throw e
                        }
                        return@post
                    }
                }
            }
        }
    }

    /**
     * Unified wrapper for WebViewClient.shouldInterceptRequest.
     * Runs on Chromium's IO thread; any uncaught throwable there aborts the process.
     */
    fun guardIntercept(
        context: Context?,
        surface: String,
        url: String? = null,
        onError: ((Throwable) -> Unit)? = null,
        fallback: (Throwable) -> WebResourceResponse? = { errorResponse(it) },
        block: () -> WebResourceResponse?,
    ): WebResourceResponse? {
        return try {
            block()
        } catch (t: Throwable) {
            safeLogError("shouldInterceptRequest failed surface=$surface url=${url.orEmpty()}", t)
            if (context != null) {
                NativeCrashLog.write(
                    context.applicationContext,
                    kind = "webview_intercept",
                    message = t.message ?: t.javaClass.simpleName,
                    stack = stackOf(t),
                    extra =
                        JSONObject()
                            .put("surface", surface)
                            .put("url", url.orEmpty().take(240)),
                )
            }
            try {
                onError?.invoke(t)
            } catch (_: Throwable) {
            }
            try {
                fallback(t)
            } catch (_: Throwable) {
                null
            }
        }
    }

    /**
     * Unified wrapper for @JavascriptInterface callbacks so malformed inputs or
     * unexpected state never propagate uncaught exceptions across the WebView bridge.
     */
    fun guardBridge(
        context: Context?,
        bridge: String,
        method: String,
        block: () -> Unit,
    ) {
        try {
            block()
        } catch (t: Throwable) {
            safeLogError("js bridge failed bridge=$bridge method=$method", t)
            if (context != null) {
                NativeCrashLog.write(
                    context.applicationContext,
                    kind = "bridge",
                    message = t.message ?: t.javaClass.simpleName,
                    stack = stackOf(t),
                    extra =
                        JSONObject()
                            .put("bridge", bridge)
                            .put("method", method),
                )
            }
        }
    }

    fun errorResponse(error: Throwable): WebResourceResponse {
        val msg = "Internal error: ${error.javaClass.simpleName}"
        val bytes = msg.toByteArray(StandardCharsets.UTF_8)
        return WebResourceResponse(
            "text/plain",
            "utf-8",
            500,
            "Internal Server Error",
            mapOf("Cache-Control" to "no-store"),
            ByteArrayInputStream(bytes),
        )
    }

    private fun safeLogError(message: String, error: Throwable) {
        try {
            Log.e(TAG, message, error)
        } catch (_: Throwable) {
        }
    }

    private fun stackOf(error: Throwable): String {
        val sw = StringWriter()
        error.printStackTrace(PrintWriter(sw))
        return sw.toString().take(MAX_STACK)
    }
}
