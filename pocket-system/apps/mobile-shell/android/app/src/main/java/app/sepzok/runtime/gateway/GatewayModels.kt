package app.sepzok.runtime.gateway

import app.sepzok.plugin.GatewayPreset
import app.sepzok.plugin.OpenAiProtocol

import org.json.JSONArray
import org.json.JSONObject

data class GatewayRoute(
    val name: String,
    val method: String = "GET",
    val path: String = "/",
    val readOnly: Boolean = false,
    val confirmRequired: Boolean = false,
    val invokeStyle: String = "",
    val description: String = "",
    val inputSchemaJson: String? = null,
    val jsonMapJson: String? = null,
) {
    fun toPublicJson(): JSONObject {
        val o =
            JSONObject()
                .put("name", name)
                .put("method", method)
                .put("path", path)
                .put("readOnly", readOnly)
                .put("confirmRequired", confirmRequired)
                .put("invokeStyle", invokeStyle)
                .put("description", description)
        if (!inputSchemaJson.isNullOrBlank()) {
            try {
                o.put("inputSchema", JSONObject(inputSchemaJson))
            } catch (_: Exception) {
                /* omit invalid schema */
            }
        }
        if (!jsonMapJson.isNullOrBlank()) {
            try {
                o.put("jsonMap", JSONObject(jsonMapJson))
            } catch (_: Exception) {
                /* omit invalid map */
            }
        }
        return o
    }
}

data class GatewayConnection(
    val id: String,
    val type: String,
    var enabled: Boolean,
    val label: String,
    var baseUrl: String,
    var credentialRef: String,
    val routes: List<GatewayRoute>,
    var provider: String = "http",
    var defaultModel: String = "",
    var speechAsrRoute: String = "cloud",
    var speechTtsRoute: String = "cloud",
    var speechAsrPackId: String = "",
    var speechTtsPackId: String = "",
    var agentIndexUrl: String = "",
    var agentIndexPinned: Boolean = false,
    val templateRoutes: List<GatewayRoute> = emptyList(),
    var indexCode: String = "",
    val agentDocs: List<ProviderDoc> = emptyList(),
) {
    fun toPublicJson(): JSONObject {
        val routesJson = JSONArray()
        routes.forEach { routesJson.put(it.toPublicJson()) }
        val docsJson = JSONArray()
        agentDocs.forEach { doc ->
            docsJson.put(JSONObject().put("path", doc.path).put("title", doc.title))
        }
        return JSONObject()
            .put("id", id)
            .put("type", type)
            .put("provider", provider)
            .put("enabled", enabled)
            .put("label", label)
            .put("baseUrl", baseUrl)
            .put("defaultModel", defaultModel)
            .put("credentialRef", credentialRef)
            .put("speechAsrRoute", speechAsrRoute)
            .put("speechTtsRoute", speechTtsRoute)
            .put("speechAsrPackId", speechAsrPackId)
            .put("speechTtsPackId", speechTtsPackId)
            .put("agentIndexUrl", agentIndexUrl)
            .put("agentIndexPinned", agentIndexPinned)
            .put("indexCode", indexCode)
            .put("agentDocs", docsJson)
            .put("routes", routesJson)
    }
}

data class GatewayGrant(
    val principal: String,
    val connectionId: String,
    val capabilities: MutableList<String>,
    var enabled: Boolean = true,
) {
    fun toJson(): JSONObject {
        val caps = JSONArray()
        capabilities.forEach { caps.put(it) }
        return JSONObject()
            .put("principal", principal)
            .put("connectionId", connectionId)
            .put("capabilities", caps)
            .put("enabled", enabled)
    }
}

data class GatewayConfig(
    var port: Int = 18402,
    val connections: MutableList<GatewayConnection> = mutableListOf(),
    val grants: MutableList<GatewayGrant> = mutableListOf(),
) {
    fun toPublicJson(): JSONObject {
        val conns = JSONArray()
        connections.forEach { conns.put(it.toPublicJson()) }
        val grantsJson = JSONArray()
        grants.forEach { grantsJson.put(it.toJson()) }
        return JSONObject()
            .put("port", port)
            .put("connections", conns)
            .put("grants", grantsJson)
    }
}

