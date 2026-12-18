package app.sepzok.runtime.gateway

import app.sepzok.plugin.AnthropicProtocol
import okhttp3.Call
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import app.sepzok.runtime.network.NetworkAudit
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.nio.charset.StandardCharsets
import java.util.concurrent.TimeUnit

class HttpInvoker {
    private val client =
        OkHttpClient.Builder()
            .addInterceptor(NetworkAudit.interceptor)
            .connectTimeout(30, TimeUnit.SECONDS)
            .readTimeout(300, TimeUnit.SECONDS)
            .writeTimeout(60, TimeUnit.SECONDS)
            .build()

    fun invoke(
        connection: GatewayConnection,
        route: GatewayRoute,
        credentials: Map<String, Credential>,
        args: JSONObject?,
    ): InvokeHttpResult {
        if (connection.type != "http") {
            throw IllegalArgumentException("Android P0 仅支持 HTTP 连接（当前：${connection.type}）")
        }
        if (args?.has("baseUrl") == true && !args.isNull("baseUrl")) {
            throw IllegalArgumentException("禁止在 invoke 参数中覆盖 baseUrl；请切换已登记的 connectionId")
        }

        val request = buildRequest(connection, route, credentials, args, stream = false)
        val maxBytes =
            when {
                connection.provider == "openai_compat" ||
                    connection.provider == "anthropic" ||
                    connection.id == "sepzok-llm" ->
                    MAX_RESPONSE_BYTES_LLM
                route.name == "speech_synthesis" -> MAX_RESPONSE_BYTES_SPEECH
                else -> MAX_RESPONSE_BYTES_DEFAULT
            }

        client.newCall(request).execute().use { res ->
            val bytes = res.body?.bytes() ?: ByteArray(0)
            val truncated = bytes.size > maxBytes
            val slice = if (truncated) bytes.copyOf(maxBytes) else bytes
            val text = slice.toString(Charsets.UTF_8)
            var data: Any? =
                try {
                    when {
                        text.isBlank() -> null
                        text.trimStart().startsWith("{") || text.trimStart().startsWith("[") ->
                            org.json.JSONTokener(text).nextValue()
                        else -> text
                    }
                } catch (_: Exception) {
                    text
                }
            if (
                res.isSuccessful &&
                    route.invokeStyle == "anthropic_messages" &&
                    data is JSONObject
            ) {
                data = AnthropicProtocol.requireToOpenAi(data)
            }
            return InvokeHttpResult(
                ok = res.isSuccessful,
                status = res.code,
                data = data,
                truncated = truncated,
                bytes = bytes.size,
            )
        }
    }

    /**
     * Stream OpenAI chat completions. [onDelta] is called on the calling thread
     * for each text piece. Returns the assembled text.
     */
    fun invokeStream(
        connection: GatewayConnection,
        route: GatewayRoute,
        credentials: Map<String, Credential>,
        args: JSONObject?,
        onDelta: (String) -> Unit,
        callHolder: ((Call) -> Unit)? = null,
    ): Pair<Int, String> {
        assertStreamable(connection, route)
        if (args?.has("baseUrl") == true && !args.isNull("baseUrl")) {
            throw IllegalArgumentException("禁止在 invoke 参数中覆盖 baseUrl；请切换已登记的 connectionId")
        }

        val request = buildRequest(connection, route, credentials, args, stream = true)
        val call = client.newCall(request)
        callHolder?.invoke(call)

        call.execute().use { res ->
            if (!res.isSuccessful) {
                val errText = res.body?.string().orEmpty()
                throw IllegalArgumentException(
                    "上游 LLM HTTP ${res.code}${if (errText.isNotBlank()) "：${errText.take(400)}" else ""}",
                )
            }
            val body = res.body ?: throw IllegalArgumentException("上游未返回可读流")
            val reader = BufferedReader(InputStreamReader(body.byteStream(), StandardCharsets.UTF_8))
            val full = StringBuilder()
            var line: String?
            while (reader.readLine().also { line = it } != null) {
                val parsed = parseOpenAiSseDataLine(line!!)
                if (parsed.first == "done") continue
                val text = parsed.second
                if (text != null) {
                    full.append(text)
                    onDelta(text)
                }
            }
            return res.code to full.toString()
        }
    }

