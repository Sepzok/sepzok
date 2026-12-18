package app.sepzok.runtime.gateway

import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.net.URI
import java.util.concurrent.TimeUnit

data class ProviderIndexTable(
    val routes: List<GatewayRoute>,
    val docs: List<ProviderDoc> = emptyList(),
)

data class ProviderDoc(
    val path: String,
    val title: String = "",
)

data class ProviderIndexRefresh(
    val ok: Boolean,
    val code: String,
    val connection: GatewayConnection,
)

data class ProviderDocsResult(
    val ok: Boolean,
    val empty: Boolean,
    val code: String,
    val message: String,
    val docs: List<JSONObject> = emptyList(),
)

data class ProviderRegisterResult(
    val ok: Boolean,
    val code: String,
    val error: String = "",
    val names: List<String> = emptyList(),
    val connection: GatewayConnection,
)

class ProviderIndexError(val code: String, message: String) : Exception(message)

object ProviderIndex {
    const val ABSENT = "index_absent"
    const val INVALID = "index_invalid"
    const val CROSS_ORIGIN = "index_cross_origin"
    const val FETCH_FAILED = "index_fetch_failed"

    private val httpStyles = setOf("json_body", "json_map", "openai_chat", "anthropic_messages")
    private val writeMethods = setOf("POST", "PUT", "PATCH", "DELETE")

    fun originOf(url: String): String {
        return try {
            val uri = URI(url)
            val scheme = uri.scheme ?: return ""
            val host = uri.host ?: return ""
            if (uri.port > 0) "$scheme://$host:${uri.port}" else "$scheme://$host"
        } catch (_: Exception) {
            ""
        }
    }

    fun isSameOrigin(a: String, b: String): Boolean {
        val oa = originOf(a)
        val ob = originOf(b)
        return oa.isNotBlank() && oa == ob
    }

    fun resolveIndexUrl(
        baseUrl: String,
        agentIndexUrl: String = "",
        pinned: Boolean = false,
    ): String {
        val explicit = agentIndexUrl.trim()
        if (explicit.isNotEmpty()) {
            if (originOf(explicit).isEmpty()) {
                throw ProviderIndexError(INVALID, "agentIndexUrl 不是合法 URL")
            }
            if (!pinned && baseUrl.isNotBlank() && !isSameOrigin(explicit, baseUrl)) {
                throw ProviderIndexError(CROSS_ORIGIN, "未钉死的跨源索引 URL")
            }
            return explicit
        }
        val origin = originOf(baseUrl)
        if (origin.isEmpty()) throw ProviderIndexError(ABSENT, "无索引 URL")
        return "$origin/.well-known/agent-capabilities.json"
    }

    fun parseTable(text: String): ProviderIndexTable {
        val obj =
            try {
                JSONObject(text)
            } catch (_: Exception) {
                throw ProviderIndexError(INVALID, "索引不是 JSON")
            }
        if (looksLikeMcp(obj)) {
            throw ProviderIndexError(INVALID, "拒绝 MCP tools/call 信封")
        }
        val routesArr = obj.optJSONArray("routes") ?: throw ProviderIndexError(INVALID, "缺少 routes[]")
        val routes = mutableListOf<GatewayRoute>()
        for (i in 0 until routesArr.length()) {
            routes.add(parseRoute(routesArr.getJSONObject(i)))
        }
        return ProviderIndexTable(routes = routes, docs = parseDocs(obj.optJSONArray("docs")))
    }

    fun snapshotTemplate(connection: GatewayConnection): List<GatewayRoute> {
        if (connection.templateRoutes.isNotEmpty()) return connection.templateRoutes
        return connection.routes
    }

    fun refresh(
        connection: GatewayConnection,
        get: (url: String) -> Pair<Int, String>,
    ): ProviderIndexRefresh {
        if (connection.type == "mcp") {
            return ProviderIndexRefresh(false, INVALID, connection)
        }
        val template = snapshotTemplate(connection)
        val keep = if (connection.routes.isNotEmpty()) connection.routes else template
        val url =
            try {
                resolveIndexUrl(connection.baseUrl, connection.agentIndexUrl, connection.agentIndexPinned)
            } catch (e: ProviderIndexError) {
                val routes = if (e.code == ABSENT) template else keep
                return ProviderIndexRefresh(
                    false,
                    e.code,
                    connection.copy(templateRoutes = template, routes = routes, indexCode = e.code, agentDocs = emptyList()),
                )
            }
        val pair =
            try {
                get(url)
            } catch (_: Exception) {
                return ProviderIndexRefresh(
                    false,
                    FETCH_FAILED,
                    connection.copy(templateRoutes = template, routes = keep, indexCode = FETCH_FAILED),
                )
            }
        val status = pair.first
        val body = pair.second
        if (status == 404) {
            return ProviderIndexRefresh(
                false,
                ABSENT,
                connection.copy(
                    templateRoutes = template,
                    routes = template,
                    indexCode = ABSENT,
                    agentDocs = emptyList(),
                ),
            )
        }
        if (status !in 200..299) {
            return ProviderIndexRefresh(
                false,
                INVALID,
                connection.copy(templateRoutes = template, routes = keep, indexCode = INVALID),
            )
        }
        return try {
            val table = parseTable(body)
            ProviderIndexRefresh(
                true,
                "",
                connection.copy(
                    templateRoutes = template,
                    routes = table.routes,
                    indexCode = "",
                    agentDocs = table.docs,
                ),
            )
        } catch (e: ProviderIndexError) {
            ProviderIndexRefresh(
                false,
                e.code,
                connection.copy(templateRoutes = template, routes = keep, indexCode = e.code),
            )
        }
    }

