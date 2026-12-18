package app.sepzok.runtime.lan

import org.json.JSONObject

/**
 * Open App LAN discovery beacon.
 * Wire: protocol/version/origin + anonymous_id + short_code. Never carry display_name.
 */
object OpenAppOapBeacon {
    const val OAP_DISCOVER_GROUP = "239.255.77.77"
    const val OAP_DISCOVER_PORT = 48777
    private val SHORT_CODE_RE = Regex("^[23456789A-Z]{4}$")

    data class Beacon(
        val origin: String,
        val anonymousId: String = "",
        /** Sender-displayed code when present on the wire. */
        val shortCode: String = "",
    )

    fun encode(
        origin: String,
        anonymousId: String,
    ): String {
        val o = origin.trim().trimEnd('/')
        val anon = anonymousId.trim()
        require(anon.isNotEmpty()) { "anonymous_id required" }
        val code = shortCode(anon)
        return JSONObject()
            .put("protocol", "open-app")
            .put("version", 1)
            .put("origin", o)
            .put("anonymous_id", anon)
            .put("short_code", code)
            .toString()
    }

    fun parse(text: String): Beacon? {
        return try {
            val o = JSONObject(text)
            if (o.optString("protocol") != "open-app") return null
            if (o.optInt("version", -1) != 1) return null
            val origin = o.optString("origin", "").trim().trimEnd('/')
            if (!origin.startsWith("http://") && !origin.startsWith("https://")) return null
            // Ignore legacy display_name if present — never surface it.
            val anon =
                o.optString("anonymous_id", "").trim().ifEmpty {
                    legacyAnonymousId(origin)
                }
            val wire = o.optString("short_code", "").trim()
            val code =
                if (isWireShortCode(wire)) wire else shortCode(anon)
            Beacon(origin, anon, code)
        } catch (_: Exception) {
            null
        }
    }

    fun isWireShortCode(code: String): Boolean = SHORT_CODE_RE.matches(code.trim())

    /** FNV-1a 32-bit — same as TypeScript anonymousLabel / Swift OapBeacon. */
    fun fnv1a32(text: String): Long {
        var h = 2166136261L
        for (ch in text) {
            h = h xor ch.code.toLong()
            h = (h * 16777619L) and 0xffffffffL
        }
        return h
    }

    /**
     * Missing anonymous_id seed — must match TS legacyAnonymousIdFromOrigin /
     * Swift OapBeacon.legacyAnonymousId (not Java String.hashCode).
     */
    fun legacyAnonymousId(origin: String): String {
        val o = origin.trim().trimEnd('/')
        if (o.isEmpty()) return "legacy_0"
        return "legacy_" + java.lang.Long.toHexString(fnv1a32(o))
    }

    /** Shared 4-char code both devices can say aloud (same algorithm as TS). */
    fun shortCode(anonymousId: String): String {
        val id = anonymousId.trim()
        if (id.isEmpty()) return "----"
        val alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
        var n = fnv1a32(id)
        val out = StringBuilder(4)
        for (i in 0 until 4) {
            out.append(alphabet[(n % alphabet.length).toInt()])
            n /= alphabet.length
        }
        return out.toString()
    }
}
