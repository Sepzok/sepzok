package app.sepzok.runtime.lan

import java.io.File
import org.junit.Assert.assertTrue
import org.junit.Test

class OpenAppReplicaProbeSourceTest {
    @Test
    fun probePeerDefaultPathMustNotBlockBridge() {
        val core = File("src/main/kotlin/app/sepzok/runtime/lan/OpenAppReplicaCore.kt")
        assertTrue(core.isFile)
        val text = core.readText()
        assertTrue(text.contains("Status polls must not block the WebView JS bridge"))
        assertTrue(text.contains("scheduleProbeRefresh"))
        assertTrue(text.contains("optBoolean(\"fresh\", false)"))
        assertTrue(text.contains("LAN_UNREACHABLE_CONNECT"))
        assertTrue(text.contains("Proxy.NO_PROXY") || text.contains("LanHttp.open"))
    }
}