    private fun buildRequest(
        connection: GatewayConnection,
        route: GatewayRoute,
        credentials: Map<String, Credential>,
        args: JSONObject?,
        stream: Boolean,
    ): Request {
        val preparedBody = prepareBody(connection, route, args, credentials, stream)
        val baseUrl = connection.baseUrl.trimEnd('/')
        if (baseUrl.isBlank()) throw IllegalArgumentException("连接未配置 baseUrl")

        var path = route.path
        val pathParams = args?.optJSONObject("pathParams")
        if (pathParams != null) {
            val keys = pathParams.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                path =
                    path.replace(
                        "{$key}",
                        java.net.URLEncoder.encode(pathParams.get(key).toString(), Charsets.UTF_8.name()),
                    )
            }
        }
        var url = "$baseUrl${if (path.startsWith("/")) path else "/$path"}"

        val query = args?.optJSONObject("query")
        if (query != null) {
            val qs = StringBuilder()
            val keys = query.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                val v = query.get(k)
                if (v == null || v == JSONObject.NULL) continue
                if (qs.isNotEmpty()) qs.append('&')
                qs.append(java.net.URLEncoder.encode(k, Charsets.UTF_8.name()))
                    .append('=')
                    .append(java.net.URLEncoder.encode(v.toString(), Charsets.UTF_8.name()))
            }
            if (qs.isNotEmpty()) {
                url += if (url.contains('?')) "&$qs" else "?$qs"
            }
        }

        val method = (route.method.ifBlank { "GET" }).uppercase()
        val accept = if (stream) "text/event-stream" else "application/json"
        val builder = Request.Builder().url(url).header("Accept", accept)

        val credRef = connection.credentialRef
        if (credRef.isNotBlank()) {
            val cred = credentials[credRef]
            if (cred != null) {
                when (cred.type) {
                    "headers" -> {
                        try {
                            val map = McpHttpClient.parseHeadersCredential(cred)
                            for ((k, v) in map) {
                                if (k.isNotBlank()) builder.header(k, v)
                            }
                        } catch (_: Exception) {
                            /* ignore malformed for non-MCP http */
                        }
                    }
                    "bearer" -> if (!cred.token.isNullOrBlank()) {
                        builder.header("Authorization", "Bearer ${cred.token}")
                    }
                    "header" -> if (!cred.name.isNullOrBlank() && cred.value != null) {
                        builder.header(cred.name, cred.value)
                    }
                }
            }
        }

        if (preparedBody != null && method != "GET" && method != "HEAD") {
            val media = "application/json; charset=utf-8".toMediaType()
            builder.method(method, preparedBody.toString().toRequestBody(media))
        } else {
            when (method) {
                "GET" -> builder.get()
                "HEAD" -> builder.head()
                "DELETE" -> builder.delete()
                else -> builder.method(method, ByteArray(0).toRequestBody(null))
            }
        }
        return builder.build()
    }

    private fun prepareBody(
        connection: GatewayConnection,
        route: GatewayRoute,
        args: JSONObject?,
        credentials: Map<String, Credential>,
        stream: Boolean = false,
    ): JSONObject? {
        val style = route.invokeStyle
        val body = args?.optJSONObject("body")

        if (style == "openai_chat") {
            val b = body ?: JSONObject()
            if (!b.has("model") || b.optString("model").isBlank()) {
                if (connection.defaultModel.isNotBlank()) {
                    b.put("model", connection.defaultModel)
                }
            }
            if (b.optJSONArray("messages") == null) {
                throw IllegalArgumentException("chat_completions 需要 body.messages 数组")
            }
            if (stream) {
                b.put("stream", true)
            }
            return b
        }

        if (style == "anthropic_messages") {
            val b = body ?: JSONObject()
            if (!b.has("model") || b.optString("model").isBlank()) {
                if (connection.defaultModel.isNotBlank()) {
                    b.put("model", connection.defaultModel)
                }
            }
            if (b.optJSONArray("messages") == null) {
                throw IllegalArgumentException("chat_completions 需要 body.messages 数组")
            }
            val converted = AnthropicProtocol.requireToAnthropic(b)
            converted.remove("stream")
            return converted
        }

        // Sepzok-web / plain JSON POST: { body: { query } } or top-level { query }.
        if (style == "json_body") {
            if (body != null) return body
            if (args == null) return null
            val lifted = JSONObject()
            val keys = args.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                if (k == "body" || k == "pathParams" || k == "headers" || k == "baseUrl") continue
                lifted.put(k, args.get(k))
            }
            return if (lifted.length() > 0) lifted else null
        }

        if (style == "json_map") {
            if (args?.has("baseUrl") == true) {
                throw IllegalArgumentException("禁止在 invoke 参数中覆盖 baseUrl")
            }
            var src = body
            if (src == null && args != null) {
                src = args.optJSONObject("arguments")
            }
            if (src == null && args != null) {
                src = JSONObject()
                val keys = args.keys()
                while (keys.hasNext()) {
                    val k = keys.next()
                    if (k == "body" || k == "pathParams" || k == "headers" || k == "baseUrl" || k == "arguments") continue
                    src.put(k, args.get(k))
                }
            }
            if (src == null) return null
            val map = route.jsonMapJson?.let { JSONObject(it) }?.optJSONObject("fields")
            if (map == null) return src
            val out = JSONObject()
            val mapped = mutableSetOf<String>()
            val fieldKeys = map.keys()
            while (fieldKeys.hasNext()) {
                val from = fieldKeys.next()
                val to = map.optString(from)
                if (src.has(from) && to.isNotBlank()) {
                    out.put(to, src.get(from))
                    mapped.add(from)
                }
            }
            val srcKeys = src.keys()
            while (srcKeys.hasNext()) {
                val k = srcKeys.next()
                if (k !in mapped && !out.has(k)) out.put(k, src.get(k))
            }
            return out
        }

        return body
    }

    companion object {
        private const val MAX_RESPONSE_BYTES_DEFAULT = 64 * 1024
        private const val MAX_RESPONSE_BYTES_LLM = 512 * 1024
        private const val MAX_RESPONSE_BYTES_SPEECH = 6 * 1024 * 1024

        fun assertStreamable(connection: GatewayConnection, route: GatewayRoute) {
            val providerOk =
                connection.provider == "openai_compat" ||
                    connection.provider == "anthropic" ||
                    connection.id == "sepzok-llm"
            val routeOk =
                route.name == "chat_completions" && route.invokeStyle == "openai_chat"
            // Anthropic Messages SSE is not wired yet; only OpenAI-compat stream.
            if (!providerOk || !routeOk || connection.provider == "anthropic") {
                throw IllegalArgumentException(
                    "流式仅支持 openai_compat / sepzok-llm 的 chat_completions；其它 route 请用普通 invoke",
                )
            }
            if (connection.type != "http") {
                throw IllegalArgumentException("流式仅支持 HTTP 连接")
            }
        }

        /** @return Pair(kind, text) kind is "delta" | "done" | null */
        fun parseOpenAiSseDataLine(line: String): Pair<String?, String?> {
            val trimmed = line.trim()
            if (trimmed.isEmpty()) return null to null
            var data = trimmed
            if (data.startsWith("data:")) {
                data = data.substring(5).trim()
            }
            if (data.isEmpty()) return null to null
            if (data == "[DONE]") return "done" to null
            return try {
                val json = JSONObject(data)
                val choices = json.optJSONArray("choices") ?: return null to null
                if (choices.length() == 0) return null to null
                val delta = choices.getJSONObject(0).optJSONObject("delta") ?: return null to null
                // Same rule as StudioSseParser.contentFromDelta: JSON null must not become "null".
                val content =
                    if (!delta.has("content") || delta.isNull("content")) {
                        ""
                    } else {
                        val value = delta.opt("content")
                        if (value is String) value else ""
                    }
                if (content.isNotEmpty()) "delta" to content else null to null
            } catch (_: Exception) {
                null to null
            }
        }
    }
}
