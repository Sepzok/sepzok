package app.sepzok.runtime.lan

import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import kotlin.random.Random

/** Bluetooth-style LAN bonds: first connect shows a pair code; later reconnect uses stored token. */
class OpenAppPairBroker {
    data class Bond(
        val token: String,
        val autoConnect: Boolean,
        /** none | frequent — frequent is a UX privilege on an existing bond. */
        val affinity: String = AFFINITY_NONE,
        /** Peer wire identity — used to move bonds when LAN port churns. */
        val anonymousId: String = "",
    )

    data class Offer(
        val id: String,
        val fromOrigin: String,
        val displayName: String,
        val pairCode: String,
        val createdAt: Long,
        /** Initiator wire identity — required for short code when beacon was never heard. */
        val anonymousId: String = "",
        val shortCode: String = "",
    )

    data class OutgoingSession(
        val offerId: String,
        val peerOrigin: String,
        val pairCode: String,
    )

    @Volatile
    var onIncomingChanged: (() -> Unit)? = null

    @Volatile
    var onBonded: ((origin: String, autoConnect: Boolean) -> Unit)? = null

    private val outgoing = ConcurrentHashMap<String, Triple<String, String, Long>>()
    private val incoming = ConcurrentHashMap<String, Offer>()
    private val bonds = ConcurrentHashMap<String, Bond>()

    fun beginOutgoing(peerOrigin: String): OutgoingSession {
        prune()
        val id = "po_" + UUID.randomUUID().toString().replace("-", "").take(16)
        val code = makePairCode()
        val peer = trimSlash(peerOrigin)
        outgoing[id] = Triple(peer, code, System.currentTimeMillis())
        return OutgoingSession(offerId = id, peerOrigin = peer, pairCode = code)
    }

    fun listIncoming(): List<Offer> {
        prune()
        return incoming.values.sortedByDescending { it.createdAt }
    }

    fun ingestIncoming(
        offerId: String,
        fromOrigin: String,
        displayName: String,
        pairCode: String,
        anonymousId: String = "",
        shortCode: String = "",
    ): Boolean {
        prune()
        val from = trimSlash(fromOrigin)
        val code = pairCode.trim()
        if (offerId.isBlank() || from.isEmpty() || code.length != 6) return false
        val name = displayName.trim().ifEmpty { shortLabel(from) }
        val anon = anonymousId.trim()
        val wire =
            shortCode.trim().let {
                if (OpenAppOapBeacon.isWireShortCode(it)) it else ""
            }
        incoming[offerId] =
            Offer(
                id = offerId,
                fromOrigin = from,
                displayName = name,
                pairCode = code,
                createdAt = System.currentTimeMillis(),
                anonymousId = anon,
                shortCode = wire,
            )
        onIncomingChanged?.invoke()
        return true
    }

    fun takeIncoming(offerId: String): Offer? = incoming.remove(offerId)

    fun rejectIncoming(offerId: String) {
        incoming.remove(offerId)
        onIncomingChanged?.invoke()
    }

    fun finishOutgoingAccept(
        offerId: String,
        fromOrigin: String,
        peerToken: String,
        autoConnect: Boolean = true,
        affinity: String = AFFINITY_NONE,
        anonymousId: String = "",
    ): Boolean {
        prune()
        val token = peerToken.trim()
        if (token.isEmpty()) return false
        val out = outgoing.remove(offerId) ?: return false
        val from = trimSlash(fromOrigin)
        val aff = normalizeAffinity(affinity)
        val auto = autoConnect || aff == AFFINITY_FREQUENT
        val anon = anonymousId.trim()
        val bond = Bond(token = token, autoConnect = auto, affinity = aff, anonymousId = anon)
        bonds[from] = bond
        val dialed = out.first
        if (dialed != from) bonds[dialed] = bond
        onBonded?.invoke(from, auto)
        if (dialed != from) onBonded?.invoke(dialed, auto)
        return true
    }

    fun hasOutgoing(offerId: String): Boolean {
        prune()
        return outgoing.containsKey(offerId.trim())
    }

    fun cancelOutgoing(offerId: String) {
        outgoing.remove(offerId.trim())
    }

    fun tokenFor(peerOrigin: String): String? = bondFor(peerOrigin)?.token

    fun bondFor(peerOrigin: String): Bond? {
        val b = bonds[trimSlash(peerOrigin)] ?: return null
        return if (b.token.isBlank()) null else b
    }

    /** Silent align flag only — does not clear or imply [affinity]. */
    fun autoConnect(peerOrigin: String): Boolean =
        bondFor(peerOrigin)?.autoConnect == true

    fun affinity(peerOrigin: String): String =
        normalizeAffinity(bondFor(peerOrigin)?.affinity)

