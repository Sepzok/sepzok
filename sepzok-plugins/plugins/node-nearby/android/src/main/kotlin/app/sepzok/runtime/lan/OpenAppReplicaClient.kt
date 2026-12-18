package app.sepzok.runtime.lan

import app.sepzok.runtime.studio.OpenAppStorageRecords
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets
import org.json.JSONArray
import org.json.JSONObject

/** HTTP replica client — same routes as macos-shell alignWithPeer / hostSync. */
object OpenAppReplicaClient {
    data class AlignResult(
        val applied: Int,
        val exported: Int,
        /** package_key → key/value after merge. Filled by the host when mine-space align must refresh IndexedDB. */
        val byPackage: JSONObject = JSONObject(),
    )

    data class AcceptResult(
        val ownerToken: String,
        val origin: String,
    )

    /** TCP identity announce (no Bearer). Same fields as a UDP beacon. */
    fun postAnnounce(
        peerOrigin: String,
        origin: String,
        anonymousId: String,
        shortCode: String,
    ) {
        val base = peerOrigin.trim().trimEnd('/')
        httpJson(
            "POST",
            "$base/v1/replica/announce",
            null,
            JSONObject()
                .put("origin", origin.trim().trimEnd('/'))
                .put("anonymous_id", anonymousId.trim())
                .put("short_code", shortCode.trim())
                .toString(),
        )
    }

    fun postPairOffer(
        peerOrigin: String,
        offerId: String,
        fromOrigin: String,
        displayName: String,
        pairCode: String,
        anonymousId: String,
        shortCode: String,
    ) {
        val base = peerOrigin.trim().trimEnd('/')
        httpJson(
            "POST",
            "$base/v1/replica/pair-offers",
            null,
            JSONObject()
                .put("offer_id", offerId)
                .put("from_origin", fromOrigin.trim().trimEnd('/'))
                .put("display_name", displayName)
                .put("pair_code", pairCode)
                .put("anonymous_id", anonymousId.trim())
                .put("short_code", shortCode.trim())
                .toString(),
        )
    }

    fun postMineClaim(
        peerOrigin: String,
        claimId: String,
        fromOrigin: String,
        fromDisplayName: String,
        fromDeviceId: String,
        fromAnonymousId: String,
        nameForTarget: String,
        claimPermit: String = "",
    ): JSONObject {
        val base = peerOrigin.trim().trimEnd('/')
        val body =
            JSONObject()
                .put("claim_id", claimId)
                .put("from_origin", fromOrigin.trim().trimEnd('/'))
                .put("from_display_name", fromDisplayName)
                .put("from_device_id", fromDeviceId)
                .put("from_anonymous_id", fromAnonymousId.trim())
                .put("name_for_target", nameForTarget)
        if (claimPermit.isNotBlank()) {
            body.put("claim_permit", claimPermit.trim())
        }
        return httpJson(
            "POST",
            "$base/v1/replica/mine-claims",
            null,
            body.toString(),
        )
    }

    /**
     * Poll a space node after posting a mine-claim. The node defers its Accept when
     * it cannot dial this phone (inbound blocked); status becomes `accepted`.
     */
    fun getMineClaimDecision(
        peerOrigin: String,
        claimId: String,
    ): JSONObject {
        val base = peerOrigin.trim().trimEnd('/')
        return httpJson("GET", "$base/v1/replica/mine-claims/$claimId/decision", null, null)
    }

    fun postMineClaimAccept(
        initiatorOrigin: String,
        claimId: String,
        fromOrigin: String,
        fromDeviceId: String,
        fromDisplayName: String,
        fromAnonymousId: String,
    ) {
        val base = initiatorOrigin.trim().trimEnd('/')
        httpJson(
            "POST",
            "$base/v1/replica/mine-claims/$claimId/accept",
            null,
            JSONObject()
                .put("from_origin", fromOrigin.trim().trimEnd('/'))
                .put("from_device_id", fromDeviceId)
                .put("from_display_name", fromDisplayName)
                .put("from_anonymous_id", fromAnonymousId.trim())
                .toString(),
        )
    }

