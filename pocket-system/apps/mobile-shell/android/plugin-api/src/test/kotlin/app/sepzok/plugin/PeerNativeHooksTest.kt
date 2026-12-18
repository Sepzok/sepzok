package app.sepzok.plugin

import org.junit.Assert.assertNull
import org.junit.Test

class PeerNativeHooksTest {
    @Test
    fun shutdownDropsActivityHooks() {
        PeerNativeHooks.pickFiles = { _, _ -> }
        HostCameraBridge.ready = { true }
        HostCameraBridge.available = { true }
        HostCameraBridge.rpc = { _, _ -> "{}" }
        PeerNativeHooks.shutdownAll()
        assertNull(PeerNativeHooks.pickFiles)
        assertNull(HostCameraBridge.ready)
        assertNull(HostCameraBridge.available)
        assertNull(HostCameraBridge.rpc)
    }
}
