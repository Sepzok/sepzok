package app.sepzok.runtime.lan

import org.json.JSONArray
import org.json.JSONObject

/** BLE rendezvous wire — no display_name, no package body. */
object OapBleWire {
    const val SERVICE_UUID = "A8F0C2B1-5E4D-4A3B-9C8D-7E6F5A4B3C2D"
    const val IDENTITY_CHAR_UUID = "A8F0C2B1-5E4D-4A3B-9C8D-7E6F5A4B3C2E"
    const val PAIR_CHAR_UUID = "A8F0C2B1-5E4D-4A3B-9C8D-7E6F5A4B3C2F"

    data class Identity(
        val anonymousId: String,
        val shortCode: String,
        val lanOrigins: List<String>,
    )

    data class PairOffer(
        val offerId: String,
        val pairCode: String,
        val fromOrigin: String,
        val anonymousId: String,
        val shortCode: String,
    )

    data class PairAccept(
        val offerId: String,
        val peerToken: String,
        val fromOrigin: String,
        val anonymousId: String,
        val shortCode: String,
        val autoConnect: Boolean,
    )

    fun encodeIdentity(id: Identity): ByteArray {
        val o =
            JSONObject()
                .put("v", 1)
                .put("kind", "identity")
                .put("anonymous_id", id.anonymousId)
                .put("short_code", id.shortCode)
                .put("lan_origins", JSONArray(id.lanOrigins))
        assertNoForbiddenKeys(o)
        return o.toString().toByteArray(Charsets.UTF_8)
    }

    fun decodeIdentity(raw: ByteArray): Identity {
        val o = JSONObject(String(raw, Charsets.UTF_8))
        assertNoForbiddenKeys(o)
        require(o.optString("kind") == "identity") { "ble identity kind" }
        val anon = o.optString("anonymous_id", "").trim()
        val code = o.optString("short_code", "").trim()
        require(anon.isNotEmpty() && OpenAppOapBeacon.isWireShortCode(code)) {
            "ble identity fields"
        }
        return Identity(anon, code, stringList(o.optJSONArray("lan_origins")))
    }

    fun encodePairOffer(offer: PairOffer): ByteArray {
        val o =
            JSONObject()
                .put("v", 1)
                .put("kind", "pair_offer")
                .put("offer_id", offer.offerId)
                .put("pair_code", offer.pairCode)
                .put("from_origin", offer.fromOrigin)
                .put("anonymous_id", offer.anonymousId)
                .put("short_code", offer.shortCode)
        assertNoForbiddenKeys(o)
        return o.toString().toByteArray(Charsets.UTF_8)
    }

    fun decodePairOffer(raw: ByteArray): PairOffer {
        val o = JSONObject(String(raw, Charsets.UTF_8))
        assertNoForbiddenKeys(o)
        require(o.optString("kind") == "pair_offer") { "ble pair_offer kind" }
        return PairOffer(
            offerId = o.optString("offer_id", "").trim(),
            pairCode = o.optString("pair_code", "").trim(),
            fromOrigin = o.optString("from_origin", "").trim().trimEnd('/'),
            anonymousId = o.optString("anonymous_id", "").trim(),
            shortCode = o.optString("short_code", "").trim(),
        )
    }

    fun encodePairAccept(accept: PairAccept): ByteArray {
        val o =
            JSONObject()
                .put("v", 1)
                .put("kind", "pair_accept")
                .put("offer_id", accept.offerId)
                .put("peer_token", accept.peerToken)
                .put("from_origin", accept.fromOrigin)
                .put("anonymous_id", accept.anonymousId)
                .put("short_code", accept.shortCode)
                .put("auto_connect", accept.autoConnect)
        assertNoForbiddenKeys(o)
        return o.toString().toByteArray(Charsets.UTF_8)
    }

    fun decodePairAccept(raw: ByteArray): PairAccept {
        val o = JSONObject(String(raw, Charsets.UTF_8))
        assertNoForbiddenKeys(o)
        require(o.optString("kind") == "pair_accept") { "ble pair_accept kind" }
        return PairAccept(
            offerId = o.optString("offer_id", "").trim(),
            peerToken = o.optString("peer_token", "").trim(),
            fromOrigin = o.optString("from_origin", "").trim().trimEnd('/'),
            anonymousId = o.optString("anonymous_id", "").trim(),
            shortCode = o.optString("short_code", "").trim(),
            autoConnect = o.optBoolean("auto_connect", true),
        )
    }

    fun encodeOriginPush(anonymousId: String, shortCode: String, lanOrigins: List<String>): ByteArray {
        val o =
            JSONObject()
                .put("v", 1)
                .put("kind", "origin_push")
                .put("anonymous_id", anonymousId)
                .put("short_code", shortCode)
                .put("lan_origins", JSONArray(lanOrigins))
        assertNoForbiddenKeys(o)
        return o.toString().toByteArray(Charsets.UTF_8)
    }

    fun decodeOriginPush(raw: ByteArray): Identity {
        val o = JSONObject(String(raw, Charsets.UTF_8))
        assertNoForbiddenKeys(o)
        require(o.optString("kind") == "origin_push") { "ble origin_push kind" }
        return Identity(
            o.optString("anonymous_id", "").trim(),
            o.optString("short_code", "").trim(),
            stringList(o.optJSONArray("lan_origins")),
        )
    }

    data class ShareLan(
        val ssid: String,
        val password: String,
        val active: Boolean,
    )

    fun encodeShareLan(share: ShareLan): ByteArray {
        val o =
            JSONObject()
                .put("v", 1)
                .put("kind", "share_lan")
                .put("ssid", share.ssid)
                .put("password", share.password)
                .put("active", share.active)
        assertNoForbiddenKeys(o)
        return o.toString().toByteArray(Charsets.UTF_8)
    }

    fun decodeShareLan(raw: ByteArray): ShareLan {
        val o = JSONObject(String(raw, Charsets.UTF_8))
        assertNoForbiddenKeys(o)
        require(o.optString("kind") == "share_lan") { "ble share_lan kind" }
        val ssid = o.optString("ssid", "").trim()
        require(ssid.isNotEmpty()) { "ble share_lan fields" }
        return ShareLan(
            ssid = ssid,
            password = o.optString("password", "").trim(),
            active = o.optBoolean("active", true),
        )
    }

    fun assertNoForbiddenKeys(o: JSONObject) {
        val banned = listOf("display_name", "files", "package", "package_key", "annex", "storage")
        for (k in banned) {
            if (o.has(k)) error("ble forbids key $k")
        }
    }

    private fun stringList(arr: JSONArray?): List<String> {
        if (arr == null) return emptyList()
        val out = ArrayList<String>()
        for (i in 0 until arr.length()) {
            val s = arr.optString(i, "").trim().trimEnd('/')
            if (s.isNotEmpty()) out.add(s)
        }
        return out
    }
}
