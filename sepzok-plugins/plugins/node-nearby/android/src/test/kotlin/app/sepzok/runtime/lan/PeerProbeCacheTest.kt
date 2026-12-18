package app.sepzok.runtime.lan

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PeerProbeCacheTest {
    @Test
    fun freshHitWithinTtl() {
        val cache = PeerProbeCache(ttlMs = 1_000)
        cache.put("http://192.168.1.10:8765/", true, nowMs = 1_000)
        assertEquals(true, cache.getFresh("http://192.168.1.10:8765", nowMs = 1_500))
        assertNull(cache.getFresh("http://192.168.1.10:8765", nowMs = 2_100))
    }

    @Test
    fun staleSurvivesTtlExpiry() {
        val cache = PeerProbeCache(ttlMs = 100)
        cache.put("http://10.0.0.2:9", false, nowMs = 0)
        assertEquals(false, cache.getStale("http://10.0.0.2:9/"))
        assertNull(cache.getFresh("http://10.0.0.2:9", nowMs = 200))
        assertEquals(false, cache.getStale("http://10.0.0.2:9"))
    }

    @Test
    fun normalizeStripsTrailingSlash() {
        val cache = PeerProbeCache()
        cache.put("http://a:1/", true)
        assertEquals(true, cache.getFresh("http://a:1"))
    }
}
