package app.sepzok.runtime.lan

import app.sepzok.runtime.lan.generated.CapabilityRow

/**
 * Callee gate. The row comes from the generated registry (or is null).
 * This file must not name a product slot.
 */
object CapabilityVerdict {
    fun normalizeOrigin(origin: String): String = origin.trim().trimEnd('/')

    fun verdict(
        row: CapabilityRow?,
        role: String,
        inMineCircle: Boolean,
        method: String,
        allowCompute: Boolean,
        allowSensors: Boolean,
        allowSession: Boolean,
        hasSession: Boolean,
        sessionSlot: String,
        sessionConsented: Boolean,
        sessionClosed: Boolean,
        sessionPeerOrigin: String,
        callerPeerOrigin: String,
        moduleInstalled: Boolean,
        appDeclared: Boolean,
    ): String {
        if (role == "none") return "unauthorized"
        if (role != "peer" || !inMineCircle) return "forbidden"
        if (row == null) return "unknown_slot"
        val shareOk =
            when (row.shareClass) {
                "compute" -> allowCompute
                "sensor" -> allowSensors
                "session" -> allowSession
                "module" -> moduleInstalled
                "app" -> appDeclared
                else -> false
            }
        if (!shareOk) return "share_disabled"
        if (method == "open") {
            return if (row.transport == "session") "allow" else "bad_session"
        }
        if (row.consent == "none" || row.sessionFreeMethods.contains(method)) return "allow"
        if (!hasSession || sessionClosed || sessionSlot != row.id) return "bad_session"
        if (normalizeOrigin(sessionPeerOrigin) != normalizeOrigin(callerPeerOrigin)) {
            return "peer_mismatch"
        }
        if (!sessionConsented) return "consent_required"
        return "allow"
    }
}