    fun setBond(
        peerOrigin: String,
        token: String,
        autoConnect: Boolean,
        affinity: String = AFFINITY_NONE,
        anonymousId: String = "",
    ) {
        val key = trimSlash(peerOrigin)
        val t = token.trim()
        if (t.isEmpty()) {
            bonds.remove(key)
        } else {
            val aff = normalizeAffinity(affinity)
            // Marking frequent turns auto on once; later setAutoConnect(false) keeps affinity.
            val auto = autoConnect || aff == AFFINITY_FREQUENT
            val prevAnon = bonds[key]?.anonymousId.orEmpty()
            val anon = anonymousId.trim().ifEmpty { prevAnon }
            bonds[key] = Bond(token = t, autoConnect = auto, affinity = aff, anonymousId = anon)
            onBonded?.invoke(key, auto)
        }
    }

    /** Move or drop a bond without firing [onBonded] (peer-list prune / port churn). */
    fun moveBond(
        from: String,
        to: String?,
    ): Boolean {
        val src = trimSlash(from)
        val b = bonds.remove(src) ?: return false
        val dest = to?.let { trimSlash(it) }.orEmpty()
        if (dest.isEmpty()) return true
        val existing = bonds[dest]
        if (existing == null) {
            bonds[dest] = b
            return true
        }
        // Same peer under two origins: keep dest, enrich identity, drop duplicate src.
        if (existing.token == b.token) {
            bonds[dest] =
                existing.copy(
                    anonymousId = existing.anonymousId.ifEmpty { b.anonymousId },
                    autoConnect = existing.autoConnect || b.autoConnect,
                    affinity =
                        if (normalizeAffinity(existing.affinity) == AFFINITY_FREQUENT ||
                            normalizeAffinity(b.affinity) == AFFINITY_FREQUENT
                        ) {
                            AFFINITY_FREQUENT
                        } else {
                            existing.affinity
                        },
                )
            return true
        }
        return true
    }

    /** Fill wire identity on an existing bond without [onBonded]. */
    fun setBondAnonymousId(
        peerOrigin: String,
        anonymousId: String,
    ): Boolean {
        val key = trimSlash(peerOrigin)
        val prev = bonds[key] ?: return false
        val anon = anonymousId.trim()
        if (anon.isEmpty() || prev.anonymousId == anon) return false
        bonds[key] = prev.copy(anonymousId = anon)
        return true
    }

    fun setAutoConnect(
        peerOrigin: String,
        enabled: Boolean,
    ) {
        val key = trimSlash(peerOrigin)
        val prev = bonds[key] ?: return
        // Keep affinity so 「常用设备」returns when auto-connect is turned back on.
        bonds[key] =
            Bond(
                token = prev.token,
                autoConnect = enabled,
                affinity = prev.affinity,
                anonymousId = prev.anonymousId,
            )
    }

    fun setAffinity(
        peerOrigin: String,
        affinity: String,
    ) {
        val key = trimSlash(peerOrigin)
        val prev = bonds[key] ?: return
        val aff = normalizeAffinity(affinity)
        val auto = if (aff == AFFINITY_FREQUENT) true else prev.autoConnect
        bonds[key] =
            Bond(
                token = prev.token,
                autoConnect = auto,
                affinity = aff,
                anonymousId = prev.anonymousId,
            )
    }

    fun forget(peerOrigin: String) {
        bonds.remove(trimSlash(peerOrigin))
    }

    fun isPaired(peerOrigin: String): Boolean = tokenFor(peerOrigin) != null

    fun allBonds(): Map<String, Bond> = HashMap(bonds)

    fun loadBonds(map: Map<String, Bond>) {
        bonds.clear()
        for ((k, v) in map) {
            val key = trimSlash(k)
            val t = v.token.trim()
            if (key.isNotEmpty() && t.isNotEmpty()) {
                val aff = normalizeAffinity(v.affinity)
                bonds[key] =
                    Bond(
                        token = t,
                        autoConnect = v.autoConnect,
                        affinity = aff,
                        anonymousId = v.anonymousId.trim(),
                    )
            }
        }
    }

    fun loadPeerTokens(map: Map<String, String>) {
        loadBonds(map.mapValues { Bond(token = it.value, autoConnect = true) })
    }

    private fun prune() {
        val now = System.currentTimeMillis()
        val ttl = OFFER_TTL_MS
        outgoing.entries.removeIf { now - it.value.third > ttl }
        incoming.entries.removeIf { now - it.value.createdAt > ttl }
    }

    companion object {
        const val OFFER_TTL_MS = 120_000L
        const val AFFINITY_NONE = "none"
        const val AFFINITY_FREQUENT = "frequent"

        fun normalizeAffinity(raw: String?): String =
            if (raw?.trim() == AFFINITY_FREQUENT) AFFINITY_FREQUENT else AFFINITY_NONE

        fun makePairCode(): String = "%06d".format(Random.nextInt(0, 1_000_000))

        fun shortLabel(origin: String): String {
            val cleaned = trimSlash(origin)
            val withoutScheme = cleaned.removePrefix("http://").removePrefix("https://")
            return withoutScheme.ifEmpty { cleaned }
        }

        fun trimSlash(s: String): String = s.trim().trimEnd('/')
    }
}