data class Credential(
    val type: String,
    val token: String? = null,
    val name: String? = null,
    val value: String? = null,
)

data class InvokeHttpResult(
    val ok: Boolean,
    val status: Int,
    val data: Any?,
    val truncated: Boolean,
    val bytes: Int,
)

object GatewayJson {
    fun defaultConfig(): GatewayConfig {
        val llm =
            GatewayConnection(
                id = "sepzok-llm",
                type = "http",
                enabled = false,
                label = "宿主 LLM（OpenAI 兼容）",
                baseUrl = GatewayPreset.baseUrl?.invoke().orEmpty(),
                credentialRef = "sepzok-llm",
                provider = "openai_compat",
                defaultModel = GatewayPreset.defaultModel?.invoke().orEmpty(),
                routes =
                    listOf(
                        GatewayRoute(
                            name = "chat_completions",
                            method = "POST",
                            path = OpenAiProtocol.path?.invoke().orEmpty(),
                            readOnly = true,
                            confirmRequired = false,
                            invokeStyle = "openai_chat",
                        ),
                    ),
            )
        val web =
            GatewayConnection(
                id = "sepzok-web",
                type = "http",
                enabled = false,
                label = "联网搜索（随造云 / 腾讯 WSA）",
                baseUrl = "",
                credentialRef = "sepzok-web",
                provider = "sepzok_web_search",
                routes =
                    listOf(
                        GatewayRoute(
                            name = "web_search",
                            method = "POST",
                            path = "/web-search",
                            readOnly = true,
                            confirmRequired = false,
                            invokeStyle = "json_body",
                        ),
                        GatewayRoute(
                            name = "news_headlines",
                            method = "POST",
                            path = "/web-search/news",
                            readOnly = true,
                            confirmRequired = false,
                            invokeStyle = "json_body",
                        ),
                    ),
            )
        val demo =
            GatewayConnection(
                id = "demo-http",
                type = "http",
                enabled = false,
                label = "示例 HTTP API",
                baseUrl = "https://httpbin.org",
                credentialRef = "",
                provider = "http",
                routes =
                    listOf(
                        GatewayRoute(
                            name = "get_ip",
                            method = "GET",
                            path = "/ip",
                            readOnly = true,
                            confirmRequired = false,
                        ),
                    ),
            )
        return GatewayConfig(connections = mutableListOf(llm, web, demo), grants = mutableListOf())
    }

    fun ensureBuiltins(config: GatewayConfig) {
        OfficialIds.rewriteConfig(config)
        val ids = config.connections.map { it.id }.toSet()
        val defaults = defaultConfig().connections
        if (!ids.contains("sepzok-llm")) {
            config.connections.add(0, defaults[0])
        }
        if (!ids.contains("sepzok-web")) {
            val idx = config.connections.indexOfFirst { it.id == "sepzok-llm" }
            config.connections.add(if (idx >= 0) idx + 1 else 0, defaults.first { it.id == "sepzok-web" })
        }
        if (!ids.contains("demo-http")) {
            config.connections.add(defaults.first { it.id == "demo-http" })
        }
    }

    private fun routeToJson(r: GatewayRoute): JSONObject {
        val routeJson =
            JSONObject()
                .put("name", r.name)
                .put("method", r.method)
                .put("path", r.path)
                .put("readOnly", r.readOnly)
                .put("confirmRequired", r.confirmRequired)
                .put("invokeStyle", r.invokeStyle)
                .put("description", r.description)
        if (!r.inputSchemaJson.isNullOrBlank()) {
            try {
                routeJson.put("inputSchema", JSONObject(r.inputSchemaJson))
            } catch (_: Exception) {
                /* skip */
            }
        }
        if (!r.jsonMapJson.isNullOrBlank()) {
            try {
                routeJson.put("jsonMap", JSONObject(r.jsonMapJson))
            } catch (_: Exception) {
                /* skip */
            }
        }
        return routeJson
    }

