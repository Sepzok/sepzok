package app.sepzok.runtime.studio

import java.io.IOException
import java.net.ConnectException
import java.net.SocketTimeoutException

/**
 * Socket RST / stale keep-alive — same family as web [isSocketAbortText].
 * User cancel is [StudioAgentAbortException], not this.
 */
object StudioLlmTransient {
    const val LOOP_MAX_ATTEMPTS = 4
    /** Same ladder as web AGENT_TRANSIENT_BACKOFF_MS (ms). */
    val BACKOFF_MS = longArrayOf(2000L, 6000L, 12000L)

    fun isSocketAbortMessage(raw: String?): Boolean {
        if (raw.isNullOrBlank()) return false
        val blob = raw
        return blob.contains("Software caused connection abort", ignoreCase = true) ||
            blob.contains("ECONNABORTED", ignoreCase = true) ||
            blob.contains("ECONNRESET", ignoreCase = true) ||
            blob.contains("Connection reset by peer", ignoreCase = true) ||
            blob.contains("unexpected end of stream", ignoreCase = true) ||
            blob.contains("ERR_CONNECTION_ABORTED", ignoreCase = true) ||
            blob.contains("connection abort", ignoreCase = true)
    }

    fun isUserAbort(err: Throwable): Boolean = err is StudioAgentAbortException

    fun isOfficialTimeoutOrPayload(raw: String?): Boolean {
        if (raw.isNullOrBlank()) return false
        return raw.contains("official_ai_timeout", ignoreCase = true) ||
            raw.contains("官方 AI 响应超时") ||
            raw.contains("Official AI timed out", ignoreCase = true) ||
            raw.contains("official_ai_payload_too_large", ignoreCase = true) ||
            raw.contains("EXCEED_MAX_PAYLOAD_SIZE", ignoreCase = true) ||
            raw.contains("官方 AI 请求过大") ||
            raw.contains("Official AI request is too large", ignoreCase = true)
    }

    fun errorBlob(err: Throwable): String {
        val parts = mutableListOf<String>()
        var cur: Throwable? = err
        var hops = 0
        while (cur != null && hops < 4) {
            cur.message?.trim()?.takeIf { it.isNotEmpty() }?.let { parts.add(it) }
            cur = cur.cause
            hops += 1
        }
        return parts.joinToString("\n")
    }

    fun isConnectFailure(err: Throwable): Boolean {
        var cur: Throwable? = err
        var hops = 0
        while (cur != null && hops < 4) {
            if (cur is ConnectException) return true
            hops += 1
            cur = cur.cause
        }
        val blob = errorBlob(err)
        return blob.contains("failed to connect", ignoreCase = true) ||
            blob.contains("connect timed out", ignoreCase = true)
    }

    fun isTransient(err: Throwable): Boolean {
        if (isUserAbort(err)) return false
        val blob = errorBlob(err)
        if (isOfficialTimeoutOrPayload(blob)) return false
        if (isConnectFailure(err)) return true
        if (err is SocketTimeoutException) return false
        if (err is IOException && isSocketAbortMessage(blob)) return true
        return isSocketAbortMessage(blob)
    }

    fun shouldRetryExecuteCall(
        err: IOException,
        aborted: Boolean,
        canceled: Boolean,
        alreadyRetried: Boolean,
    ): Boolean {
        if (aborted || canceled || alreadyRetried) return false
        if (err is SocketTimeoutException) return false
        return isSocketAbortMessage(err.message) || isSocketAbortMessage(err.cause?.message)
    }

    fun backoffMs(failedAttempt: Int): Long {
        val idx = (failedAttempt - 1).coerceAtLeast(0)
        return BACKOFF_MS[idx.coerceAtMost(BACKOFF_MS.lastIndex)]
    }

    fun networkUserText(locale: String): String {
        return if (locale == "en") {
            "The network is unstable. Please try again later."
        } else {
            "网络不稳定，请稍后重试。"
        }
    }

    fun retryStatusText(locale: String, attempt: Int, max: Int): String {
        return if (locale == "en") {
            "Network glitch, retrying ($attempt/$max)…"
        } else {
            "网络波动，正在重试（$attempt/$max）…"
        }
    }

    fun sleepAbortable(ms: Long, aborted: () -> Boolean) {
        if (aborted()) throw StudioAgentAbortException()
        val deadline = System.nanoTime() + ms * 1_000_000L
        while (true) {
            if (aborted()) throw StudioAgentAbortException()
            val leftNs = deadline - System.nanoTime()
            if (leftNs <= 0L) return
            val slice = (leftNs / 1_000_000L).coerceAtMost(50L).coerceAtLeast(1L)
            try {
                Thread.sleep(slice)
            } catch (_: InterruptedException) {
                throw StudioAgentAbortException()
            }
        }
    }
}
