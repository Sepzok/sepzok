package app.sepzok.runtime.gateway

import android.content.Context
import android.util.Log
import app.sepzok.plugin.LlmRuntime
import app.sepzok.plugin.SpeechRuntime
import app.sepzok.runtime.llm.LlmChatPayload
import okhttp3.Call
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/**
 * In-process gateway for the Android shell. Same capability contract as Node gateway/.
 * [onStreamEvent] pushes invokeStream chunks to the top-level SPA (LAN-style).
 */
class GatewayCore(
    context: Context,
    private val onStreamEvent: ((JSONObject) -> Unit)? = null,
    private val speechOnDevice: SpeechRuntime? = null,
    private val llmOnDevice: LlmRuntime? = null,
) {
    private val store = GatewayStore(context.applicationContext)
    private val policy = GatewayPolicy()
    private val rateLimit = GatewayRateLimit()
    private val invoker = HttpInvoker()
    private val mcpClient = McpHttpClient()
    private val audit = GatewayAudit(store)
    private val streamExecutor = Executors.newCachedThreadPool()
    private val activeStreams = ConcurrentHashMap<String, Call>()

    val version: String = VERSION

    fun hostSessionSecret(): String = store.hostSessionSecret

    /**
     * JSON-RPC entry used by [SepzokAndroid.gatewayRpc].
     * For invoke / invokeStream / confirm / capabilities.list: [principal] RPC arg
     * is authoritative; body.principal is stripped (untrusted).
     * For grants.upsert / grants.revoke: body.principal is the grant subject and
     * must be kept (management API; not the invoke caller identity).
     * @return envelope `{ ok, status, body }`
     */
    fun rpc(secret: String?, principal: String?, method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) JSONObject()
                else JSONObject(bodyJson)
            // Strip body.principal except grant management (needs grant subject).
            if (method != "grants.upsert" && method != "grants.revoke") {
                body.remove("principal")
            }
            when (method) {
                "health" -> ok(200, healthBody())
                "pair" -> handlePair(secret)
                else -> {
                    if (!authorize(secret)) {
                        err(401, "未授权：需要 host session secret")
                    } else {
                        dispatchAuthed(method, principal, body)
                    }
                }
            }
        } catch (e: Throwable) {
            err(500, e.message ?: e.toString())
        }
    }

    private fun dispatchAuthed(
        method: String,
        principalParam: String?,
        body: JSONObject,
    ): String {
        return when (method) {
            "config.get" -> ok(200, store.config.toPublicJson())
            "connections.toggle" -> {
                policy.setConnectionEnabled(
                    store.config,
                    body.getString("connectionId"),
                    body.optBoolean("enabled", false),
                )
                store.saveConfig()
                audit.append(
                    JSONObject()
                        .put("action", "connection.toggle")
                        .put("connectionId", body.getString("connectionId"))
                        .put("enabled", body.optBoolean("enabled", false)),
                )
                ok(200, JSONObject().put("ok", true))
            }
            "connections.upsert" -> {
                val connBody = body.optJSONObject("connection") ?: body
                val saved = policy.upsertConnection(store.config, connBody)
                store.saveConfig()
                audit.append(
                    JSONObject().put("action", "connection.upsert").put("connectionId", saved.id),
                )
                ok(200, JSONObject().put("ok", true).put("connection", saved.toPublicJson()))
            }
            "connections.delete" -> {
                val connectionId = body.optString("connectionId", "")
                if (connectionId.isBlank()) return err(400, "需要 connectionId")
                if (connectionId == "sepzok-llm") {
                    return err(400, "不能删除内置 sepzok-llm 连接")
                }
                val (removedConn, removedGrants) =
                    policy.deleteConnection(store.config, connectionId)
                store.saveConfig()
                audit.append(
                    JSONObject()
                        .put("action", "connection.delete")
                        .put("connectionId", connectionId)
                        .put("removedConnections", removedConn)
                        .put("removedGrants", removedGrants),
                )
                ok(
                    200,
                    JSONObject()
                        .put("ok", true)
                        .put("removedConnections", removedConn)
                        .put("removedGrants", removedGrants),
                )
            }
            "connections.probe" -> probeConnection(body)
            "grants.upsert" -> {
                val grantPrincipal = body.optString("principal", "").trim()
                val connectionId = body.optString("connectionId", "").trim()
                if (grantPrincipal.isBlank()) {
                    return err(400, "grants.upsert 需要 body.principal（授权主体，如 app:{id}）")
                }
                if (connectionId.isBlank()) {
                    return err(400, "grants.upsert 需要 body.connectionId")
                }
                if (GatewayPolicy.sanitizePrincipal(grantPrincipal) == null) {
                    return err(400, "无效的 principal：$grantPrincipal")
                }
                val capsArr = body.optJSONArray("capabilities") ?: JSONArray()
                val caps = mutableListOf<String>()
                for (i in 0 until capsArr.length()) caps.add(capsArr.getString(i))
                policy.upsertGrant(
                    store.config,
                    GatewayGrant(
                        principal = grantPrincipal,
                        connectionId = connectionId,
                        capabilities = caps,
                        enabled = body.optBoolean("enabled", true),
                    ),
                )
                store.saveConfig()
                audit.append(
                    JSONObject()
                        .put("action", "grant.upsert")
                        .put("principal", grantPrincipal)
                        .put("connectionId", connectionId)
                        .put("capabilities", capsArr),
                )
                ok(200, JSONObject().put("ok", true))
            }
            "grants.revoke" -> {
                val principal = body.optString("principal", "").trim()
                if (principal.isBlank()) {
                    return err(400, "grants.revoke 需要 body.principal")
                }
                val removed = policy.revokePrincipalGrants(store.config, principal)
                store.saveConfig()
                audit.append(
                    JSONObject()
                        .put("action", "grant.revoke")
                        .put("principal", principal)
                        .put("removed", removed),
                )
                ok(200, JSONObject().put("ok", true).put("removed", removed))
            }
            "credentials.upsert" -> {
                val ref = body.optString("ref", "")
                val credObj = body.optJSONObject("credential")
                if (ref.isBlank() || credObj == null) {
                    err(400, "需要 ref 与 credential")
                } else {
                    var value =
                        if (credObj.has("value")) credObj.optString("value") else null
                    if (value.isNullOrBlank() && credObj.optString("type") == "headers") {
                        val headersObj = credObj.optJSONObject("headers")
                        if (headersObj != null) value = headersObj.toString()
                    }
                    store.upsertCredential(
                        ref,
                        Credential(
                            type = credObj.optString("type", "bearer"),
                            token = if (credObj.has("token")) credObj.optString("token") else null,
                            name = if (credObj.has("name")) credObj.optString("name") else null,
                            value = value,
                        ),
                    )
                    audit.append(JSONObject().put("action", "credential.upsert").put("ref", ref))
                    ok(200, JSONObject().put("ok", true))
                }
            }
            "http.indexRefresh" -> {
                val connectionId = body.optString("connectionId", "").trim()
                if (connectionId.isBlank()) {
                    err(400, "需要 connectionId")
                } else {
                    val conn = store.config.connections.find { it.id == connectionId }
                    if (conn == null) {
                        err(404, "未知连接：$connectionId")
                    } else if (conn.type == "mcp") {
                        err(400, "仅 HTTP 连接可刷新索引")
                    } else {
                        val result = ProviderIndex.refresh(conn) { url -> ProviderIndex.httpGet(url) }
                        val idx = store.config.connections.indexOfFirst { it.id == connectionId }
                        store.config.connections[idx] = result.connection
                        store.saveConfig()
                        audit.append(
                            JSONObject()
                                .put("action", "http.indexRefresh")
                                .put("connectionId", connectionId)
                                .put("code", result.code)
                                .put("ok", result.ok),
                        )
                        ok(
                            200,
                            JSONObject()
                                .put("ok", result.ok)
                                .put("code", result.code)
                                .put("connection", result.connection.toPublicJson()),
                        )
                    }
                }
            }
            "http.readDocs" -> {
                val principal = GatewayPolicy.sanitizePrincipal(principalParam)
                val connectionId = body.optString("connectionId", "").trim()
                if (principal == null) {
                    err(400, "缺少或无效的 principal")
                } else if (connectionId.isBlank()) {
                    err(400, "需要 connectionId")
                } else {
                    val conn = store.config.connections.find { it.id == connectionId }
                    if (conn == null) {
                        err(404, "未知连接：$connectionId")
                    } else if (!policy.hasConnectionGrant(store.config, principal, connectionId)) {
                        err(403, "未授权：$principal → $connectionId")
                    } else if (conn.type == "mcp") {
                        err(400, "仅 HTTP 连接可读取提供方说明书")
                    } else {
                        val result = ProviderIndex.readDocs(conn) { url -> ProviderIndex.httpGet(url) }
                        val docsArr = JSONArray()
                        result.docs.forEach { docsArr.put(it) }
                        ok(
                            200,
                            JSONObject()
                                .put("ok", result.ok)
                                .put("empty", result.empty)
                                .put("code", result.code)
                                .put("message", result.message)
                                .put("docs", docsArr),
                        )
                    }
                }
            }
            "http.registerRoutes" -> {
                val principal = GatewayPolicy.sanitizePrincipal(principalParam)
                val connectionId = body.optString("connectionId", "").trim()
                if (principal == null) {
                    err(400, "缺少或无效的 principal")
                } else if (connectionId.isBlank()) {
                    err(400, "需要 connectionId")
                } else {
                    val conn = store.config.connections.find { it.id == connectionId }
                    if (conn == null) {
                        err(404, "未知连接：$connectionId")
                    } else if (!policy.hasConnectionGrant(store.config, principal, connectionId)) {
                        err(403, "未授权：$principal → $connectionId")
                    } else if (conn.type == "mcp") {
                        err(400, "仅 HTTP 连接可登记路由")
                    } else {
                        val routesArr = body.optJSONArray("routes") ?: JSONArray()
                        val result = ProviderIndex.registerRoutes(conn, routesArr)
                        if (!result.ok) {
                            err(400, result.error)
                        } else {
                            val idx = store.config.connections.indexOfFirst { it.id == connectionId }
                            store.config.connections[idx] = result.connection
                            policy.expandGrantCapabilities(
                                store.config,
                                principal,
                                connectionId,
                                result.names,
                            )
                            store.saveConfig()
                            val namesArr = JSONArray()
                            result.names.forEach { namesArr.put(it) }
                            audit.append(
                                JSONObject()
                                    .put("action", "http.registerRoutes")
                                    .put("connectionId", connectionId)
                                    .put("principal", principal)
                                    .put("names", namesArr),
                            )
                            ok(
                                200,
                                JSONObject()
                                    .put("ok", true)
                                    .put("names", namesArr)
                                    .put("connection", result.connection.toPublicJson()),
                            )
                        }
                    }
                }
            }
            "mcp.toolsRefresh" -> {
                val connectionId = body.optString("connectionId", "").trim()
                if (connectionId.isBlank()) {
                    err(400, "需要 connectionId")
                } else {
                    val conn = store.config.connections.find { it.id == connectionId }
                    if (conn == null) {
                        err(404, "未知连接：$connectionId")
                    } else if (conn.type != "mcp") {
                        err(400, "仅手机端 MCP 连接可刷新工具")
                    } else {
                        try {
                            val routes = mcpClient.listTools(conn, store.credentials)
                            val updated = conn.copy(routes = routes)
                            val idx = store.config.connections.indexOfFirst { it.id == connectionId }
                            store.config.connections[idx] = updated
                            store.saveConfig()
                            val toolsArr = JSONArray()
                            routes.forEach { toolsArr.put(it.toPublicJson()) }
                            audit.append(
                                JSONObject()
                                    .put("action", "mcp.refresh")
                                    .put("connectionId", connectionId)
                                    .put("tools", toolsArr),
                            )
                            ok(
                                200,
                                JSONObject()
                                    .put("ok", true)
                                    .put("connection", updated.toPublicJson())
                                    .put("tools", toolsArr),
                            )
                        } catch (e: Throwable) {
                            err(502, e.message ?: e.toString())
                        }
                    }
                }
            }
            "capabilities.list" -> {
                val principal =
                    GatewayPolicy.sanitizePrincipal(principalParam)
                        ?: return err(400, "缺少或无效的 principal")
                val caps = JSONArray()
                policy.listCapabilitiesForPrincipal(store.config, principal).forEach { caps.put(it) }
                ok(200, JSONObject().put("principal", principal).put("capabilities", caps))
            }
            "confirm" -> handleConfirm(principalParam, body)
            "invoke" -> handleInvoke(principalParam, body)
            "invokeAsync" -> handleInvokeAsync(principalParam, body)
            "invokeStream" -> handleInvokeStream(principalParam, body)
            "cancelStream" -> handleCancelStream(body)
            "config.resetCorrupt" -> {
                if (!store.configCorrupt && !store.credentialsCorrupt) {
                    return ok(200, JSONObject().put("ok", true).put("reset", false))
                }
                if (store.configCorrupt) store.resetCorruptConfig()
                if (store.credentialsCorrupt) store.resetCorruptCredentials()
                audit.append(JSONObject().put("action", "config.resetCorrupt"))
                ok(200, JSONObject().put("ok", true).put("reset", true))
            }
            "audit.tail" -> {
                val limit = body.optInt("limit", 50)
                ok(200, JSONObject().put("entries", audit.tail(limit)))
            }
            "audit.export" ->
                ok(200, JSONObject().put("text", audit.export()))
            else -> err(404, "未知方法：$method")
        }
    }

    private fun handlePair(secret: String?): String {
        val current = store.hostSessionSecret
        if (!secret.isNullOrBlank() && secret != current) {
            return err(401, "配对密钥不匹配")
        }
        return ok(
            200,
            JSONObject()
                .put("hostSessionSecret", current)
                .put("gatewayVersion", VERSION),
        )
    }

    private fun handleConfirm(principalParam: String?, body: JSONObject): String {
        val principal =
            GatewayPolicy.sanitizePrincipal(principalParam)
                ?: return err(400, "缺少或无效的 principal")
        val connectionId = body.getString("connectionId")
        val name = body.getString("name")
        val args = body.opt("arguments")
        val argsHash = policy.hashArgs(normalizeArgs(args))
        val argsObj = args as? JSONObject
        val result =
            policy.checkInvokePolicy(
                store.config,
                principal,
                connectionId,
                name,
                argsHash,
                confirmToken = null,
                args = argsObj,
            )
        if (result.ok) {
            return ok(200, JSONObject().put("confirmRequired", false))
        }
        if (result.code != 428) {
            return err(result.code, result.error ?: "拒绝")
        }
        val (token, ttl) = policy.issueConfirmToken(principal, connectionId, name, argsHash)
        return ok(
            200,
            JSONObject()
                .put("confirmRequired", true)
                .put("confirmToken", token)
                .put("expiresInSec", ttl)
                .put("summary", "$principal 请求 $connectionId.$name"),
        )
    }

    private fun handleInvoke(principalParam: String?, body: JSONObject): String {
        policy.cleanupExpiredTokens()
        val principal =
            GatewayPolicy.sanitizePrincipal(principalParam)
                ?: return err(400, "缺少或无效的 principal")
        val rate = rateLimit.check(principal)
        if (!rate.first) return err(429, rate.second ?: "限流")

        val connectionId = body.getString("connectionId")
        val name = body.getString("name")
        val args = body.opt("arguments")
        val argsHash = policy.hashArgs(normalizeArgs(args))
        val argsObj = args as? JSONObject
        val confirmToken =
            if (body.has("confirmToken") && !body.isNull("confirmToken")) {
                body.optString("confirmToken")
            } else {
                null
            }
        val result =
            policy.checkInvokePolicy(
                store.config,
                principal,
                connectionId,
                name,
                argsHash,
                confirmToken,
                argsObj,
            )
        if (!result.ok) {
            audit.append(
                JSONObject()
                    .put("action", "invoke.denied")
                    .put("principal", principal)
                    .put("connectionId", connectionId)
                    .put("name", name)
                    .put("code", result.code)
                    .put("error", result.error),
            )
            return envelope(
                false,
                result.code,
                JSONObject()
                    .put("error", result.error)
                    .put("confirmRequired", result.confirmRequired),
            )
        }
        return try {
            val argsObj =
                when (args) {
                    is JSONObject -> args
                    JSONObject.NULL, null -> null
                    else -> JSONObject().put("value", args)
                }
            val conn = result.connection!!
            val route = result.route!!
            when (conn.provider) {
                "ondevice_llm" -> return invokeOnDeviceLlm(conn, route, argsObj)
                "ondevice_speech" -> return invokeOnDeviceSpeech(conn, route, argsObj)
                "pocket_speech_hybrid" ->
                    when (speechRouteFor(conn, route)) {
                        "ondevice" -> return invokeOnDeviceSpeech(conn, route, argsObj)
                        "ondevice_missing" ->
                            return err(503, "离线语音包未安装，请到设置 → 语音下载")
                    }
            }
            val httpResult =
                if (conn.type == "mcp") {
                    mcpClient.callTool(conn, route, store.credentials, argsObj)
                } else {
                    invoker.invoke(conn, route, store.credentials, argsObj)
                }
            audit.append(
                JSONObject()
                    .put("action", "invoke.ok")
                    .put("principal", principal)
                    .put("connectionId", connectionId)
                    .put("name", name)
                    .put("status", httpResult.status)
                    .put("truncated", httpResult.truncated),
            )
            val resultJson =
                JSONObject()
                    .put("ok", httpResult.ok)
                    .put("status", httpResult.status)
                    .put("truncated", httpResult.truncated)
                    .put("bytes", httpResult.bytes)
            when (val data = httpResult.data) {
                null -> resultJson.put("data", JSONObject.NULL)
                is JSONObject -> resultJson.put("data", data)
                is JSONArray -> resultJson.put("data", data)
                else -> resultJson.put("data", data.toString())
            }
            ok(200, JSONObject().put("ok", true).put("result", resultJson))
        } catch (e: Throwable) {
            val message = e.message ?: e.toString()
            audit.append(
                JSONObject()
                    .put("action", "invoke.error")
                    .put("principal", principal)
                    .put("connectionId", connectionId)
                    .put("name", name)
                    .put("error", message),
            )
            err(502, message)
        }
    }

    private fun handleInvokeStream(principalParam: String?, body: JSONObject): String {
        policy.cleanupExpiredTokens()
        val principal =
            GatewayPolicy.sanitizePrincipal(principalParam)
                ?: return err(400, "缺少或无效的 principal")
        val rate = rateLimit.check(principal)
        if (!rate.first) return err(429, rate.second ?: "限流")

        val connectionId = body.getString("connectionId")
        val name = body.getString("name")
        val args = body.opt("arguments")
        val argsHash = policy.hashArgs(normalizeArgs(args))
        val argsObj =
            when (args) {
                is JSONObject -> args
                JSONObject.NULL, null -> null
                else -> JSONObject().put("value", args)
            }
        val confirmToken =
            if (body.has("confirmToken") && !body.isNull("confirmToken")) {
                body.optString("confirmToken")
            } else {
                null
            }
        val result =
            policy.checkInvokePolicy(
                store.config,
                principal,
                connectionId,
                name,
                argsHash,
                confirmToken,
                argsObj,
            )
        if (!result.ok) {
            audit.append(
                JSONObject()
                    .put("action", "invoke.denied")
                    .put("principal", principal)
                    .put("connectionId", connectionId)
                    .put("name", name)
                    .put("code", result.code)
                    .put("error", result.error)
                    .put("stream", true),
            )
            return envelope(
                false,
                result.code,
                JSONObject()
                    .put("error", result.error)
                    .put("confirmRequired", result.confirmRequired),
            )
        }

        val conn = result.connection!!
        val route = result.route!!
        when (conn.provider) {
            "ondevice_llm" ->
                return invokeOnDeviceLlmStream(principal, connectionId, name, conn, route, argsObj)
            "ondevice_speech" ->
                return invokeOnDeviceSpeechStream(principal, connectionId, name, conn, route, argsObj)
            "pocket_speech_hybrid" ->
                when (speechRouteFor(conn, route)) {
                    "ondevice" ->
                        return invokeOnDeviceSpeechStream(
                            principal,
                            connectionId,
                            name,
                            conn,
                            route,
                            argsObj,
                        )
                    "ondevice_missing" ->
                        return err(503, "离线语音包未安装，请到设置 → 语音下载")
                }
        }

        if (route.name == "speech_synthesis") {
            return invokeCloudSpeechSynthesisStream(
                principal,
                connectionId,
                name,
                conn,
                route,
                argsObj,
            )
        }

        try {
            HttpInvoker.assertStreamable(conn, route)
        } catch (e: Throwable) {
            return err(400, e.message ?: "不支持流式")
        }

        if (onStreamEvent == null) {
            return err(500, "Android 网关未配置流式事件回调")
        }

        val streamId = UUID.randomUUID().toString()
        streamExecutor.execute {
            try {
                val (status, text) =
                    invoker.invokeStream(
                        conn,
                        route,
                        store.credentials,
                        argsObj,
                        onDelta = { delta ->
                            emitStream(
                                JSONObject()
                                    .put("streamId", streamId)
                                    .put("event", "delta")
                                    .put("text", delta),
                            )
                        },
                        callHolder = { call -> activeStreams[streamId] = call },
                    )
                activeStreams.remove(streamId)
                audit.append(
                    JSONObject()
                        .put("action", "invoke.stream.ok")
                        .put("principal", principal)
                        .put("connectionId", connectionId)
                        .put("name", name)
                        .put("status", status)
                        .put("bytes", text.toByteArray(Charsets.UTF_8).size),
                )
                emitStream(
                    JSONObject()
                        .put("streamId", streamId)
                        .put("event", "done")
                        .put("text", text)
                        .put("status", status),
                )
            } catch (e: Throwable) {
                activeStreams.remove(streamId)
                val message = e.message ?: e.toString()
                val cancelled = message.contains("Canceled", ignoreCase = true) ||
                    message.contains("Socket closed", ignoreCase = true)
                audit.append(
                    JSONObject()
                        .put(
                            "action",
                            if (cancelled) "invoke.stream.cancel" else "invoke.stream.error",
                        )
                        .put("principal", principal)
                        .put("connectionId", connectionId)
                        .put("name", name)
                        .put("error", message),
                )
                emitStream(
                    JSONObject()
                        .put("streamId", streamId)
                        .put("event", "error")
                        .put("error", if (cancelled) "已取消" else message),
                )
            }
        }
        return ok(200, JSONObject().put("streamId", streamId))
    }

    /**
     * Run any oneshot invoke off the WebView JS thread. The envelope is chunked
     * back through [onStreamEvent] so large TTS payloads do not freeze the host.
     */
    private fun handleInvokeAsync(principalParam: String?, body: JSONObject): String {
        if (onStreamEvent == null) {
            return err(500, "Android 网关未配置流式事件回调")
        }
        val streamId = UUID.randomUUID().toString()
        streamExecutor.execute {
            try {
                emitInvokeEnvelope(streamId, handleInvoke(principalParam, body))
            } catch (e: Throwable) {
                Log.e(TAG, "invokeAsync failed", e)
                emitStream(
                    JSONObject()
                        .put("streamId", streamId)
                        .put("event", "error")
                        .put("error", e.message ?: "调用失败"),
                )
            }
        }
        return ok(200, JSONObject().put("streamId", streamId).put("started", true))
    }

    private fun emitInvokeEnvelope(streamId: String, envelopeJson: String) {
        var i = 0
        var index = 0
        while (i < envelopeJson.length) {
            val end = (i + AUDIO_EVENT_CHUNK).coerceAtMost(envelopeJson.length)
            emitStream(
                JSONObject()
                    .put("streamId", streamId)
                    .put("event", "delta")
                    .put("resultChunk", envelopeJson.substring(i, end))
                    .put("index", index),
            )
            i = end
            index += 1
        }
        emitStream(JSONObject().put("streamId", streamId).put("event", "done"))
    }

    /**
     * Cloud / hybrid-cloud TTS: oneshot HTTP on a worker so [gatewayRpc] returns
     * immediately. Do not use SSE invokeStream (that path sets stream=true).
     */
    private fun invokeCloudSpeechSynthesisStream(
        principal: String,
        connectionId: String,
        name: String,
        conn: app.sepzok.runtime.gateway.GatewayConnection,
        route: app.sepzok.runtime.gateway.GatewayRoute,
        argsObj: JSONObject?,
    ): String {
        if (onStreamEvent == null) {
            return err(500, "Android 网关未配置流式事件回调")
        }
        val streamId = UUID.randomUUID().toString()
        streamExecutor.execute {
            try {
                val httpResult = invoker.invoke(conn, route, store.credentials, argsObj)
                if (!httpResult.ok) {
                    val message =
                        when (val data = httpResult.data) {
                            is JSONObject ->
                                data.optString("message").ifBlank {
                                    data.optString("error", "语音合成失败")
                                }
                            else -> "语音合成失败（HTTP ${httpResult.status}）"
                        }
                    throw IllegalStateException(message)
                }
                val data =
                    when (val raw = httpResult.data) {
                        is JSONObject -> {
                            val nested = raw.optJSONObject("data")
                            if (nested != null && nested.has("audioBase64")) nested else raw
                        }
                        else -> JSONObject()
                    }
                val audio = data.optString("audioBase64", "")
                if (audio.isBlank()) {
                    throw IllegalStateException("豆包语音合成未返回音频")
                }
                audit.append(
                    JSONObject()
                        .put("action", "invoke.stream.ok")
                        .put("principal", principal)
                        .put("connectionId", connectionId)
                        .put("name", name)
                        .put("provider", "pocket_speech")
                        .put("status", httpResult.status),
                )
                emitSpeechAudio(
                    streamId,
                    audio,
                    data.optString("mimeType", "audio/mpeg"),
                    httpResult.status,
                    data.optString("speaker", ""),
                )
            } catch (e: Throwable) {
                Log.e(TAG, "invokeCloudSpeechSynthesisStream failed", e)
                emitStream(
                    JSONObject()
                        .put("streamId", streamId)
                        .put("event", "error")
                        .put("error", e.message ?: "语音合成失败"),
                )
            }
        }
        return ok(200, JSONObject().put("streamId", streamId))
    }

    private fun emitSpeechAudio(
        streamId: String,
        audioBase64: String,
        mimeType: String,
        status: Int,
        speaker: String = "",
    ) {
        var i = 0
        var index = 0
        while (i < audioBase64.length) {
            val end = (i + AUDIO_EVENT_CHUNK).coerceAtMost(audioBase64.length)
            emitStream(
                JSONObject()
                    .put("streamId", streamId)
                    .put("event", "delta")
                    .put("audioChunk", audioBase64.substring(i, end))
                    .put("index", index),
            )
            i = end
            index += 1
        }
        val done =
            JSONObject()
                .put("streamId", streamId)
                .put("event", "done")
                .put("mimeType", mimeType.ifBlank { "audio/wav" })
                .put("status", status)
        if (speaker.isNotBlank()) done.put("speaker", speaker)
        emitStream(done)
    }

    private fun handleCancelStream(body: JSONObject): String {
        val streamId = body.optString("streamId", "")
        if (streamId.isBlank()) return err(400, "需要 streamId")
        val call = activeStreams.remove(streamId)
        call?.cancel()
        return ok(200, JSONObject().put("ok", true).put("cancelled", call != null))
    }

    private fun emitStream(event: JSONObject) {
        try {
            onStreamEvent?.invoke(event)
        } catch (e: Throwable) {
            Log.e(TAG, "onStreamEvent failed", e)
        }
    }

    private fun healthBody(): JSONObject =
        JSONObject()
            .put("ok", true)
            .put("version", VERSION)
            .put("connections", store.config.connections.size)
            .put("transport", "android-bridge")
            .put("configCorrupt", store.configCorrupt)
            .put("credentialsCorrupt", store.credentialsCorrupt)

    private fun probeConnection(@Suppress("UNUSED_PARAMETER") body: JSONObject): String =
        err(501, "连接探测暂未支持")

    private fun authorize(secret: String?): Boolean =
        !secret.isNullOrBlank() && secret == store.hostSessionSecret

    private fun normalizeArgs(args: Any?): String =
        when (args) {
            null, JSONObject.NULL -> "{}"
            is JSONObject -> args.toString()
            is JSONArray -> args.toString()
            is String -> args
            else -> args.toString()
        }

    private fun ok(status: Int, body: JSONObject): String = envelope(true, status, body)

    private fun speechRouteFor(
        conn: app.sepzok.runtime.gateway.GatewayConnection,
        route: app.sepzok.runtime.gateway.GatewayRoute,
    ): String =
        when (route.name) {
            "speech_recognize" -> conn.speechAsrRoute
            "speech_synthesis" -> conn.speechTtsRoute
            else -> "cloud"
        }

    /** Match HttpInvoker json_body: `{ body: { text } }` → `{ text }` for native speech RPC. */
    private fun jsonBodyPayload(argsObj: JSONObject?): JSONObject? {
        if (argsObj == null) return null
        val body = argsObj.optJSONObject("body")
        if (body != null && body.length() > 0) return body
        val lifted = JSONObject()
        val keys = argsObj.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            if (k == "body" || k == "pathParams" || k == "headers" || k == "baseUrl") continue
            lifted.put(k, argsObj.get(k))
        }
        return if (lifted.length() > 0) lifted else argsObj
    }

    /** Light apps do not know packId; use the pack selected in Settings. */
    private fun withSelectedSpeechPackId(
        conn: app.sepzok.runtime.gateway.GatewayConnection,
        routeName: String,
        payload: JSONObject?,
    ): JSONObject {
        val next = payload ?: JSONObject()
        if (next.optString("packId", "").trim().isNotBlank()) return next
        val packId =
            when (routeName) {
                "speech_recognize" -> conn.speechAsrPackId
                "speech_synthesis" -> conn.speechTtsPackId
                else -> ""
            }.trim()
        if (packId.isNotBlank()) next.put("packId", packId)
        return next
    }

    /** Match openai_chat invoke: unwrap `{ body: { messages, model } }` for native LLM RPC. */
    private fun openaiChatNativePayload(
        argsObj: JSONObject?,
        defaultModel: String = "",
    ): JSONObject {
        if (argsObj == null) {
            return LlmChatPayload.applyDefaultModel(
                JSONObject().put("maxTokens", 256),
                defaultModel,
            )
        }
        val body = argsObj.optJSONObject("body")
        val src =
            if (body != null && body.length() > 0) {
                body
            } else {
                argsObj
            }
        val lifted = JSONObject()
        val keys = src.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            if (k == "body" || k == "pathParams" || k == "headers" || k == "baseUrl") continue
            lifted.put(k, src.get(k))
        }
        if (!lifted.has("maxTokens")) {
            lifted.put("maxTokens", 256)
        }
        return LlmChatPayload.applyDefaultModel(lifted, defaultModel)
    }

    /** Resolve `tier` → installed model id. Null means continue; a string is an error envelope. */
    private fun applyChatTier(
        core: LlmRuntime,
        payload: JSONObject,
    ): String? {
        val tier = payload.optString("tier", "").trim()
        if (tier.isBlank()) return null
        val modelId = core.resolveTier(tier) ?: return err(400, "档位无效")
        val hasExplicit =
            payload.optString("modelId", "").trim().isNotBlank() ||
                payload.optString("model", "").trim().isNotBlank()
        if (hasExplicit) return null
        if (modelId.isBlank()) return err(404, "还没有这个档位的本机模型。")
        payload.put("modelId", modelId)
        return null
    }

    private fun invokeOnDeviceLlm(
        conn: app.sepzok.runtime.gateway.GatewayConnection,
        route: app.sepzok.runtime.gateway.GatewayRoute,
        argsObj: JSONObject?,
    ): String {
        val core =
            llmOnDevice
                ?: return err(501, "设备内模型不可用")
        if (route.name != "chat_completions") {
            return err(404, "未知设备内模型 route：${route.name}")
        }
        val payload = openaiChatNativePayload(argsObj, conn.defaultModel)
        applyChatTier(core, payload)?.let { return it }
        val raw = core.rpc("chat", payload.toString())
        return try {
            val env = JSONObject(raw)
            val okFlag = env.optBoolean("ok", false)
            val status = env.optInt("status", if (okFlag) 200 else 500)
            val body = env.optJSONObject("body") ?: JSONObject()
            if (!okFlag) {
                return envelope(
                    false,
                    status,
                    JSONObject().put("error", body.optString("error", "设备内模型失败")),
                )
            }
            val text = body.optString("text", "")
            val data =
                JSONObject()
                    .put(
                        "choices",
                        JSONArray().put(
                            JSONObject().put(
                                "message",
                                JSONObject().put("role", "assistant").put("content", text),
                            ),
                        ),
                    )
            val resultJson =
                JSONObject()
                    .put("ok", true)
                    .put("status", status)
                    .put("truncated", false)
                    .put("bytes", data.toString().length)
                    .put("data", data)
            ok(200, JSONObject().put("ok", true).put("result", resultJson))
        } catch (e: Throwable) {
            err(502, e.message ?: "设备内模型调用失败")
        }
    }

    private fun invokeOnDeviceLlmStream(
        principal: String,
        connectionId: String,
        name: String,
        conn: GatewayConnection,
        route: app.sepzok.runtime.gateway.GatewayRoute,
        argsObj: JSONObject?,
    ): String {
        if (onStreamEvent == null) {
            return err(500, "Android 网关未配置流式事件回调")
        }
        if (route.name != "chat_completions") {
            return err(404, "流式仅支持 chat_completions")
        }
        val core = llmOnDevice ?: return err(501, "设备内模型不可用")
        val payload = openaiChatNativePayload(argsObj, conn.defaultModel)
        applyChatTier(core, payload)?.let { return it }
        val streamId = UUID.randomUUID().toString()
        streamExecutor.execute {
            try {
                val raw = core.rpc("chatStream", payload.toString())
                val env = JSONObject(raw)
                if (!env.optBoolean("ok", false)) {
                    val body = env.optJSONObject("body") ?: JSONObject()
                    throw IllegalStateException(body.optString("error", "设备内模型失败"))
                }
                val text = env.optJSONObject("body")?.optString("text", "") ?: ""
                emitStream(
                    JSONObject()
                        .put("streamId", streamId)
                        .put("event", "delta")
                        .put("text", text),
                )
                emitStream(
                    JSONObject()
                        .put("streamId", streamId)
                        .put("event", "done")
                        .put("text", text)
                        .put("status", 200),
                )
                audit.append(
                    JSONObject()
                        .put("action", "invoke.stream.ok")
                        .put("principal", principal)
                        .put("connectionId", connectionId)
                        .put("name", name)
                        .put("provider", "ondevice_llm"),
                )
            } catch (e: Throwable) {
                emitStream(
                    JSONObject()
                        .put("streamId", streamId)
                        .put("event", "error")
                        .put("error", e.message ?: "设备内模型失败"),
                )
            }
        }
        return ok(200, JSONObject().put("streamId", streamId))
    }

    private fun invokeOnDeviceSpeech(
        conn: app.sepzok.runtime.gateway.GatewayConnection,
        route: app.sepzok.runtime.gateway.GatewayRoute,
        argsObj: JSONObject?,
    ): String {
        val core =
            speechOnDevice
                ?: return err(501, "本机语音引擎不可用")
        val method =
            when (route.name) {
                "speech_recognize" -> "recognize"
                "speech_synthesis" -> "speak"
                else -> return err(404, "未知语音 route：${route.name}")
            }
        val payload = withSelectedSpeechPackId(conn, route.name, jsonBodyPayload(argsObj))
        val raw = core.rpc(method, payload.toString())
        return try {
            val env = JSONObject(raw)
            val okFlag = env.optBoolean("ok", false)
            val status = env.optInt("status", if (okFlag) 200 else 500)
            val body = env.optJSONObject("body") ?: JSONObject()
            if (!okFlag) {
                val code = body.optString("code", "").trim()
                val errMsg = body.optString("error", "语音失败")
                val detail =
                    if (code.isNotBlank()) {
                        "[$code] $errMsg"
                    } else {
                        errMsg
                    }
                val errBody =
                    JSONObject().put("error", detail).apply {
                        if (code.isNotBlank()) put("code", code)
                    }
                return envelope(false, status, errBody)
            }
            val data =
                when (route.name) {
                    "speech_recognize" ->
                        JSONObject().put("text", body.optString("text", ""))
                    "speech_synthesis" ->
                        JSONObject()
                            .put("audioBase64", body.optString("audioBase64", ""))
                            .put("mimeType", body.optString("mimeType", "audio/wav"))
                    else -> body
                }
            val resultJson =
                JSONObject()
                    .put("ok", true)
                    .put("status", status)
                    .put("truncated", false)
                    .put("bytes", data.toString().length)
                    .put("data", data)
            ok(200, JSONObject().put("ok", true).put("result", resultJson))
        } catch (e: Throwable) {
            Log.e(TAG, "invokeOnDeviceSpeech failed name=${route.name}", e)
            err(502, e.message ?: "本机语音调用失败")
        }
    }

    private fun invokeOnDeviceSpeechStream(
        principal: String,
        connectionId: String,
        name: String,
        conn: app.sepzok.runtime.gateway.GatewayConnection,
        route: app.sepzok.runtime.gateway.GatewayRoute,
        argsObj: JSONObject?,
    ): String {
        if (onStreamEvent == null) {
            return err(500, "Android 网关未配置流式事件回调")
        }
        val streamId = UUID.randomUUID().toString()
        streamExecutor.execute {
            try {
                val core =
                    speechOnDevice
                        ?: throw IllegalStateException("本机语音引擎不可用")
                when (route.name) {
                    "speech_recognize" -> {
                        val payload = withSelectedSpeechPackId(conn, route.name, jsonBodyPayload(argsObj))
                        val raw = core.rpc("recognize", payload.toString())
                        val env = JSONObject(raw)
                        if (!env.optBoolean("ok", false)) {
                            val body = env.optJSONObject("body") ?: JSONObject()
                            throw IllegalStateException(body.optString("error", "识别失败"))
                        }
                        val text =
                            env.optJSONObject("body")?.optString("text", "") ?: ""
                        emitStream(
                            JSONObject()
                                .put("streamId", streamId)
                                .put("event", "partial")
                                .put("text", text),
                        )
                        emitStream(
                            JSONObject()
                                .put("streamId", streamId)
                                .put("event", "done")
                                .put("text", text)
                                .put("status", 200),
                        )
                    }
                    "speech_synthesis" -> {
                        val payload = withSelectedSpeechPackId(conn, route.name, jsonBodyPayload(argsObj))
                        val raw = core.rpc("speak", payload.toString())
                        val env = JSONObject(raw)
                        if (!env.optBoolean("ok", false)) {
                            val body = env.optJSONObject("body") ?: JSONObject()
                            throw IllegalStateException(body.optString("error", "合成失败"))
                        }
                        val body = env.optJSONObject("body") ?: JSONObject()
                        emitSpeechAudio(
                            streamId,
                            body.optString("audioBase64", ""),
                            body.optString("mimeType", "audio/wav"),
                            200,
                        )
                    }
                    else -> throw IllegalArgumentException("流式仅支持 speech_recognize / speech_synthesis")
                }
                audit.append(
                    JSONObject()
                        .put("action", "invoke.stream.ok")
                        .put("principal", principal)
                        .put("connectionId", connectionId)
                        .put("name", name)
                        .put("provider", "ondevice_speech"),
                )
            } catch (e: Throwable) {
                Log.e(TAG, "invokeOnDeviceSpeechStream failed name=${route.name}", e)
                emitStream(
                    JSONObject()
                        .put("streamId", streamId)
                        .put("event", "error")
                        .put("error", e.message ?: "本机语音失败"),
                )
            }
        }
        return ok(200, JSONObject().put("streamId", streamId))
    }

    private fun err(status: Int, message: String): String =
        envelope(false, status, JSONObject().put("error", message))

    private fun envelope(ok: Boolean, status: Int, body: JSONObject): String =
        JSONObject()
            .put("ok", ok)
            .put("status", status)
            .put("body", body)
            .toString()

    companion object {
        const val VERSION = "1.0.0-android"
        const val NATIVE_BASE_URL = "native://android-gateway"
        private const val TAG = "GatewayCore"
        private const val AUDIO_EVENT_CHUNK = 24_576
    }
}
