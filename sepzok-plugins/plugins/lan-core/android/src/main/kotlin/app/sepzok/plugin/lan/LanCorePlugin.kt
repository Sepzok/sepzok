package app.sepzok.plugin.lan

import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.PeerNativeHooks
import app.sepzok.plugin.PluginRegistry
import app.sepzok.runtime.lan.LanCore

object LanCorePlugin {
    fun register(host: HostContext) {
        val session = host.activitySession() ?: return
        val core = LanCore(host.appContext) { event ->
            session.postPageEvent("sepzap-lan-native", event.toString())
        }
        PeerNativeHooks.lanRpc = { method, body -> core.rpc(method, body) }
        PeerNativeHooks.shutdowns.add { core.shutdown() }
        PluginRegistry.register(FnPlugin("lan-core") { method, body -> core.rpc(method, body) })
    }
}