    fun postMineClaimReject(
        initiatorOrigin: String,
        claimId: String,
    ) {
        val base = initiatorOrigin.trim().trimEnd('/')
        httpJson(
            "POST",
            "$base/v1/replica/mine-claims/$claimId/reject",
            null,
            JSONObject().put("ok", true).toString(),
        )
    }

    fun postPairAccept(
        initiatorOrigin: String,
        offerId: String,
        fromOrigin: String,
        ownerToken: String,
        anonymousId: String,
        shortCode: String,
    ): AcceptResult {
        val base = initiatorOrigin.trim().trimEnd('/')
        val res =
            httpJson(
                "POST",
                "$base/v1/replica/pair-offers/$offerId/accept",
                null,
                JSONObject()
                    .put("from_origin", fromOrigin.trim().trimEnd('/'))
                    .put("owner_token", ownerToken)
                    .put("anonymous_id", anonymousId.trim())
                    .put("short_code", shortCode.trim())
                    .toString(),
            )
        val tok = res.optString("owner_token", "").trim()
        if (tok.isEmpty()) throw IllegalStateException("accept missing owner_token")
        val origin =
            res.optString("origin", "").trim().trimEnd('/').ifEmpty { base }
        return AcceptResult(ownerToken = tok, origin = origin)
    }

    /**
     * Poll peer after we posted a pair-offer. Space nodes defer Allow when they
     * cannot dial this phone (inbound blocked); status becomes `accepted`.
     */
    fun getOwnerDecision(
        peerOrigin: String,
        offerId: String,
    ): JSONObject {
        val base = peerOrigin.trim().trimEnd('/')
        return httpJson(
            "GET",
            "$base/v1/replica/pair-offers/$offerId/owner-decision",
            null,
            null,
        )
    }

    /** Deliver our owner_token after a deferred Allow on the peer. */
    fun claimPairAccept(
        peerOrigin: String,
        offerId: String,
        fromOrigin: String,
        ownerToken: String,
        anonymousId: String,
        shortCode: String,
    ): AcceptResult {
        val base = peerOrigin.trim().trimEnd('/')
        val res =
            httpJson(
                "POST",
                "$base/v1/replica/pair-offers/$offerId/claim",
                null,
                JSONObject()
                    .put("from_origin", fromOrigin.trim().trimEnd('/'))
                    .put("owner_token", ownerToken)
                    .put("anonymous_id", anonymousId.trim())
                    .put("short_code", shortCode.trim())
                    .toString(),
            )
        val tok = res.optString("owner_token", "").trim()
        if (tok.isEmpty()) throw IllegalStateException("claim missing owner_token")
        val origin =
            res.optString("origin", "").trim().trimEnd('/').ifEmpty { base }
        return AcceptResult(ownerToken = tok, origin = origin)
    }

