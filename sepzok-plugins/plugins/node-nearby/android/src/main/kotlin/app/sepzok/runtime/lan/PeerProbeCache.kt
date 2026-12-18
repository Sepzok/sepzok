package app.sepzok.runtime.lan

import java.util.concurrent.ConcurrentHashMap

/**
 * Short-lived reachability cache so home status polls do not re-block the JS
 * bridge on every tick. Fresh / user-driven connect paths bypass this.
 */
internal class PeerProbeCache(
    private val ttlMs: Long = DEFAULT_TTL_MS,
) {
    data class Entry(
        val atMs: Long,
        val reachable: Boolean,
    )

    private val map = ConcurrentHashMap<String, Entry>()

    fun normalize(origin: String): String = origin.trim().trimEnd('/')

    fun getFresh(
        origin: String,
        nowMs: Long = System.currentTimeMillis(),
    ): Boolean? {
        val key = normalize(origin)
        if (key.isEmpty()) return null
        val entry = map[key] ?: return null
        if (nowMs - entry.atMs > ttlMs) return null
        return entry.reachable
    }

    fun getStale(origin: String): Boolean? {
        val key = normalize(origin)
        if (key.isEmpty()) return null
        return map[key]?.reachable
    }

    fun put(
        origin: String,
        reachable: Boolean,
        nowMs: Long = System.currentTimeMillis(),
    ) {
        val key = normalize(origin)
        if (key.isEmpty()) return
        map[key] = Entry(nowMs, reachable)
    }

    fun clear() {
        map.clear()
    }

    companion object {
        const val DEFAULT_TTL_MS = 3_000L
    }
}
