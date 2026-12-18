package app.sepzok.runtime.gateway

import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import org.json.JSONObject

class GatewayPolicy {
    private data class PendingToken(
        val token: String,
        val expiresAt: Long,
        var used: Boolean = false,
    )

    private val pendingTokens = ConcurrentHashMap<String, PendingToken>()

    fun hashArgs(args: Any?): String {
        val payload =
            when (args) {
                null -> "{}"
                is String -> args
                else -> args.toString()
            }
        val digest = MessageDigest.getInstance("SHA-256").digest(payload.toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it) }
    }

    fun confirmKey(principal: String, connectionId: String, name: String, argsHash: String): String {
        val raw = "$principal|$connectionId|$name|$argsHash"
        val digest = MessageDigest.getInstance("SHA-256").digest(raw.toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it) }
    }

    fun issueConfirmToken(
        principal: String,
        connectionId: String,
        name: String,
        argsHash: String,
    ): Pair<String, Int> {
        val token = GatewayStore.randomHex(24)
        val key = confirmKey(principal, connectionId, name, argsHash)
        pendingTokens[key] =
            PendingToken(token = token, expiresAt = System.currentTimeMillis() + CONFIRM_TTL_MS)
        return token to (CONFIRM_TTL_MS / 1000).toInt()
    }

    fun consumeConfirmToken(
        principal: String,
        connectionId: String,
        name: String,
        argsHash: String,
        confirmToken: String,
    ): Boolean {
        val key = confirmKey(principal, connectionId, name, argsHash)
        val entry = pendingTokens[key] ?: return false
        if (entry.used) return false
        if (System.currentTimeMillis() > entry.expiresAt) {
            pendingTokens.remove(key)
            return false
        }
        if (entry.token != confirmToken) return false
        pendingTokens.remove(key)
        return true
    }

    fun cleanupExpiredTokens() {
        val now = System.currentTimeMillis()
        pendingTokens.entries.removeIf { now > it.value.expiresAt }
    }

    fun findConnection(config: GatewayConfig, connectionId: String): GatewayConnection? =
        config.connections.find { it.id == connectionId }

    fun findRoute(connection: GatewayConnection, name: String): GatewayRoute? =
        connection.routes.find { it.name == name }

    fun findGrant(
        config: GatewayConfig,
        principal: String,
        connectionId: String,
        capabilityName: String,
    ): GatewayGrant? =
        config.grants.find {
            it.principal == principal &&
                it.connectionId == connectionId &&
                it.enabled &&
                it.capabilities.contains(capabilityName)
        }

    fun listCapabilitiesForPrincipal(config: GatewayConfig, principal: String): List<org.json.JSONObject> {
        val out = mutableListOf<org.json.JSONObject>()
        for (grant in config.grants) {
            if (grant.principal != principal || !grant.enabled) continue
            val conn = findConnection(config, grant.connectionId) ?: continue
            if (!conn.enabled) continue
            for (capName in grant.capabilities) {
                val route = findRoute(conn, capName) ?: continue
                val cap =
                    org.json.JSONObject()
                        .put("connectionId", conn.id)
                        .put("connectionLabel", conn.label)
                        .put("name", route.name)
                        .put("type", conn.type)
                        .put("provider", conn.provider)
                        .put("method", route.method)
                        .put("path", route.path)
                        .put("readOnly", route.readOnly)
                        .put("confirmRequired", route.confirmRequired)
                        .put("description", route.description)
                if (!route.inputSchemaJson.isNullOrBlank()) {
                    try {
                        cap.put("inputSchema", org.json.JSONObject(route.inputSchemaJson))
                    } catch (_: Exception) {
                        /* omit */
                    }
                }
                out.add(cap)
            }
        }
        return out
    }

    data class PolicyResult(
        val ok: Boolean,
        val code: Int,
        val error: String? = null,
        val confirmRequired: Boolean = false,
        val connection: GatewayConnection? = null,
        val route: GatewayRoute? = null,
    )

    fun checkInvokePolicy(
        config: GatewayConfig,
        principal: String,
        connectionId: String,
        name: String,
        argsHash: String,
        confirmToken: String?,
        args: JSONObject? = null,
    ): PolicyResult {
        val conn = findConnection(config, connectionId)
            ?: return PolicyResult(false, 404, "未知连接：$connectionId")
        if (!conn.enabled) return PolicyResult(false, 403, "连接已禁用：$connectionId")
        val route = findRoute(conn, name)
            ?: return PolicyResult(false, 404, "未知能力：$name")
        val grant = findGrant(config, principal, connectionId, name)
        if (grant == null && !hostSettingsReadOnlyBypass(principal, connectionId, route)) {
            return PolicyResult(false, 403, "未授权：$principal → $connectionId.$name")
        }

        var forceConfirm =
            route.confirmRequired ||
                (!route.readOnly && route.method != "GET" && route.method != "HEAD")

        if (forceConfirm && confirmToken.isNullOrBlank()) {
            return PolicyResult(false, 428, "此操作需要用户确认", confirmRequired = true)
        }
        if (forceConfirm && !confirmToken.isNullOrBlank()) {
            val valid =
                consumeConfirmToken(principal, connectionId, name, argsHash, confirmToken)
            if (!valid) return PolicyResult(false, 403, "确认令牌无效或已过期")
        }
        return PolicyResult(true, 200, connection = conn, route = route)
    }

    fun upsertGrant(config: GatewayConfig, grant: GatewayGrant) {
        val idx =
            config.grants.indexOfFirst {
                it.principal == grant.principal && it.connectionId == grant.connectionId
            }
        if (idx >= 0) {
            config.grants[idx] = grant
        } else {
            config.grants.add(grant)
        }
    }

    fun hasConnectionGrant(config: GatewayConfig, principal: String, connectionId: String): Boolean {
        return config.grants.any {
            it.principal == principal && it.connectionId == connectionId && it.enabled
        }
    }

    fun expandGrantCapabilities(
        config: GatewayConfig,
        principal: String,
        connectionId: String,
        names: List<String>,
    ): Boolean {
        val grant =
            config.grants.find {
                it.principal == principal && it.connectionId == connectionId && it.enabled
            } ?: return false
        val set = grant.capabilities.toMutableSet()
        names.forEach { name -> if (name.isNotBlank()) set.add(name) }
        grant.capabilities.clear()
        grant.capabilities.addAll(set)
        return true
    }

    fun revokePrincipalGrants(config: GatewayConfig, principal: String): Int {
        val before = config.grants.size
        config.grants.removeAll { it.principal == principal }
        return before - config.grants.size
    }

    fun setConnectionEnabled(config: GatewayConfig, connectionId: String, enabled: Boolean) {
        val conn = findConnection(config, connectionId)
            ?: throw IllegalArgumentException("未知连接：$connectionId")
        conn.enabled = enabled
    }

    fun upsertConnection(config: GatewayConfig, raw: JSONObject): GatewayConnection {
        val id = raw.optString("id", "")
        if (id.isBlank() || !id.matches(Regex("^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$"))) {
            throw IllegalArgumentException("连接 id 非法（字母数字开头，最长 64）")
        }
        val routes = mutableListOf<GatewayRoute>()
        val hasRoutesKey = raw.has("routes")
        val rs = raw.optJSONArray("routes")
        if (rs != null) {
            for (i in 0 until rs.length()) {
                val r = rs.getJSONObject(i)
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
        }
        val type = raw.optString("type", "http")
        val provider = raw.optString("provider", "http")
        val idx = config.connections.indexOfFirst { it.id == id }
        val resolvedRoutes =
            when {
                hasRoutesKey -> routes
                idx >= 0 -> config.connections[idx].routes
                type == "mcp" || provider == "mcp" -> emptyList()
                else -> emptyList()
            }
        val next =
            GatewayConnection(
                id = id,
                type = type,
                enabled = raw.optBoolean("enabled", true),
                label = raw.optString("label", id),
                baseUrl = raw.optString("baseUrl", ""),
                credentialRef = raw.optString("credentialRef", ""),
                routes = resolvedRoutes,
                provider = provider,
                defaultModel = raw.optString("defaultModel", ""),
                speechAsrRoute = raw.optString("speechAsrRoute", "cloud"),
                speechTtsRoute = raw.optString("speechTtsRoute", "cloud"),
                speechAsrPackId = raw.optString("speechAsrPackId", ""),
                speechTtsPackId = raw.optString("speechTtsPackId", ""),
                agentIndexUrl =
                    if (raw.has("agentIndexUrl")) raw.optString("agentIndexUrl", "")
                    else if (idx >= 0) config.connections[idx].agentIndexUrl
                    else "",
                agentIndexPinned =
                    if (raw.has("agentIndexPinned")) raw.optBoolean("agentIndexPinned", false)
                    else if (idx >= 0) config.connections[idx].agentIndexPinned
                    else false,
                templateRoutes =
                    if (raw.has("templateRoutes")) GatewayJson.parseRouteList(raw.optJSONArray("templateRoutes"))
                    else if (idx >= 0 && config.connections[idx].templateRoutes.isNotEmpty())
                        config.connections[idx].templateRoutes
                    else resolvedRoutes,
                indexCode =
                    if (raw.has("indexCode")) raw.optString("indexCode", "")
                    else if (idx >= 0) config.connections[idx].indexCode
                    else "",
                agentDocs =
                    if (raw.has("agentDocs")) GatewayJson.parseDocList(raw.optJSONArray("agentDocs"))
                    else if (idx >= 0) config.connections[idx].agentDocs
                    else emptyList(),
            )
        if (idx >= 0) {
            config.connections[idx] = next
        } else {
            config.connections.add(next)
        }
        return findConnection(config, id)!!
    }

    fun deleteConnection(config: GatewayConfig, connectionId: String): Pair<Int, Int> {
        val before = config.connections.size
        config.connections.removeAll { it.id == connectionId }
        val removedConn = before - config.connections.size
        val beforeGrants = config.grants.size
        config.grants.removeAll { it.connectionId == connectionId }
        return removedConn to (beforeGrants - config.grants.size)
    }

    companion object {
        private const val CONFIRM_TTL_MS = 60_000L

        fun sanitizePrincipal(raw: String?): String? {
            if (raw == "agent") return "agent"
            if (raw == "host:settings") return "host:settings"
            if (raw != null && raw.startsWith("app:")) {
                val id = raw.substring(4).take(128)
                if (id.isEmpty()) return null
                return "app:$id"
            }
            return null
        }

        /** Settings host UI — read-only official host connections without per-app grant. */
        fun hostSettingsReadOnlyBypass(
            principal: String,
            connectionId: String,
            route: GatewayRoute,
        ): Boolean =
            principal == "host:settings" &&
                (connectionId == "sepzok-speech" ||
                    connectionId == "sepzok-llm" ||
                    connectionId == "sepzok-reply") &&
                route.readOnly

        /** @deprecated use hostSettingsReadOnlyBypass */
        fun hostSettingsSpeechBypass(
            principal: String,
            connectionId: String,
            route: GatewayRoute,
        ): Boolean = hostSettingsReadOnlyBypass(principal, connectionId, route)
    }
}
