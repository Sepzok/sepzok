package app.sepzok.runtime.network

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NetworkAuditTest {
    @Test
    fun localAssetHostIsNotRemote() {
        assertTrue(NetworkAudit.isLocal("https://appassets.androidplatform.net/index.html"))
        assertFalse(NetworkAudit.isRemote("data:text/plain,hi"))
        assertFalse(NetworkAudit.isRemote("blob:https://x/1"))
    }

    @Test
    fun otherHttpsIsRemote() {
        assertTrue(NetworkAudit.isRemote("https://api.example/v1"))
        assertTrue(NetworkAudit.isRemote("http://127.0.0.1:7924/ingest"))
    }

    @Test
    fun sanitizeRedactsTokens() {
        val out = NetworkAudit.sanitizeUrl("https://api.example/v1?q=ok&access_token=secret")
        assertTrue(out.contains("q=ok"))
        assertTrue(out.contains("access_token=*"))
        assertFalse(out.contains("secret"))
        assertEquals(-1, out.indexOf('#'))
    }
}
