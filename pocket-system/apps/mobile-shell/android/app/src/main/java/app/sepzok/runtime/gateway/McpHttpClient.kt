package app.sepzok.runtime.gateway

import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import app.sepzok.runtime.network.NetworkAudit
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong

/**
 * Mobile MCP Streamable HTTP client (JSON responses only; SSE rejected).
 * Contract: gateway/MOBILE_MCP.md
 */
class McpHttpClient {
    private val client =
        OkHttpClient.Builder()
            .addInterceptor(NetworkAudit.interceptor)
            .connectTimeout(30, TimeUnit.SECONDS)
            .readTimeout(60, TimeUnit.SECONDS)
            .writeTimeout(30, TimeUnit.SECONDS)
            .build()

    private val nextId = AtomicLong(1)

    fun listTools(
        connection: GatewayConnection,
        credentials: Map<String, Credential>,
    ): List<GatewayRoute> {
        initialize(connection, credentials)
        val result = rpc(connection, credentials, "tools/list", JSONObject())
        val tools = result.optJSONArray("tools") ?: JSONArray()
        val routes = mutableListOf<GatewayRoute>()
        for (i in 0 until tools.length()) {
            val tool = tools.optJSONObject(i) ?: continue
            routeFromTool(tool)?.let { routes.add(it) }
        }
        return routes
    }

    fun callTool(
        connection: GatewayConnection,
        route: GatewayRoute,
        credentials: Map<String, Credential>,
        args: JSONObject?,
    ): InvokeHttpResult {
        initialize(connection, credentials)
        val toolArgs = extractToolArguments(args)
        val params =
            JSONObject()
                .put("name", route.name)
                .put("arguments", toolArgs)
        val result = rpc(connection, credentials, "tools/call", params)
        val encoded = result.toString().toByteArray(Charsets.UTF_8)
        val truncated = encoded.size > MAX_RESPONSE_BYTES
        val data: Any =
            if (truncated) {
                val slice = encoded.copyOf(MAX_RESPONSE_BYTES)
                try {
                    org.json.JSONTokener(String(slice, Charsets.UTF_8)).nextValue()
                } catch (_: Exception) {
                    String(slice, Charsets.UTF_8)
                }
            } else {
                result
            }
        return InvokeHttpResult(
            ok = true,
            status = 200,
            data = data,
            truncated = truncated,
            bytes = encoded.size,
        )
    }

    private fun initialize(
        connection: GatewayConnection,
        credentials: Map<String, Credential>,
    ) {
        rpc(
            connection,
            credentials,
            "initialize",
            JSONObject()
                .put("protocolVersion", PROTOCOL_VERSION)
                .put("capabilities", JSONObject())
                .put(
                    "clientInfo",
                    JSONObject()
                        .put("name", "pocket-mobile-gateway")
                        .put("version", "1.0.0"),
                ),
        )
        try {
            postNotification(
                connection,
                credentials,
                "notifications/initialized",
                JSONObject(),
            )
        } catch (_: Exception) {
            /* optional */
        }
    }

    private fun rpc(
        connection: GatewayConnection,
        credentials: Map<String, Credential>,
        method: String,
        params: JSONObject,
    ): JSONObject {
        val id = nextId.getAndIncrement()
        val body =
            JSONObject()
                .put("jsonrpc", "2.0")
                .put("id", id)
                .put("method", method)
                .put("params", params)
        val res = post(connection, credentials, body, expectJsonRpcResponse = true)
        if (res.optJSONObject("error") != null) {
            val err = res.getJSONObject("error")
            val code = if (err.has("code")) " [${err.opt("code")}]" else ""
            throw IllegalArgumentException(
                "MCP JSON-RPC 错误$code：${err.optString("message", err.toString())}",
            )
        }
        return res.optJSONObject("result") ?: JSONObject()
    }

    private fun postNotification(
        connection: GatewayConnection,
        credentials: Map<String, Credential>,
        method: String,
        params: JSONObject,
    ) {
        val body =
            JSONObject()
                .put("jsonrpc", "2.0")
                .put("method", method)
                .put("params", params)
        post(connection, credentials, body, expectJsonRpcResponse = false)
    }

