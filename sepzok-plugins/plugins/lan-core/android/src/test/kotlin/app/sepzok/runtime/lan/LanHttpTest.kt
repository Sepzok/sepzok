package app.sepzok.runtime.lan

import app.sepzok.plugin.OfficialHostPolicy
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LanHttpTest {
    @Test
    fun openUsesNoProxy() {
        val conn = LanHttp.open("http://127.0.0.1:9/")
        try {
            // usingProxy is true only when a proxy is in use; NO_PROXY → false.
            assertEquals(false, conn.usingProxy())
        } finally {
            conn.disconnect()
        }
    }

    @Test
    fun sourceRequiresNoProxyOnLanHttp() {
        val root = java.io.File("src/main/kotlin/app/sepzok/runtime/lan/LanHttp.kt")
        assertTrue(root.isFile)
        val text = root.readText()
        assertTrue(text.contains("Proxy.NO_PROXY"))
        assertTrue(!Regex("""openConnection\(\s*\)""").containsMatchIn(text))
    }

    @After
    fun resetHosts() {
        OfficialHostPolicy.reset()
    }

    @Test
    fun refuseProfileBlocksInjectedPeers() {
        OfficialHostPolicy.install(listOf("fixture.test"), "channel-refuse")
        assertTrue(LanHttp.refusesOfficialPeer("https://nodes.fixture.test/v1", "channel-refuse"))
        assertTrue(LanHttp.refusesOfficialPeer("https://en.fixture.test/", "channel-refuse"))
        assertFalse(LanHttp.refusesOfficialPeer("http://192.168.1.8:8791/v1", "channel-refuse"))
        assertFalse(LanHttp.refusesOfficialPeer("https://node.example.test/v1", "channel-refuse"))
        assertFalse(LanHttp.refusesOfficialPeer("https://nodes.fixture.test/v1", "channel-allow"))
        OfficialHostPolicy.reset()
        assertFalse(LanHttp.refusesOfficialPeer("https://nodes.fixture.test/v1", "channel-refuse"))
    }

}
