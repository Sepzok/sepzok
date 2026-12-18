package app.sepzok.runtime.ondevice

import java.util.concurrent.Callable
import java.util.concurrent.ExecutionException
import java.util.concurrent.ExecutorService
import java.util.concurrent.Future
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException

/**
 * Caps automatic engine reloads after a crash. Stuck (hung JNI) never auto-restarts
 * and must not unload native objects until the abandoned call returns.
 */
class EngineRestartGuard(
    private val maxRestarts: Int = DEFAULT_MAX_RESTARTS,
    private val windowMs: Long = DEFAULT_WINDOW_MS,
) {
    @Volatile
    var stuck: Boolean = false
        private set

    private var windowStartMs = 0L
    private var restarts = 0

    @Synchronized
    fun canRestart(now: Long = System.currentTimeMillis()): Boolean {
        if (stuck) return false
        rollWindow(now)
        return restarts < maxRestarts
    }

    @Synchronized
    fun noteRestart(now: Long = System.currentTimeMillis()) {
        rollWindow(now)
        restarts += 1
    }

    @Synchronized
    fun noteSuccess() {
        restarts = 0
        windowStartMs = 0L
        stuck = false
    }

    fun markStuck() {
        stuck = true
    }

    @Synchronized
    fun restartCount(): Int = restarts

    @Synchronized
    fun resetForTests() {
        restarts = 0
        windowStartMs = 0L
        stuck = false
    }

    @Synchronized
    private fun rollWindow(now: Long) {
        if (windowStartMs == 0L || now - windowStartMs > windowMs) {
            restarts = 0
            windowStartMs = now
        }
    }

    companion object {
        const val DEFAULT_MAX_RESTARTS = 2
        const val DEFAULT_WINDOW_MS = 60_000L
        const val TTS_TIMEOUT_MS = 45_000L
        const val ASR_TIMEOUT_MS = 30_000L
        const val LLM_TIMEOUT_MS = 180_000L
        /** First vision encode (CPU mmproj) is slower than text prefill. */
        const val LLM_VISION_TIMEOUT_MS = 180_000L
        /** Wait after the soft timeout before cancel — do not hide a deadlock. */
        const val LLM_VISION_GRACE_MS = 60_000L

        fun llmChatTimeoutMs(imageCount: Int): Long =
            if (imageCount > 0) LLM_VISION_TIMEOUT_MS else LLM_TIMEOUT_MS

        fun llmChatGraceMs(imageCount: Int): Long =
            if (imageCount > 0) LLM_VISION_GRACE_MS else 0L
    }
}

/** Timed out, but [future] is still running — do not [Future.cancel]. */
class AbandonedCallException(
    val future: Future<*>,
) : TimeoutException("timed out")

object TimedCalls {
    fun <T> run(executor: ExecutorService, timeoutMs: Long, block: () -> T): T =
        run(executor, timeoutMs, 0L, block)

    fun <T> run(
        executor: ExecutorService,
        timeoutMs: Long,
        graceMs: Long,
        block: () -> T,
    ): T {
        val future = executor.submit(Callable { block() })
        try {
            return future.get(timeoutMs, TimeUnit.MILLISECONDS)
        } catch (e: TimeoutException) {
            if (graceMs > 0) {
                try {
                    return future.get(graceMs, TimeUnit.MILLISECONDS)
                } catch (_: TimeoutException) {
                    throw AbandonedCallException(future)
                }
            }
            throw AbandonedCallException(future)
        } catch (e: ExecutionException) {
            throw (e.cause ?: e)
        }
    }
}
