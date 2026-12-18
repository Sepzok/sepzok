package app.sepzok.runtime.lan

import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/**
 * Mine-circle claim: initiator asks peer to allow marking them as「我的」.
 * Distinct from [OpenAppPairBroker] LAN bonds.
 */
class OpenAppMineClaimBroker {
    data class Claim(
        val id: String,
        val fromOrigin: String,
        val fromDisplayName: String,
        val fromDeviceId: String,
        val fromAnonymousId: String,
        val nameForTarget: String,
        val createdAt: Long,
        /** When we are the initiator: target device id we proposed locally. */
        val targetDeviceId: String = "",
        val targetName: String = "",
    )

    data class OutgoingSession(
        val claimId: String,
        val peerOrigin: String,
        val targetDeviceId: String,
        val targetName: String,
    )

    data class ResolvedOutgoing(
        val claimId: String,
        val accepted: Boolean,
        val peerOrigin: String,
        val targetDeviceId: String,
        val targetName: String,
        val peerDeviceId: String,
        val peerName: String,
        val peerAnonymousId: String,
    )

    @Volatile
    var onIncomingChanged: (() -> Unit)? = null

    private val outgoing = ConcurrentHashMap<String, OutgoingSession>()
    private val incoming = ConcurrentHashMap<String, Claim>()
    private val resolved = ConcurrentHashMap<String, ResolvedOutgoing>()

    fun beginOutgoing(
        peerOrigin: String,
        targetDeviceId: String,
        targetName: String,
    ): OutgoingSession {
        prune()
        val id = "mc_" + UUID.randomUUID().toString().replace("-", "").take(16)
        val peer = trimSlash(peerOrigin)
        val session =
            OutgoingSession(
                claimId = id,
                peerOrigin = peer,
                targetDeviceId = targetDeviceId.trim(),
                targetName = targetName.trim().ifEmpty { "设备" },
            )
        outgoing[id] = session
        return session
    }

    fun hasOutgoing(claimId: String): Boolean = outgoing.containsKey(claimId.trim())

    fun listIncoming(): List<Claim> {
        prune()
        return incoming.values.sortedByDescending { it.createdAt }
    }

    fun listResolvedOutgoing(): List<ResolvedOutgoing> {
        prune()
        return resolved.values.toList()
    }

    fun takeResolvedOutgoing(claimId: String): ResolvedOutgoing? =
        resolved.remove(claimId.trim())

    fun ingestIncoming(
        claimId: String,
        fromOrigin: String,
        fromDisplayName: String,
        fromDeviceId: String,
        fromAnonymousId: String,
        nameForTarget: String,
    ): Boolean {
        prune()
        val from = trimSlash(fromOrigin)
        val id = claimId.trim()
        val deviceId = fromDeviceId.trim()
        if (id.isEmpty() || from.isEmpty() || deviceId.isEmpty()) return false
        incoming[id] =
            Claim(
                id = id,
                fromOrigin = from,
                fromDisplayName = fromDisplayName.trim().ifEmpty { shortLabel(from) },
                fromDeviceId = deviceId,
                fromAnonymousId = fromAnonymousId.trim(),
                nameForTarget = nameForTarget.trim().ifEmpty { "设备" },
                createdAt = System.currentTimeMillis(),
            )
        onIncomingChanged?.invoke()
        return true
    }

    fun takeIncoming(claimId: String): Claim? = incoming.remove(claimId.trim())

    fun rejectIncoming(claimId: String) {
        incoming.remove(claimId.trim())
        onIncomingChanged?.invoke()
    }

    fun finishOutgoingAccept(
        claimId: String,
        fromOrigin: String,
        peerDeviceId: String,
        peerName: String,
        peerAnonymousId: String,
    ): Boolean {
        prune()
        val out = outgoing.remove(claimId.trim()) ?: return false
        resolved[claimId.trim()] =
            ResolvedOutgoing(
                claimId = out.claimId,
                accepted = true,
                peerOrigin = trimSlash(fromOrigin).ifEmpty { out.peerOrigin },
                targetDeviceId = out.targetDeviceId,
                targetName = out.targetName,
                peerDeviceId = peerDeviceId.trim(),
                peerName = peerName.trim().ifEmpty { "设备" },
                peerAnonymousId = peerAnonymousId.trim(),
            )
        onIncomingChanged?.invoke()
        return true
    }

    fun finishOutgoingReject(claimId: String): Boolean {
        prune()
        val out = outgoing.remove(claimId.trim()) ?: return false
        resolved[claimId.trim()] =
            ResolvedOutgoing(
                claimId = out.claimId,
                accepted = false,
                peerOrigin = out.peerOrigin,
                targetDeviceId = out.targetDeviceId,
                targetName = out.targetName,
                peerDeviceId = "",
                peerName = "",
                peerAnonymousId = "",
            )
        onIncomingChanged?.invoke()
        return true
    }

    private fun prune() {
        val cutoff = System.currentTimeMillis() - CLAIM_TTL_MS
        for ((k, v) in incoming) {
            if (v.createdAt < cutoff) incoming.remove(k, v)
        }
    }

    private fun trimSlash(raw: String): String = raw.trim().trimEnd('/')

    private fun shortLabel(origin: String): String {
        val host = origin.removePrefix("http://").removePrefix("https://")
        return host.take(24).ifEmpty { "设备" }
    }

    companion object {
        private const val CLAIM_TTL_MS = 15 * 60 * 1000L
    }
}