    fun httpGet(url: String): Pair<Int, String> {
        val client =
            OkHttpClient.Builder()
                .connectTimeout(8, TimeUnit.SECONDS)
                .readTimeout(8, TimeUnit.SECONDS)
                .writeTimeout(8, TimeUnit.SECONDS)
                .build()
        val req = Request.Builder().url(url).get().build()
        client.newCall(req).execute().use { res ->
            val bytes = res.body?.bytes() ?: ByteArray(0)
            val slice = if (bytes.size > 64 * 1024) bytes.copyOf(64 * 1024) else bytes
            return res.code to slice.toString(Charsets.UTF_8)
        }
    }

    private fun looksLikeMcp(obj: JSONObject): Boolean {
        if (obj.has("jsonrpc")) return true
        val method = obj.optString("method", "")
        if (method == "tools/call" || method == "tools/list") return true
        if (obj.has("params") && obj.optJSONObject("params")?.has("name") == true && !obj.has("routes")) {
            return true
        }
        return obj.has("tools") && !obj.has("routes")
    }

    private fun relativePath(raw: String, field: String): String {
        val path = raw.trim()
        if (path.isEmpty()) throw ProviderIndexError(INVALID, "缺少 $field")
        if (path.contains("://") || path.startsWith("//")) {
            throw ProviderIndexError(INVALID, "$field 必须是相对路径")
        }
        if (!path.startsWith("/")) throw ProviderIndexError(INVALID, "$field 须以 / 开头")
        return path
    }

    private fun parseRoute(row: JSONObject): GatewayRoute {
        assertNoUrlParam(row)
        val name = row.optString("name", "").trim()
        if (name.isEmpty()) throw ProviderIndexError(INVALID, "缺少 name")
        val invokeStyle = row.optString("invokeStyle", "").trim()
        if (invokeStyle.isEmpty() || invokeStyle == "mcp_tools_call" || !httpStyles.contains(invokeStyle)) {
            throw ProviderIndexError(INVALID, "未知 invokeStyle：$invokeStyle")
        }
        val method = row.optString("method", "GET").trim().uppercase().ifBlank { "GET" }
        val path = relativePath(row.optString("path", ""), "path")
        val readOnly = row.optBoolean("readOnly", false)
        var confirm = row.optBoolean("confirmRequired", false)
        if (writeMethods.contains(method) && !row.has("confirmRequired") && !readOnly) {
            confirm = true
        }
        return GatewayRoute(
            name = name,
            method = method,
            path = path,
            readOnly = readOnly,
            confirmRequired = confirm,
            invokeStyle = invokeStyle,
            description = row.optString("description", ""),
            inputSchemaJson = row.optJSONObject("inputSchema")?.toString(),
            jsonMapJson = row.optJSONObject("jsonMap")?.toString(),
        )
    }

    private fun parseDocs(docs: JSONArray?): List<ProviderDoc> {
        if (docs == null) return emptyList()
        val out = mutableListOf<ProviderDoc>()
        for (i in 0 until docs.length()) {
            val item = docs.opt(i)
            if (item is String) {
                out.add(ProviderDoc(path = relativePath(item, "docs[$i]")))
            } else if (item is JSONObject) {
                out.add(
                    ProviderDoc(
                        path = relativePath(item.optString("path", ""), "docs[$i].path"),
                        title = item.optString("title", ""),
                    ),
                )
            } else {
                throw ProviderIndexError(INVALID, "docs[$i] 非法")
            }
        }
        return out
    }

    private fun hasUrlKey(obj: JSONObject?): Boolean = obj != null && obj.has("url")

