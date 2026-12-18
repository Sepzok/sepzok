package app.sepzok.runtime.gateway

import okhttp3.Call
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import app.sepzok.runtime.network.NetworkAudit
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Allowlisted HTTPS for host SPA features that cannot use WebView fetch (CORS).
 * Only `ilinkai.weixin.qq.com` is accepted.
 */
class HostHttpCore(
    private val emit: (requestId: String, detail: JSONObject) -> Unit,
) {
    private val executor = Executors.newCachedThreadPool()
    private val calls = ConcurrentHashMap<String, Call>()
    private val client =
        OkHttpClient.Builder()
            .addInterceptor(NetworkAudit.interceptor)
            .connectTimeout(20, TimeUnit.SECONDS)
            .readTimeout(45, TimeUnit.SECONDS)
            .writeTimeout(20, TimeUnit.SECONDS)
            .build()

    fun request(body: JSONObject): JSONObject {
        val requestId = body.optString("requestId").trim()
        val method = body.optString("method", "GET").uppercase()
        val url = body.optString("url").trim()
        if (requestId.isEmpty() || url.isEmpty()) {
            return JSONObject().put("ok", false).put("error", "缺少 requestId 或 url")
        }
        if (!isAllowed(url)) {
            return JSONObject().put("ok", false).put("error", "拒绝访问未允许的地址")
        }
        val timeoutMs = body.optLong("timeoutMs", 35_000L).coerceIn(1_000L, 60_000L)
        val headers = body.optJSONObject("headers") ?: JSONObject()
        val payload = body.optString("body")
        val builder = Request.Builder().url(url)
        val keys = headers.keys()
        while (keys.hasNext()) {
            val key = keys.next()
            val value = headers.optString(key)
            if (key.isNotBlank()) builder.header(key, value)
        }
        if (method == "POST") {
            val media = "application/json; charset=utf-8".toMediaType()
            builder.post(payload.toRequestBody(media))
        } else {
            builder.get()
        }
        val call = client.newBuilder()
            .readTimeout(timeoutMs, TimeUnit.MILLISECONDS)
            .callTimeout(timeoutMs + 2_000L, TimeUnit.MILLISECONDS)
            .build()
            .newCall(builder.build())
        calls[requestId] = call
        executor.execute {
            try {
                call.execute().use { res ->
                    val text = res.body?.string().orEmpty()
                    emit(
                        requestId,
                        JSONObject()
                            .put("requestId", requestId)
                            .put("ok", true)
                            .put("status", res.code)
                            .put("text", text),
                    )
                }
            } catch (e: Exception) {
                emit(
                    requestId,
                    JSONObject()
                        .put("requestId", requestId)
                        .put("ok", false)
                        .put("error", e.message ?: "request failed"),
                )
            } finally {
                calls.remove(requestId)
            }
        }
        return JSONObject().put("ok", true).put("pending", true).put("requestId", requestId)
    }

    fun cancel(requestId: String): JSONObject {
        calls.remove(requestId)?.cancel()
        return JSONObject().put("ok", true)
    }

    companion object {
        private val ALLOWED_HOSTS = setOf("ilinkai.weixin.qq.com")

        fun isAllowed(url: String): Boolean {
            return try {
                val parsed = java.net.URI(url)
                parsed.scheme == "https" && ALLOWED_HOSTS.contains(parsed.host)
            } catch (_: Exception) {
                false
            }
        }
    }
}