    fun alignWithPeer(
        peerOrigin: String,
        peerOwnerToken: String,
        localOrigin: String,
        localRecords: List<OpenAppStorageRecords.Record>,
        applyRemote: (List<OpenAppStorageRecords.Record>) -> Unit,
        /**
         * When true, only mine-space packages ([isMineSpacePackage]) pull/push.
         * When false, linked sync for other peers — mine-space packages are excluded.
         */
        mineSpaceOnly: Boolean = false,
        /** True when package_key is opted into mine space (E6). Default: none. */
        isMineSpacePackage: (String) -> Boolean = { false },
    ): AlignResult {
        val isMinePkg = isMineSpacePackage
        val base = peerOrigin.trim().trimEnd('/')
        val pairBody =
            JSONObject().put("peer_origin", localOrigin.trim().trimEnd('/')).toString()
        val pairJson =
            httpJson(
                "POST",
                "$base/v1/replica/pairs",
                peerOwnerToken,
                pairBody,
            )
        val pairToken = pairJson.optString("token")
        if (!pairToken.startsWith("rp_")) {
            throw IllegalStateException("pair token missing")
        }
        val remote = ArrayList<OpenAppStorageRecords.Record>()
        var cursor: String? = null
        while (true) {
            val q = StringBuilder("$base/v1/replica/changes?limit=100")
            if (cursor != null) q.append("&cursor=").append(cursor)
            val page = httpJson("GET", q.toString(), pairToken, null)
            val data = page.optJSONArray("data") ?: JSONArray()
            for (i in 0 until data.length()) {
                val item = data.optJSONObject(i) ?: continue
                if (item.optString("collection") != "storage") continue
                val r = item.optJSONObject("resource") ?: continue
                remote.add(OpenAppStorageRecords.fromJson(r))
            }
            if (page.isNull("next_cursor")) break
            cursor = page.optString("next_cursor")
            if (cursor.isNullOrBlank()) break
        }
        val byId = LinkedHashMap<String, OpenAppStorageRecords.Record>()
        for (r in localRecords) {
            byId[OpenAppStorageRecords.recordId(r.packageKey, r.key)] = r
        }
        var applied = 0
        for (rem in remote) {
            if (OpenAppStorageRecords.parseSync(rem.sync) != OpenAppStorageRecords.SYNC_LINKED) {
                continue
            }
            val minePkg = isMinePkg(rem.packageKey)
            if (mineSpaceOnly) {
                if (!minePkg) continue
            } else if (minePkg) {
                continue
            }
            val id = OpenAppStorageRecords.recordId(rem.packageKey, rem.key)
            val (merged, _) = OpenAppStorageRecords.merge(byId[id], rem)
            if (byId[id] != merged) applied += 1
            byId[id] = merged
        }
        applyRemote(byId.values.toList())
        // Only push linked rows — local never leaves the device.
        // Mine peers: mine-space only. Other peers: linked excluding mine space (E6).
        val linked = OpenAppStorageRecords.filterLinked(byId.values.toList())
        val toPush =
            if (mineSpaceOnly) {
                linked.filter { isMinePkg(it.packageKey) }
            } else {
                linked.filter { !isMinePkg(it.packageKey) }
            }
        val pushArr = JSONArray()
        for (r in toPush) {
            pushArr.put(OpenAppStorageRecords.toJson(r))
        }
        httpJson(
            "POST",
            "$base/v1/replica/import",
            pairToken,
            JSONObject().put("storage", pushArr).toString(),
        )
        return AlignResult(applied = applied, exported = toPush.size)
    }

    fun fetchCatalog(peerOrigin: String, peerOwnerToken: String): JSONArray {
        val base = peerOrigin.trim().trimEnd('/')
        val page = httpJson("GET", "$base/v1/replica/catalog", peerOwnerToken, null)
        return page.optJSONArray("data") ?: JSONArray()
    }

    fun fetchPackage(
        peerOrigin: String,
        peerOwnerToken: String,
        packageKey: String,
        includeStorage: Boolean,
    ): String {
        val base = peerOrigin.trim().trimEnd('/')
        val enc =
            java.net.URLEncoder.encode(packageKey.trim(), StandardCharsets.UTF_8.name())
                .replace("+", "%20")
        val q = if (includeStorage) "?include_storage=1" else ""
        return httpRaw(
            "GET",
            "$base/v1/replica/packages/$enc/export$q",
            peerOwnerToken,
        )
    }

    fun pushPackage(
        peerOrigin: String,
        peerOwnerToken: String,
        packJson: String,
    ) {
        val base = peerOrigin.trim().trimEnd('/')
        val pack = JSONObject(packJson)
        httpJson(
            "POST",
            "$base/v1/replica/import",
            peerOwnerToken,
            JSONObject().put("packages", JSONArray().put(pack)).toString(),
        )
    }

    fun invokeAction(
        peerOrigin: String,
        peerOwnerToken: String,
        localOrigin: String,
        packageKey: String,
        action: String,
        payload: Any?,
    ) {
        val base = peerOrigin.trim().trimEnd('/')
        val pairToken = mintPairToken(peerOrigin, peerOwnerToken, localOrigin)
        val body =
            JSONObject()
                .put("package_key", packageKey.trim())
                .put("action", action.trim())
        if (payload != null) body.put("payload", payload)
        httpJson("POST", "$base/v1/replica/action", pairToken, body.toString())
    }