    private fun post(
        connection: GatewayConnection,
        credentials: Map<String, Credential>,
        body: JSONObject,
        expectJsonRpcResponse: Boolean,
    ): JSONObject {
        val endpoint = endpoint(connection)
        val builder =
            Request.Builder()
                .url(endpoint)
                .header("Accept", "application/json, text/event-stream")
                .header("MCP-Protocol-Version", PROTOCOL_VERSION)
                .post(
                    body.toString().toRequestBody("application/json; charset=utf-8".toMediaType()),
                )
        applyCredentialHeaders(builder, connection, credentials)

        client.newCall(builder.build()).execute().use { res ->
            if (res.code == 401) {
                throw IllegalArgumentException("MCP 鉴权失败（HTTP 401）")
            }
            val contentType = res.header("content-type").orEmpty().lowercase()
            if (contentType.contains("text/event-stream")) {
                throw IllegalArgumentException(
                    "手机端 MCP 不支持 SSE 运输；请使用 Streamable HTTP 并返回 application/json",
                )
            }
            if (!expectJsonRpcResponse && res.code == 202) {
                return JSONObject()
            }
            val text = res.body?.string().orEmpty()
            if (!res.isSuccessful) {
                throw IllegalArgumentException(
                    "MCP HTTP ${res.code}${if (text.isNotBlank()) "：${text.take(400)}" else ""}",
                )
            }
            if (text.isBlank()) return JSONObject()
            return try {
                JSONObject(text)
            } catch (_: Exception) {
                throw IllegalArgumentException("MCP 响应不是合法 JSON")
            }
        }
    }

    companion object {
        private const val PROTOCOL_VERSION = "2024-11-05"
        private const val MAX_RESPONSE_BYTES = 64 * 1024

        fun endpoint(connection: GatewayConnection): String {
            val url = connection.baseUrl.trim()
            if (url.isBlank()) {
                throw IllegalArgumentException("MCP 连接 ${connection.id} 缺少 url/baseUrl")
            }
            if (!url.startsWith("http://", ignoreCase = true) &&
                !url.startsWith("https://", ignoreCase = true)
            ) {
                throw IllegalArgumentException("手机端 MCP 仅支持 http(s) URL（当前：$url）")
            }
            return url.trimEnd('/')
        }

        fun applyCredentialHeaders(
            builder: Request.Builder,
            connection: GatewayConnection,
            credentials: Map<String, Credential>,
        ) {
            val ref = connection.credentialRef
            if (ref.isBlank()) return
            val cred = credentials[ref] ?: return
            when (cred.type) {
                "headers" -> {
                    val map = parseHeadersCredential(cred)
                    for ((k, v) in map) {
                        if (k.isNotBlank()) builder.header(k, v)
                    }
                }
                "bearer" -> {
                    if (!cred.token.isNullOrBlank()) {
                        builder.header("Authorization", "Bearer ${cred.token}")
                    }
                }
                "header" -> {
                    if (!cred.name.isNullOrBlank()) {
                        builder.header(cred.name, cred.value ?: "")
                    }
                }
            }
        }

        fun parseHeadersCredential(cred: Credential): Map<String, String> {
            if (cred.type != "headers") return emptyMap()
            val raw = cred.value?.trim().orEmpty()
            if (raw.isBlank()) return emptyMap()
            return try {
                val obj = JSONObject(raw)
                val out = mutableMapOf<String, String>()
                val keys = obj.keys()
                while (keys.hasNext()) {
                    val k = keys.next()
                    out[k] = obj.opt(k)?.toString() ?: ""
                }
                out
            } catch (_: Exception) {
                throw IllegalArgumentException("MCP 凭证 headers 不是合法 JSON 对象")
            }
        }

        fun isReadOnlyToolName(name: String): Boolean {
            return Regex("^(list_|get_|search_|read_|find_|query_)", RegexOption.IGNORE_CASE)
                .containsMatchIn(name) ||
                Regex("_(list|get|search|read)$", RegexOption.IGNORE_CASE).containsMatchIn(name)
        }

        fun routeFromTool(tool: JSONObject): GatewayRoute? {
            val name = tool.optString("name", "").trim()
            if (name.isBlank()) return null
            val readOnly = isReadOnlyToolName(name)
            val description = tool.optString("description", "").take(500)
            val schema = tool.optJSONObject("inputSchema")
            return GatewayRoute(
                name = name,
                method = "POST",
                path = "/",
                readOnly = readOnly,
                confirmRequired = !readOnly,
                invokeStyle = "mcp_tools_call",
                description = description,
                inputSchemaJson = schema?.toString(),
            )
        }

        fun extractToolArguments(args: JSONObject?): JSONObject {
            if (args == null) return JSONObject()
            val nested = args.optJSONObject("arguments")
            if (nested != null) return nested
            val body = args.optJSONObject("body")
            if (body != null) return body
            val out = JSONObject()
            val keys = args.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                if (k == "baseUrl" || k == "query" || k == "arguments" || k == "body") continue
                out.put(k, args.get(k))
            }
            return out
        }
    }
}
