package app.sepzok.runtime.lan

import android.content.Context
import android.content.SharedPreferences
import app.sepzok.runtime.lan.generated.CapabilityRegistry
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import org.json.JSONArray
import org.json.JSONObject

/**
 * Mine-circle host capability mesh (compute + sensor sessions).
 * Share prefs live in SharedPreferences so replica HTTP can gate without WebView.
 */
object MineHostCapabilityMesh {
    private const val PREFS = "sepzok_mine_host_share"
    private const val KEY_ALLOW_COMPUTE = "allow_compute"
    private const val KEY_ALLOW_SENSORS = "allow_sensors"
    private const val KEY_ALLOW_SESSION = "allow_session"

    /** Max camera short side (px) and mic PCM chunk rate for host-session. */
    const val CAMERA_MAX_SHORT_SIDE = app.sepzok.plugin.HostMediaLimits.CAMERA_MAX_SHORT_SIDE
    const val MIC_MAX_SAMPLE_RATE = 16_000
    const val SESSION_TTL_MS = 120_000L

    data class Session(
        val id: String,
        val slot: String,
        val peerOrigin: String,
        val createdAt: Long = System.currentTimeMillis(),
        @Volatile var consented: Boolean = false,
        @Volatile var closed: Boolean = false,
        /** Bound when a session-class slot opens (owner-side pick). */
        @Volatile var spaceId: String? = null,
        @Volatile var spaceName: String? = null,
        @Volatile var allowWrite: Boolean = false,
        @Volatile var callerId: String? = null,
        @Volatile var callerName: String? = null,
    )

    fun bindSessionData(
        id: String,
        spaceId: String,
        spaceName: String,
        allowWrite: Boolean,
        callerId: String,
        callerName: String,
    ) {
        val s = sessions[id] ?: return
        s.spaceId = spaceId
        s.spaceName = spaceName
        s.allowWrite = allowWrite
        s.callerId = callerId
        s.callerName = callerName
    }

    fun hostMeshCircleVerdict(role: String, inMineCircle: Boolean): String {
        if (role == "none") return "unauthorized"
        if (role != "peer" || !inMineCircle) return "forbidden"
        return "allow"
    }

    private val sessions = ConcurrentHashMap<String, Session>()

    private fun prefs(context: Context): SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    data class SharePrefs(
        val allowCompute: Boolean,
        val allowSensors: Boolean,
        val allowSession: Boolean,
    )

    fun loadShare(context: Context): SharePrefs {
        val p = prefs(context)
        return SharePrefs(
            p.getBoolean(KEY_ALLOW_COMPUTE, true),
            p.getBoolean(KEY_ALLOW_SENSORS, false),
            p.getBoolean(KEY_ALLOW_SESSION, false),
        )
    }

    fun saveShare(
        context: Context,
        allowCompute: Boolean?,
        allowSensors: Boolean?,
        allowSession: Boolean? = null,
    ): JSONObject {
        val cur = loadShare(context)
        val nextCompute = allowCompute ?: cur.allowCompute
        val nextSensors = allowSensors ?: cur.allowSensors
        val nextSession = allowSession ?: cur.allowSession
        prefs(context)
            .edit()
            .putBoolean(KEY_ALLOW_COMPUTE, nextCompute)
            .putBoolean(KEY_ALLOW_SENSORS, nextSensors)
            .putBoolean(KEY_ALLOW_SESSION, nextSession)
            .apply()
        return JSONObject()
            .put("allowCompute", nextCompute)
            .put("allowSensors", nextSensors)
            .put("allowSession", nextSession)
    }

    /**
     * @param slotReady (slot) -> ready without share gate
     */
    fun listAdverts(
        context: Context,
        slotReady: (String) -> Boolean,
    ): JSONArray {
        val share = loadShare(context)
        val out = JSONArray()
        for (row in CapabilityRegistry.rows) {
            val shareOn = shareOn(row.shareClass, share)
            out.put(
                JSONObject()
                    .put("slot", row.id)
                    .put("ready", shareOn && slotReady(row.id))
                    .put("busy", false)
                    .apply {
                        if (!shareOn) put("detail", "share_disabled")
                    },
            )
        }
        return out
    }

    private fun shareOn(shareClass: String, share: SharePrefs): Boolean =
        when (shareClass) {
            "compute" -> share.allowCompute
            "sensor" -> share.allowSensors
            "session" -> share.allowSession
            else -> false
        }

    fun slotVerdict(
        slot: String,
        method: String,
        share: SharePrefs,
        session: Session?,
        callerPeerOrigin: String,
        role: String = "peer",
        inMineCircle: Boolean = true,
        moduleInstalled: Boolean = false,
        appDeclared: Boolean = false,
    ): String =
        CapabilityVerdict.verdict(
            row = CapabilityRegistry.row(slot),
            role = role,
            inMineCircle = inMineCircle,
            method = method,
            allowCompute = share.allowCompute,
            allowSensors = share.allowSensors,
            allowSession = share.allowSession,
            hasSession = session != null,
            sessionSlot = session?.slot ?: "",
            sessionConsented = session?.consented == true,
            sessionClosed = session?.closed == true,
            sessionPeerOrigin = session?.peerOrigin ?: "",
            callerPeerOrigin = callerPeerOrigin,
            moduleInstalled = moduleInstalled,
            appDeclared = appDeclared,
        )

    /** One-way read of a leftover slot name. The alias string lives outside this file. */
    fun rewriteHostCapabilitySlot(slot: String): String = SlotAlias.rewriteHostCapabilitySlot(slot)

    fun isProductSessionSlot(slot: String): Boolean =
        CapabilityRegistry.row(slot)?.shareClass == "session"

    fun mayOpenSessionDataSession(
        slot: String,
        allowSession: Boolean,
        slotReady: Boolean,
    ): Boolean {
        if (!allowSession) return false
        if (!isProductSessionSlot(slot)) return false
        return slotReady
    }

    fun isProductSensorSlot(slot: String): Boolean =
        CapabilityRegistry.row(slot)?.shareClass == "sensor"

    fun mayOpenSensorSession(
        slot: String,
        allowSensors: Boolean,
        slotReady: Boolean,
    ): Boolean {
        if (!allowSensors) return false
        if (!isProductSensorSlot(slot)) return false
        return slotReady
    }

    fun normalizeOrigin(origin: String): String =
        origin.trim().trimEnd('/')

    fun openSession(
        slot: String,
        peerOrigin: String,
    ): Session {
        prune()
        val s =
            Session(
                id = "hs_" + UUID.randomUUID().toString().replace("-", "").take(16),
                slot = slot,
                peerOrigin = peerOrigin.trim().trimEnd('/'),
            )
        sessions[s.id] = s
        return s
    }

    fun markConsented(id: String) {
        sessions[id]?.consented = true
    }

    fun getSession(id: String): Session? {
        prune()
        return sessions[id]
    }

    fun closeSession(id: String) {
        sessions[id]?.closed = true
        sessions.remove(id)
    }

    /** Test / prune helper — clears in-memory sessions. */
    fun clearSessionsForTest() {
        sessions.clear()
    }

    private fun prune() {
        val now = System.currentTimeMillis()
        for ((id, s) in sessions) {
            if (s.closed || now - s.createdAt > SESSION_TTL_MS) {
                sessions.remove(id)
            }
        }
    }
}