    /**
     * Owner Bearer is not enough for mine mesh: peer HTTP treats owner as no peerOrigin.
     * Mint an `rp_*` pair slot whose peer_origin is this device, then call host-*.
     */
    fun mintPairToken(
        peerOrigin: String,
        peerOwnerToken: String,
        localOrigin: String,
    ): String {
        val base = peerOrigin.trim().trimEnd('/')
        val pairBody =
            JSONObject().put("peer_origin", localOrigin.trim().trimEnd('/')).toString()
        val pairJson = httpJson("POST", "$base/v1/replica/pairs", peerOwnerToken, pairBody)
        val pairToken = pairJson.optString("token")
        if (!pairToken.startsWith("rp_")) {
            throw IllegalStateException("pair token missing")
        }
        return pairToken
    }

    fun fetchHostCapabilities(
        peerOrigin: String,
        peerOwnerToken: String,
        localOrigin: String,
    ): JSONArray {
        val base = peerOrigin.trim().trimEnd('/')
        val pairToken = mintPairToken(peerOrigin, peerOwnerToken, localOrigin)
        val page = httpJson("GET", "$base/v1/replica/host-capabilities", pairToken, null)
        return page.optJSONArray("slots") ?: JSONArray()
    }

    fun hostRpc(
        peerOrigin: String,
        peerOwnerToken: String,
        localOrigin: String,
        slot: String,
        method: String,
        body: JSONObject,
    ): JSONObject {
        val base = peerOrigin.trim().trimEnd('/')
        val pairToken = mintPairToken(peerOrigin, peerOwnerToken, localOrigin)
        val req =
            JSONObject()
                .put("slot", slot.trim())
                .put("method", method.trim())
                .put("body", body)
        return httpJson("POST", "$base/v1/replica/host-rpc", pairToken, req.toString())
    }

    fun hostSession(
        peerOrigin: String,
        peerOwnerToken: String,
        localOrigin: String,
        body: JSONObject,
    ): JSONObject {
        val base = peerOrigin.trim().trimEnd('/')
        val pairToken = mintPairToken(peerOrigin, peerOwnerToken, localOrigin)
        return httpJson("POST", "$base/v1/replica/host-session", pairToken, body.toString())
    }

    private fun httpRaw(
        method: String,
        url: String,
        bearer: String?,
    ): String {
        val conn = LanHttp.open(url)
        try {
            conn.requestMethod = method
            conn.connectTimeout = 8000
            conn.readTimeout = 30000
            if (!bearer.isNullOrBlank()) {
                conn.setRequestProperty("Authorization", "Bearer $bearer")
            }
            conn.setRequestProperty("Accept", "application/vnd.open-app.package+json, application/vnd.open-app+json")
            val code = conn.responseCode
            val stream =
                if (code in 200..299) conn.inputStream else conn.errorStream
            val text =
                stream?.bufferedReader(StandardCharsets.UTF_8)?.use { it.readText() } ?: ""
            if (code !in 200..299) {
                throw IllegalStateException("$method $url → $code $text")
            }
            return text
        } finally {
            conn.disconnect()
        }
    }

    private fun httpJson(
        method: String,
        url: String,
        bearer: String?,
        body: String?,
    ): JSONObject {
        val conn = LanHttp.open(url)
        try {
            conn.requestMethod = method
            conn.connectTimeout = 8000
            conn.readTimeout = 15000
            if (!bearer.isNullOrBlank()) {
                conn.setRequestProperty("Authorization", "Bearer $bearer")
            }
            conn.setRequestProperty("Accept", "application/vnd.open-app+json")
            if (body != null) {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json")
                conn.outputStream.use { it.write(body.toByteArray(StandardCharsets.UTF_8)) }
            }
            val code = conn.responseCode
            val stream =
                if (code in 200..299) conn.inputStream else conn.errorStream
            val text =
                stream?.bufferedReader(StandardCharsets.UTF_8)?.use { it.readText() } ?: ""
            if (code !in 200..299) {
                throw IllegalStateException("$method $url → $code $text")
            }
            return if (text.isBlank()) JSONObject() else JSONObject(text)
        } finally {
            conn.disconnect()
        }
    }
}