    internal fun parseRouteList(rs: JSONArray?): List<GatewayRoute> {
        if (rs == null) return emptyList()
        val routes = mutableListOf<GatewayRoute>()
        for (j in 0 until rs.length()) {
            val r = rs.getJSONObject(j)
            routes.add(
                GatewayRoute(
                    name = r.getString("name"),
                    method = r.optString("method", "GET"),
                    path = r.optString("path", "/"),
                    readOnly = r.optBoolean("readOnly", false),
                    confirmRequired = r.optBoolean("confirmRequired", false),
                    invokeStyle = r.optString("invokeStyle", ""),
                    description = r.optString("description", ""),
                    inputSchemaJson = r.optJSONObject("inputSchema")?.toString(),
                    jsonMapJson = r.optJSONObject("jsonMap")?.toString(),
                ),
            )
        }
        return routes
    }

    internal fun parseDocList(docs: JSONArray?): List<ProviderDoc> {
        if (docs == null) return emptyList()
        val out = mutableListOf<ProviderDoc>()
        for (i in 0 until docs.length()) {
            val item = docs.opt(i)
            if (item is String) {
                out.add(ProviderDoc(path = item))
            } else if (item is JSONObject) {
                out.add(
                    ProviderDoc(
                        path = item.optString("path", ""),
                        title = item.optString("title", ""),
                    ),
                )
            }
        }
        return out
    }

    fun parseConfig(raw: String): GatewayConfig {
        val obj = JSONObject(raw)
        val connections = mutableListOf<GatewayConnection>()
        val conns = obj.optJSONArray("connections") ?: JSONArray()
        for (i in 0 until conns.length()) {
            val c = conns.getJSONObject(i)
            val routes = mutableListOf<GatewayRoute>()
            val rs = c.optJSONArray("routes") ?: JSONArray()
            for (j in 0 until rs.length()) {
                val r = rs.getJSONObject(j)
                val schemaObj = r.optJSONObject("inputSchema")
                routes.add(
                    GatewayRoute(
                        name = r.getString("name"),
                        method = r.optString("method", "GET"),
                        path = r.optString("path", "/"),
                        readOnly = r.optBoolean("readOnly", false),
                        confirmRequired = r.optBoolean("confirmRequired", false),
                        invokeStyle = r.optString("invokeStyle", ""),
                        description = r.optString("description", ""),
                        inputSchemaJson = schemaObj?.toString(),
                        jsonMapJson = r.optJSONObject("jsonMap")?.toString(),
                    ),
                )
            }
            connections.add(
                GatewayConnection(
                    id = c.getString("id"),
                    type = c.optString("type", "http"),
                    enabled = c.optBoolean("enabled", true),
                    label = c.optString("label", c.getString("id")),
                    baseUrl = c.optString("baseUrl", ""),
                    credentialRef = c.optString("credentialRef", ""),
                    routes = routes,
                    provider = c.optString("provider", "http"),
                    defaultModel = c.optString("defaultModel", ""),
                    speechAsrRoute = c.optString("speechAsrRoute", "cloud"),
                    speechTtsRoute = c.optString("speechTtsRoute", "cloud"),
                    speechAsrPackId = c.optString("speechAsrPackId", ""),
                    speechTtsPackId = c.optString("speechTtsPackId", ""),
                    agentIndexUrl = c.optString("agentIndexUrl", ""),
                    agentIndexPinned = c.optBoolean("agentIndexPinned", false),
                    templateRoutes = parseRouteList(c.optJSONArray("templateRoutes")),
                    indexCode = c.optString("indexCode", ""),
                    agentDocs = parseDocList(c.optJSONArray("agentDocs")),
                ),
            )
        }
        val grants = mutableListOf<GatewayGrant>()
        val gs = obj.optJSONArray("grants") ?: JSONArray()
        for (i in 0 until gs.length()) {
            val g = gs.getJSONObject(i)
            val caps = mutableListOf<String>()
            val ca = g.optJSONArray("capabilities") ?: JSONArray()
            for (j in 0 until ca.length()) caps.add(ca.getString(j))
            grants.add(
                GatewayGrant(
                    principal = g.getString("principal"),
                    connectionId = g.getString("connectionId"),
                    capabilities = caps,
                    enabled = g.optBoolean("enabled", true),
                ),
            )
        }
        val config =
            GatewayConfig(
                port = obj.optInt("port", 18402),
                connections = connections,
                grants = grants,
            )
        ensureBuiltins(config)
        return config
    }

