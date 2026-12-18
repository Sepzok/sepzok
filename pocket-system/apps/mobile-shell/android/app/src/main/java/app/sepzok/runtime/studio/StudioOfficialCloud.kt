package app.sepzok.runtime.studio

import org.json.JSONObject

/**
 * Official cloud helpers used by the Kotlin Studio loop: hold-ready and
 * one session refresh. No request logging — refresh tokens stay off logcat.
 */
object StudioOfficialCloud {
    const val HOLD_READY_PATH = "/v1/llm/ready"
    const val AUTH_REFRESH_PATH = "/v1/auth/refresh"
    const val HOLD_READY_MAX_ATTEMPTS = 4
    const val HOLD_READY_CACHE_MS = 8L * 60L * 1000L
    const val FIRST_BYTE_MS = 90_000L
    /** Official non-stream: wait for the full JSON (matches web 260s budget). */
    const val BUFFERED_READ_MS = 260_000L
    const val BYOK_READ_MS = 180_000L
    const val HOLD_READY_READ_MS = 25_000L

    private val hotUntilMs = HashMap<String, Long>()

    fun resetHotCacheForTests() {
        hotUntilMs.clear()
    }

    fun isCloudRunColdStatus(status: Int): Boolean =
        status == 502 || status == 503 || status == 504

    fun isNginxUnavailableHtml(body: String): Boolean =
        Regex("503 Service Temporarily Unavailable", RegexOption.IGNORE_CASE).containsMatchIn(body)

    fun isCloudRunHotResponse(status: Int, bodyText: String): Boolean {
        if (isCloudRunColdStatus(status)) return false
        if (isNginxUnavailableHtml(bodyText)) return false
        return true
    }

    fun isOfficialLlmHoldCold(status: Int, text: String): Boolean {
        if (isNginxUnavailableHtml(text)) return true
        if (!isCloudRunColdStatus(status)) return false
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return true
        if (trimmed.startsWith("{") || trimmed.startsWith("[")) return false
        return true
    }

    fun isUnauthorizedBody(body: String): Boolean {
        val raw = body.trim()
        if (raw.isEmpty()) return false
        return Regex("会话无效或已过期|需要登录").containsMatchIn(raw) ||
            Regex(
                "sign-in expired|session (?:is )?(?:invalid|expired)|please sign in",
                RegexOption.IGNORE_CASE,
            ).containsMatchIn(raw)
    }

    fun readReturnedRefreshToken(data: JSONObject): String? {
        for (key in listOf("refreshToken", "refresh_token")) {
            val text = data.optString(key, "").trim()
            if (text.length < 32) continue
            val lower = text.lowercase()
            if (lower == "null" || lower == "undefined") continue
            return text
        }
        return null
    }

    fun ensureHoldReady(
        http: OfficialHttp,
        base: String,
        aborted: () -> Boolean,
        nowMs: () -> Long = { System.currentTimeMillis() },
        force: Boolean = false,
        maxAttempts: Int = HOLD_READY_MAX_ATTEMPTS,
        cacheMs: Long = HOLD_READY_CACHE_MS,
    ) {
        val root = base.trimEnd('/')
        if (root.isEmpty()) return
        val key = "hold:$root"
        if (!force && (hotUntilMs[key] ?: 0L) > nowMs()) return
        for (attempt in 0 until maxAttempts) {
            if (aborted()) throw StudioAgentAbortException()
            try {
                val res = http.request("GET", "$root$HOLD_READY_PATH", emptyMap(), null)
                if (isCloudRunHotResponse(res.code, res.bodyText)) {
                    hotUntilMs[key] = nowMs() + cacheMs
                    return
                }
            } catch (e: Exception) {
                if (e is StudioAgentAbortException) throw e
            }
        }
        throw IllegalStateException("无法连接线上服务。本机功能仍可用。")
    }

    fun refreshAccess(
        http: OfficialHttp,
        base: String,
        refreshToken: String,
    ): RefreshResult {
        if (refreshToken.isBlank()) return RefreshResult(action = "login")
        val root = base.trimEnd('/')
        if (root.isEmpty()) return RefreshResult(action = "network")
        val payload = JSONObject().put("refreshToken", refreshToken).toString()
        val res =
            try {
                http.request(
                    "POST",
                    "$root$AUTH_REFRESH_PATH",
                    mapOf("Content-Type" to "application/json"),
                    payload.toByteArray(Charsets.UTF_8),
                )
            } catch (_: Exception) {
                return RefreshResult(action = "network")
            }
        if (res.code == 401 || res.code == 403) return RefreshResult(action = "login")
        if (res.code !in 200..299) return RefreshResult(action = "network")
        val data =
            try {
                JSONObject(res.bodyText)
            } catch (_: Exception) {
                return RefreshResult(action = "network")
            }
        val token = data.optString("token", "").trim()
        if (token.isEmpty()) return RefreshResult(action = "network")
        return RefreshResult(
            action = "retry",
            token = token,
            refreshToken = readReturnedRefreshToken(data),
        )
    }

    fun interface OfficialHttp {
        fun request(
            method: String,
            url: String,
            headers: Map<String, String>,
            body: ByteArray?,
        ): OfficialHttpResponse
    }

    data class OfficialHttpResponse(
        val code: Int,
        val bodyText: String,
    )

    data class RefreshResult(
        val action: String,
        val token: String? = null,
        val refreshToken: String? = null,
    )
}