    fun assertNoUrlParam(row: JSONObject) {
        if (row.has("url")) throw ProviderIndexError(INVALID, "禁止参数 url")
        if (hasUrlKey(row.optJSONObject("inputSchema")?.optJSONObject("properties"))) {
            throw ProviderIndexError(INVALID, "禁止参数 url")
        }
        if (hasUrlKey(row.optJSONObject("jsonMap"))) {
            throw ProviderIndexError(INVALID, "禁止参数 url")
        }
    }

    fun registerPath(pathRaw: String, baseUrl: String): String {
        val origin = originOf(baseUrl)
        if (origin.isEmpty()) throw ProviderIndexError(INVALID, "连接缺少 baseUrl")
        val raw = pathRaw.trim()
        if (raw.isEmpty()) throw ProviderIndexError(INVALID, "缺少 path")
        if (raw.contains("://") || raw.startsWith("//")) {
            if (!isSameOrigin(raw, baseUrl)) {
                throw ProviderIndexError(CROSS_ORIGIN, "path 必须与连接同源")
            }
            val uri = URI(raw)
            val path = uri.rawPath ?: "/"
            val query = uri.rawQuery
            return if (query.isNullOrBlank()) path.ifBlank { "/" } else "$path?$query"
        }
        return relativePath(raw, "path")
    }

    fun parseRegisterRoute(row: JSONObject, baseUrl: String): GatewayRoute {
        assertNoUrlParam(row)
        val copy = JSONObject(row.toString())
        copy.put("path", registerPath(row.optString("path", ""), baseUrl))
        return parseRoute(copy)
    }

    fun registerRoutes(connection: GatewayConnection, routesArr: JSONArray): ProviderRegisterResult {
        if (connection.type == "mcp") {
            return ProviderRegisterResult(false, INVALID, "仅 HTTP 连接可登记路由", connection = connection)
        }
        if (routesArr.length() == 0) {
            return ProviderRegisterResult(false, INVALID, "需要 routes[]", connection = connection)
        }
        val parsed = mutableListOf<GatewayRoute>()
        try {
            for (i in 0 until routesArr.length()) {
                parsed.add(parseRegisterRoute(routesArr.getJSONObject(i), connection.baseUrl))
            }
        } catch (e: ProviderIndexError) {
            return ProviderRegisterResult(false, e.code, e.message ?: "", connection = connection)
        }
        val byName = connection.routes.associateBy { it.name }.toMutableMap()
        parsed.forEach { byName[it.name] = it }
        return ProviderRegisterResult(
            ok = true,
            code = "",
            names = parsed.map { it.name },
            connection = connection.copy(type = connection.type.ifBlank { "http" }, routes = byName.values.toList()),
        )
    }

    fun docsOrigin(connection: GatewayConnection): String {
        val explicit = connection.agentIndexUrl.trim()
        if (explicit.isNotEmpty()) {
            val origin = originOf(explicit)
            if (origin.isNotEmpty()) return origin
        }
        return originOf(connection.baseUrl)
    }

    fun readDocs(connection: GatewayConnection, get: (String) -> Pair<Int, String>): ProviderDocsResult {
        if (connection.type == "mcp") {
            return ProviderDocsResult(false, true, INVALID, "仅 HTTP 连接可读取提供方说明书")
        }
        if (connection.agentDocs.isEmpty()) {
            return ProviderDocsResult(
                true,
                true,
                "docs_none",
                "无提供方说明书。请用 list_capabilities 里该连接的 schema 调用；不要因此判断连接失败。",
            )
        }
        val origin = docsOrigin(connection)
        if (origin.isEmpty()) {
            return ProviderDocsResult(false, true, INVALID, "连接缺少可解析的说明书源")
        }
        val out = mutableListOf<JSONObject>()
        for (doc in connection.agentDocs) {
            val rel =
                try {
                    relativePath(doc.path, "docs.path")
                } catch (e: ProviderIndexError) {
                    return ProviderDocsResult(false, false, INVALID, e.message ?: "说明书路径非法")
                }
            val (status, text) =
                try {
                    get("$origin$rel")
                } catch (_: Exception) {
                    return ProviderDocsResult(false, false, "docs_fetch_failed", "无法读取说明书 $rel")
                }
            if (status == 404) continue
            if (status !in 200..299) {
                return ProviderDocsResult(false, false, "docs_fetch_failed", "说明书 $rel 返回 HTTP $status")
            }
            out.add(
                JSONObject()
                    .put("path", rel)
                    .put("title", doc.title)
                    .put("text", text)
                    .put("truncated", text.toByteArray(Charsets.UTF_8).size >= 32 * 1024),
            )
        }
        if (out.isEmpty()) {
            return ProviderDocsResult(
                true,
                true,
                "docs_none",
                "无提供方说明书。请用 list_capabilities 里该连接的 schema 调用；不要因此判断连接失败。",
            )
        }
        return ProviderDocsResult(true, false, "", "", out)
    }
}
