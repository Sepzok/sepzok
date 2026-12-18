package app.sepzok.plugin

import android.content.Context
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PluginRegistryTest {
    @Test
    fun unknownPluginAndUnknownMethodFail() {
        PluginRegistry.resetForTests()
        val missing = PluginRegistry.call("alarm-exact", "list", null)
        assertTrue(missing.contains("not installed"))
        PluginRegistry.register(FnPlugin("alarm-exact") { method, _ -> """{"ok":true,"method":"$method"}""" })
        assertEquals("""{"ok":true,"method":"list"}""", PluginRegistry.call("alarm-exact", "list", null))
        assertTrue(PluginRegistry.call("alarm-exact", "nope", null).contains("unknown method"))
        PluginRegistry.resetForTests()
        assertTrue(PluginRegistry.ids().isEmpty())
    }

    @Test
    fun hostReadyHookReplacesTheSameId() {
        PluginRegistry.resetForTests()
        var hits = 0
        val host =
            object : HostContext {
                override val appContext: Context
                    get() = error("unused")
            }
        PluginRegistry.onHostReady("demo") { hits += 1 }
        PluginRegistry.onHostReady("demo") { hits += 10 }
        PluginRegistry.dispatchHostReady(host)
        assertEquals(10, hits)
        PluginRegistry.resetForTests()
    }
}
