package app.sepzok.runtime.lan

import app.sepzok.runtime.lan.generated.CapabilityRow
import app.sepzok.runtime.studio.OpenAppStorageRecords
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import org.json.JSONArray
import org.json.JSONObject

/**
 * Minimal OAP replica HTTP surface (pair-offers / pairs / changes / import).
 */
class OpenAppReplicaHttp(
    private val ownerToken: String,
    private val localOrigin: () -> String,
    private val displayName: String = "运行存储",
    private val pairsBroker: OpenAppPairBroker,
    private val mineClaimBroker: OpenAppMineClaimBroker,
    private val listRecords: () -> List<OpenAppStorageRecords.Record>,
    private val importRecords: (List<OpenAppStorageRecords.Record>) -> Unit,
    private val localAnonymousId: () -> String = { "" },
    private val localShortCode: () -> String = { "" },
    private val localDeviceId: () -> String = { "" },
    private val localDeviceName: () -> String = { displayName },
    /** Accepter identity from accept body — initiator registers peer without beacon. */
    private val onAcceptPeerIdentity: ((origin: String, anonymousId: String, shortCode: String) -> Unit)? =
        null,
    /** TCP reverse-discover when UDP multicast/unicast is one-way. */
    private val onAnnouncePeer: ((origin: String, anonymousId: String, shortCode: String) -> Unit)? =
        null,
    /** Confirmed mine-device peer origins (E6). */
    private val isMinePeerOrigin: (String) -> Boolean = { false },
    /** Packages opted into mine space — never leave on other-peer wire. */
    private val isMineSpacePackage: (String) -> Boolean = { false },
    /**
     * When a mine peer imports a package_key, ensure it is listed in local mine space
     * so later /changes can return it (chicken-egg on first sync).
     */
    private val onAcceptMinePackage: ((String) -> Unit)? = null,
) {
    private data class PairSlot(
        val token: String,
        val peerOrigin: String,
    )

    private val pairs = ConcurrentHashMap<String, PairSlot>()

    data class Response(
        val status: Int,
        val body: String,
        val contentType: String = "application/vnd.open-app+json",
    )

    fun handle(
        method: String,
        pathRaw: String,
        authorization: String?,
        bodyText: String?,
    ): Response {
        val path = pathRaw.substringBefore('?')
        val m = method.uppercase()
        if (m == "OPTIONS") {
            return Response(204, "", "text/plain")
        }
        if (m == "GET" && path == "/v1") {
            return json(
                200,
                JSONObject()
                    .put("protocol", "open-app")
                    .put("version", 1)
                    .put(
                        "host",
                        JSONObject()
                            .put("id", "android_store")
                            .put("display_name", displayName)
                            .put("anonymous_id", localAnonymousId())
                            .put("short_code", localShortCode()),
                    )
                    .put(
                        "capabilities",
                        JSONObject()
                            .put("open", true)
                            .put("install", false)
                            .put("handoff", false)
                            .put("invoke", false),
                    )
                    .put(
                        "bridges",
                        JSONArray()
                            .put("storage.get")
                            .put("storage.set")
                            .put("storage.remove")
                            .put("storage.clear"),
                    ),
            )
        }

        if (path == "/v1/replica/announce" && m == "POST") {
            val body =
                try {
                    if (bodyText.isNullOrBlank()) JSONObject() else JSONObject(bodyText)
                } catch (_: Exception) {
                    return problem(400, "validation_error", "invalid json")
                }
            val from = body.optString("origin", "").trim().trimEnd('/')
            val anon = body.optString("anonymous_id", "").trim()
            val shortCode = body.optString("short_code", "").trim()
            if (from.isEmpty() || anon.isEmpty()) {
                return problem(400, "validation_error", "origin and anonymous_id required")
            }
            onAnnouncePeer?.invoke(from, anon, shortCode)
            return json(200, JSONObject().put("ok", true).put("origin", from))
        }

        if (path == "/v1/replica/pair-offers" && m == "POST") {
            val body =
                try {
                    if (bodyText.isNullOrBlank()) JSONObject() else JSONObject(bodyText)
                } catch (_: Exception) {
                    return problem(400, "validation_error", "invalid json")
                }
            val offerId = body.optString("offer_id", "").trim()
            val from = body.optString("from_origin", "").trim().trimEnd('/')
            val name = body.optString("display_name", "")
            val code = body.optString("pair_code", "").trim()
            val anon = body.optString("anonymous_id", "").trim()
            val shortCode = body.optString("short_code", "").trim()
            if (offerId.isEmpty() || from.isEmpty() || code.length != 6) {
                return problem(400, "validation_error", "offer_id, from_origin and pair_code required")
            }
            pairsBroker.ingestIncoming(offerId, from, name, code, anon, shortCode)
            return json(201, JSONObject().put("ok", true).put("offer_id", offerId))
        }

        if (path == "/v1/replica/mine-claims" && m == "POST") {
            val body =
                try {
                    if (bodyText.isNullOrBlank()) JSONObject() else JSONObject(bodyText)
                } catch (_: Exception) {
                    return problem(400, "validation_error", "invalid json")
                }
            val claimId = body.optString("claim_id", "").trim()
            val from = body.optString("from_origin", "").trim().trimEnd('/')
            val fromName = body.optString("from_display_name", "")
            val fromDeviceId = body.optString("from_device_id", "").trim()
            val fromAnon = body.optString("from_anonymous_id", "").trim()
            val nameForTarget = body.optString("name_for_target", "")
            if (claimId.isEmpty() || from.isEmpty() || fromDeviceId.isEmpty()) {
                return problem(
                    400,
                    "validation_error",
                    "claim_id, from_origin and from_device_id required",
                )
            }
            if (!mineClaimBroker.ingestIncoming(
                    claimId,
                    from,
                    fromName,
                    fromDeviceId,
                    fromAnon,
                    nameForTarget,
                )
            ) {
                return problem(400, "validation_error", "invalid mine claim")
            }
            return json(201, JSONObject().put("ok", true).put("claim_id", claimId))
        }
        val mineAcceptId = mineClaimAcceptId(path)
        if (mineAcceptId != null && m == "POST") {
            val body =
                try {
                    if (bodyText.isNullOrBlank()) JSONObject() else JSONObject(bodyText)
                } catch (_: Exception) {
                    return problem(400, "validation_error", "invalid json")
                }
            val from = body.optString("from_origin", "").trim().trimEnd('/')
            val peerDeviceId = body.optString("from_device_id", "").trim()
            val peerName = body.optString("from_display_name", "").trim()
            val peerAnon = body.optString("from_anonymous_id", "").trim()
            if (from.isEmpty() || peerDeviceId.isEmpty()) {
                return problem(400, "validation_error", "from_origin and from_device_id required")
            }
            if (!mineClaimBroker.finishOutgoingAccept(
                    mineAcceptId,
                    from,
                    peerDeviceId,
                    peerName,
                    peerAnon,
                )
            ) {
                return problem(404, "not_found", "mine claim expired or unknown")
            }
            return json(200, JSONObject().put("ok", true).put("claim_id", mineAcceptId))
        }
        val mineRejectId = mineClaimRejectId(path)
        if (mineRejectId != null && m == "POST") {
            if (!mineClaimBroker.finishOutgoingReject(mineRejectId)) {
                return problem(404, "not_found", "mine claim expired or unknown")
            }
            return json(200, JSONObject().put("ok", true).put("claim_id", mineRejectId))
        }

        val acceptId = acceptOfferId(path)
        if (acceptId != null && m == "POST") {
            val body =
                try {
                    if (bodyText.isNullOrBlank()) JSONObject() else JSONObject(bodyText)
                } catch (_: Exception) {
                    return problem(400, "validation_error", "invalid json")
                }
            val from = body.optString("from_origin", "").trim().trimEnd('/')
            val peerTok = body.optString("owner_token", "").trim()
            val anon = body.optString("anonymous_id", "").trim()
            val shortCode = body.optString("short_code", "").trim()
            if (from.isEmpty() || peerTok.isEmpty()) {
                return problem(400, "validation_error", "from_origin and owner_token required")
            }
            // Initiator defaults autoConnect=true (they started the connection).
            if (!pairsBroker.finishOutgoingAccept(
                    acceptId,
                    from,
                    peerTok,
                    autoConnect = true,
                    anonymousId = anon,
                )
            ) {
                return problem(404, "not_found", "offer expired or unknown")
            }
            onAcceptPeerIdentity?.invoke(from, anon, shortCode)
            return json(
                200,
                JSONObject()
                    .put("ok", true)
                    .put("owner_token", ownerToken)
                    .put("origin", localOrigin())
                    .put("display_name", displayName)
                    .put("anonymous_id", localAnonymousId())
                    .put("short_code", localShortCode()),
            )
        }

        if (!path.startsWith("/v1/replica")) {
            return problem(404, "not_found", "not found")
        }
        val auth = authorize(authorization)
        if (auth == null) {
            return problem(401, "unauthorized", "unauthorized")
        }
        if (path == "/v1/replica/pairs" && m == "POST") {
            if (auth.role != Role.OWNER) {
                return problem(401, "unauthorized", "owner required")
            }
            val body =
                try {
                    if (bodyText.isNullOrBlank()) JSONObject() else JSONObject(bodyText)
                } catch (_: Exception) {
                    return problem(400, "validation_error", "invalid json")
                }
            val peer = body.optString("peer_origin", "").trim().trimEnd('/')
            val token = "rp_" + UUID.randomUUID().toString().replace("-", "")
            val id = "rp_" + UUID.randomUUID().toString().replace("-", "").take(12)
            pairs[id] = PairSlot(token = token, peerOrigin = peer)
            return json(
                201,
                JSONObject()
                    .put("id", id)
                    .put("peer_origin", peer)
                    .put("token", token)
                    .put("created_at", java.time.Instant.now().toString())
                    .put("revoked_at", JSONObject.NULL),
            )
        }
        if (path == "/v1/replica/changes" && m == "GET") {
            val data = JSONArray()
            // Only linked rows leave the device — local never appears on the wire.
            // Pair tokens: mine peers see mine-space only; other peers never see mine-space (E6).
            // Owner token: full linked dump (local admin).
            val pairFilter = auth.role == Role.PAIR
            val minePeer =
                pairFilter && auth.peerOrigin?.let { isMinePeerOrigin(it) } == true
            for (rec in OpenAppStorageRecords.filterLinked(listRecords())) {
                if (pairFilter) {
                    val minePkg = isMineSpacePackage(rec.packageKey)
                    if (minePeer) {
                        if (!minePkg) continue
                    } else if (minePkg) {
                        continue
                    }
                }
                data.put(
                    JSONObject()
                        .put("collection", "storage")
                        .put(
                            "resource",
                            OpenAppStorageRecords.toJson(rec),
                        ),
                )
            }
            return json(200, JSONObject().put("data", data).put("next_cursor", JSONObject.NULL))
        }
        if (path == "/v1/replica/import" && m == "POST") {
            val body =
                try {
                    if (bodyText.isNullOrBlank()) JSONObject() else JSONObject(bodyText)
                } catch (_: Exception) {
                    return problem(400, "validation_error", "invalid json")
                }
            val pairFilter = auth.role == Role.PAIR
            val minePeer =
                pairFilter && auth.peerOrigin?.let { isMinePeerOrigin(it) } == true
            val packs = body.optJSONArray("packages")
            if (packs != null && packs.length() > 0) {
                var imported = 0
                for (i in 0 until packs.length()) {
                    val o = packs.optJSONObject(i) ?: continue
                    val pk = o.optString("package_key", "").trim()
                    if (pairFilter) {
                        if (minePeer) {
                            // Mine peer is trusted; register package into local mine space.
                            if (pk.isNotEmpty()) onAcceptMinePackage?.invoke(pk)
                        } else if (pk.isNotEmpty() && isMineSpacePackage(pk)) {
                            continue
                        }
                    }
                    if (importPackage(o.toString())) imported += 1
                }
                if (imported == 0 && body.optJSONArray("storage") == null) {
                    return problem(400, "validation_error", "no packages imported")
                }
            }
            val arr = body.optJSONArray("storage") ?: JSONArray()
            val rows = ArrayList<OpenAppStorageRecords.Record>()
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val row = OpenAppStorageRecords.fromJson(o)
                // Reject / skip local-tier smuggling.
                if (OpenAppStorageRecords.parseSync(row.sync) != OpenAppStorageRecords.SYNC_LINKED) {
                    continue
                }
                if (pairFilter) {
                    if (minePeer) {
                        onAcceptMinePackage?.invoke(row.packageKey)
                    } else if (isMineSpacePackage(row.packageKey)) {
                        continue
                    }
                }
                rows.add(row.copy(sync = OpenAppStorageRecords.SYNC_LINKED))
            }
            if (rows.isNotEmpty()) importRecords(rows)
            return json(200, JSONObject().put("ok", true))
        }
        // Paired catalog: package_key + name + optional icon / actions (no storage).
        if (path == "/v1/replica/catalog" && m == "GET") {
            val apps = listCatalog()
            val data = JSONArray()
            for (app in apps) {
                val row =
                    JSONObject()
                        .put("package_key", app.packageKey)
                        .put("name", app.name)
                        .put("exportable", true)
                app.icon?.let { row.put("icon", it) }
                if (app.actions.isNotEmpty()) {
                    row.put("actions", JSONArray(app.actions))
                }
                if (app.ports.isNotEmpty()) {
                    row.put("ports", JSONArray(app.ports))
                }
                data.put(row)
            }
            return json(200, JSONObject().put("data", data))
        }
        if (path == "/v1/replica/action" && m == "POST") {
            val body =
                try {
                    if (bodyText.isNullOrBlank()) JSONObject() else JSONObject(bodyText)
                } catch (_: Exception) {
                    return problem(400, "validation_error", "invalid json")
                }
            val pk = body.optString("package_key", "").trim()
            val action = body.optString("action", "").trim()
            if (pk.isEmpty() || action.isEmpty()) {
                return problem(400, "validation_error", "package_key and action required")
            }
            val declared =
                listCatalog().any {
                    it.packageKey == pk &&
                        (it.actions.contains(action) || it.ports.contains(action))
                }
            val code = appActionVerdict(auth, action, declared)
            if (code != "allow") {
                val status =
                    when (code) {
                        "unauthorized" -> 401
                        "unknown_slot" -> 404
                        else -> 403
                    }
                return problem(status, code, code)
            }
            val payload = body.opt("payload")
            if (!handleAction(pk, action, payload)) {
                return problem(404, "not_found", "action not declared")
            }
            return json(200, JSONObject().put("ok", true))
        }
        // Mine host capability mesh — only confirmed mine peers (never other circle).
        if (path == "/v1/replica/host-capabilities" && m == "GET") {
        if (!mineCircleAllows(auth)) {
            return problem(403, "forbidden", "mine peer required")
        }
            val slots = listHostCapabilities?.invoke() ?: JSONArray()
            return json(200, JSONObject().put("ok", true).put("slots", slots))
        }
        if (path == "/v1/replica/host-rpc" && m == "POST") {
            val peer = auth.peerOrigin
            if (peer == null || !mineCircleAllows(auth)) {
                return problem(403, "forbidden", "mine peer required")
            }
            val body =
                try {
                    if (bodyText.isNullOrBlank()) JSONObject() else JSONObject(bodyText)
                } catch (_: Exception) {
                    return problem(400, "validation_error", "invalid json")
                }
            val slot =
                MineHostCapabilityMesh.rewriteHostCapabilitySlot(
                    body.optString("slot", "").trim(),
                )
            val method = body.optString("method", "").trim()
            if (slot.isEmpty() || method.isEmpty()) {
                return problem(400, "validation_error", "slot and method required")
            }
            val rpcBody =
                when (val raw = body.opt("body")) {
                    is JSONObject -> raw
                    else -> JSONObject()
                }
            val handler = handleHostRpc
            if (handler == null) {
                return problem(501, "not_implemented", "host-rpc unavailable")
            }
            val result = handler(slot, method, rpcBody, peer)
            val status = result.optInt("status", if (result.optBoolean("ok", false)) 200 else 502)
            val outBody = result.optJSONObject("body") ?: JSONObject()
            return json(
                status,
                JSONObject()
                    .put("ok", result.optBoolean("ok", false))
                    .put("status", status)
                    .put("body", outBody),
            )
        }
        if (path == "/v1/replica/host-session" && m == "POST") {
            val peer = auth.peerOrigin
            if (peer == null || !mineCircleAllows(auth)) {
                return problem(403, "forbidden", "mine peer required")
            }
            val body =
                try {
                    if (bodyText.isNullOrBlank()) JSONObject() else JSONObject(bodyText)
                } catch (_: Exception) {
                    return problem(400, "validation_error", "invalid json")
                }
            val op = body.optString("op", "open").trim()
            val handler = handleHostSession
            if (handler == null) {
                return problem(501, "not_implemented", "host-session unavailable")
            }
            val result = handler(op, peer, body)
            val status = result.optInt("status", if (result.optBoolean("ok", false)) 200 else 400)
            return json(status, result)
        }
        val exportPk = exportPackageKey(path)
        if (exportPk != null && m == "GET") {
            var includeStorage =
                pathRaw.substringAfter('?', "").contains("include_storage=1") ||
                    pathRaw.substringAfter('?', "").contains("include_storage=true")
            // Other peers must not pull mine-space storage via package export (E6).
            if (
                includeStorage &&
                    auth.role == Role.PAIR &&
                    isMineSpacePackage(exportPk) &&
                    auth.peerOrigin?.let { isMinePeerOrigin(it) } != true
            ) {
                includeStorage = false
            }
            val pack = exportPackage(exportPk, includeStorage) ?: return problem(404, "not_found", "package not found")
            return Response(200, pack, "application/vnd.open-app.package+json")
        }
        return problem(404, "not_found", "not found")
    }

    data class CatalogApp(
        val packageKey: String,
        val name: String,
        val icon: JSONObject? = null,
        val actions: List<String> = emptyList(),
        val ports: List<String> = emptyList(),
    )

    private var listCatalog: () -> List<CatalogApp> = { emptyList() }
    private var exportPackage: (String, Boolean) -> String? = { _, _ -> null }
    private var importPackage: (String) -> Boolean = { false }
    private var handleAction: (String, String, Any?) -> Boolean = { _, _, _ -> false }
    private var listHostCapabilities: (() -> JSONArray)? = null
    private var handleHostRpc:
        ((slot: String, method: String, body: JSONObject, peerOrigin: String) -> JSONObject)? = null
    private var handleHostSession: ((op: String, peerOrigin: String, body: JSONObject) -> JSONObject)? =
        null

    fun withCatalog(
        list: () -> List<CatalogApp>,
        export: (packageKey: String, includeStorage: Boolean) -> String?,
    ): OpenAppReplicaHttp {
        listCatalog = list
        exportPackage = export
        return this
    }

    fun withImportPackage(import: (packJson: String) -> Boolean): OpenAppReplicaHttp {
        importPackage = import
        return this
    }

    fun withActionHandler(
        handler: (packageKey: String, action: String, payload: Any?) -> Boolean,
    ): OpenAppReplicaHttp {
        handleAction = handler
        return this
    }

    fun withHostCapabilityHandlers(
        list: () -> JSONArray,
        rpc: (slot: String, method: String, body: JSONObject, peerOrigin: String) -> JSONObject,
        session: (op: String, peerOrigin: String, body: JSONObject) -> JSONObject,
    ): OpenAppReplicaHttp {
        listHostCapabilities = list
        handleHostRpc = rpc
        handleHostSession = session
        return this
    }

    private fun exportPackageKey(path: String): String? {
        val prefix = "/v1/replica/packages/"
        val suffix = "/export"
        if (!path.startsWith(prefix) || !path.endsWith(suffix)) return null
        val mid = path.removePrefix(prefix).removeSuffix(suffix)
        return mid.ifEmpty { null }?.let {
            try {
                java.net.URLDecoder.decode(it, "UTF-8")
            } catch (_: Exception) {
                it
            }
        }
    }

    private fun acceptOfferId(path: String): String? {
        val prefix = "/v1/replica/pair-offers/"
        val suffix = "/accept"
        if (!path.startsWith(prefix) || !path.endsWith(suffix)) return null
        val mid = path.removePrefix(prefix).removeSuffix(suffix)
        return mid.ifEmpty { null }
    }

    private fun mineClaimAcceptId(path: String): String? {
        val prefix = "/v1/replica/mine-claims/"
        val suffix = "/accept"
        if (!path.startsWith(prefix) || !path.endsWith(suffix)) return null
        val mid = path.removePrefix(prefix).removeSuffix(suffix)
        return mid.ifEmpty { null }
    }

    private fun mineClaimRejectId(path: String): String? {
        val prefix = "/v1/replica/mine-claims/"
        val suffix = "/reject"
        if (!path.startsWith(prefix) || !path.endsWith(suffix)) return null
        val mid = path.removePrefix(prefix).removeSuffix(suffix)
        return mid.ifEmpty { null }
    }

    private enum class Role {
        OWNER,
        PAIR,
    }

    private data class Auth(
        val role: Role,
        /** Peer origin for PAIR slots (from create-pair body). Null for OWNER. */
        val peerOrigin: String?,
    )

    private fun appActionVerdict(auth: Auth, action: String, declared: Boolean): String {
        val role =
            when (auth.role) {
                Role.PAIR -> "peer"
                Role.OWNER -> "owner"
            }
        val origin = auth.peerOrigin?.trim()?.trimEnd('/') ?: ""
        val inCircle = role == "peer" && origin.isNotEmpty() && isMinePeerOrigin(origin)
        val row =
            if (declared) {
                CapabilityRow(
                    id = action,
                    shareClass = "app",
                    consent = "none",
                    sessionFreeMethods = emptyList(),
                    delivery = "runtime",
                    transport = "rpc",
                    route = "explicit",
                    blobFields = emptyList(),
                )
            } else {
                null
            }
        return CapabilityVerdict.verdict(
            row = row,
            role = role,
            inMineCircle = inCircle,
            method = action,
            allowCompute = true,
            allowSensors = true,
            allowSession = true,
            hasSession = false,
            sessionSlot = "",
            sessionConsented = false,
            sessionClosed = false,
            sessionPeerOrigin = "",
            callerPeerOrigin = origin,
            moduleInstalled = false,
            appDeclared = declared,
        )
    }

    private fun mineCircleAllows(auth: Auth): Boolean {
        val role = when (auth.role) {
            Role.PAIR -> "peer"
            Role.OWNER -> "owner"
        }
        val origin = auth.peerOrigin
        val inCircle = role == "peer" && origin != null && isMinePeerOrigin(origin)
        return MineHostCapabilityMesh.hostMeshCircleVerdict(role, inCircle) == "allow"
    }

    private fun authorize(authorization: String?): Auth? {
        if (authorization.isNullOrBlank() || !authorization.startsWith("Bearer ")) return null
        val t = authorization.removePrefix("Bearer ").trim()
        if (t == ownerToken) return Auth(Role.OWNER, null)
        for (slot in pairs.values) {
            if (slot.token == t) {
                val peer = slot.peerOrigin.trim().trimEnd('/')
                return Auth(Role.PAIR, peer.ifEmpty { null })
            }
        }
        return null
    }

    private fun json(status: Int, obj: JSONObject): Response =
        Response(status, obj.toString())

    private fun problem(status: Int, code: String, title: String): Response =
        Response(
            status,
            JSONObject()
                .put("code", code)
                .put("title", title)
                .put("status", status)
                .toString(),
            "application/problem+json",
        )
}