    fun configToStorage(config: GatewayConfig): String {
        val conns = JSONArray()
        for (c in config.connections) {
            val routes = JSONArray()
            for (r in c.routes) {
                val routeJson =
                    JSONObject()
                        .put("name", r.name)
                        .put("method", r.method)
                        .put("path", r.path)
                        .put("readOnly", r.readOnly)
                        .put("confirmRequired", r.confirmRequired)
                        .put("invokeStyle", r.invokeStyle)
                        .put("description", r.description)
                if (!r.inputSchemaJson.isNullOrBlank()) {
                    try {
                        routeJson.put("inputSchema", JSONObject(r.inputSchemaJson))
                    } catch (_: Exception) {
                        /* skip */
                    }
                }
                if (!r.jsonMapJson.isNullOrBlank()) {
                    try {
                        routeJson.put("jsonMap", JSONObject(r.jsonMapJson))
                    } catch (_: Exception) {
                        /* skip */
                    }
                }
                routes.put(routeJson)
            }
            conns.put(
                JSONObject()
                    .put("id", c.id)
                    .put("type", c.type)
                    .put("provider", c.provider)
                    .put("enabled", c.enabled)
                    .put("label", c.label)
                    .put("baseUrl", c.baseUrl)
                    .put("defaultModel", c.defaultModel)
                    .put("credentialRef", c.credentialRef)
                    .put("speechAsrRoute", c.speechAsrRoute)
                    .put("speechTtsRoute", c.speechTtsRoute)
                    .put("speechAsrPackId", c.speechAsrPackId)
                    .put("speechTtsPackId", c.speechTtsPackId)
                    .put("agentIndexUrl", c.agentIndexUrl)
                    .put("agentIndexPinned", c.agentIndexPinned)
                    .put("indexCode", c.indexCode)
                    .put("templateRoutes", JSONArray().also { arr ->
                        c.templateRoutes.forEach { arr.put(routeToJson(it)) }
                    })
                    .put("agentDocs", JSONArray().also { arr ->
                        c.agentDocs.forEach { doc ->
                            arr.put(JSONObject().put("path", doc.path).put("title", doc.title))
                        }
                    })
                    .put("routes", routes),
            )
        }
        val grants = JSONArray()
        config.grants.forEach { grants.put(it.toJson()) }
        return JSONObject()
            .put("port", config.port)
            .put("connections", conns)
            .put("grants", grants)
            .toString(2)
    }

    fun parseCredentials(raw: String): MutableMap<String, Credential> {
        val out = mutableMapOf<String, Credential>()
        val obj = JSONObject(raw)
        val keys = obj.keys()
        while (keys.hasNext()) {
            val ref = keys.next()
            val c = obj.getJSONObject(ref)
            var value =
                if (c.has("value")) c.optString("value") else null
            // Persist headers map as JSON string in value for type=headers
            if (value.isNullOrBlank() && c.optString("type") == "headers") {
                val headersObj = c.optJSONObject("headers")
                if (headersObj != null) value = headersObj.toString()
            }
            out[ref] =
                Credential(
                    type = c.optString("type", "bearer"),
                    token = if (c.has("token")) c.optString("token") else null,
                    name = if (c.has("name")) c.optString("name") else null,
                    value = value,
                )
        }
        return out
    }

    fun credentialsToStorage(creds: Map<String, Credential>): String {
        val obj = JSONObject()
        for ((ref, c) in creds) {
            val item = JSONObject().put("type", c.type)
            if (c.token != null) item.put("token", c.token)
            if (c.name != null) item.put("name", c.name)
            if (c.value != null) item.put("value", c.value)
            obj.put(ref, item)
        }
        return obj.toString(2)
    }
}
