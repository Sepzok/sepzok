package app.sepzok.plugin.cast

import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.PeerNativeHooks
import app.sepzok.plugin.PluginRegistry
import app.sepzok.runtime.display.DisplayLanCore

object CastDisplayPlugin {
    fun register(host: HostContext) {
        val core = DisplayLanCore(host.appContext)
        PeerNativeHooks.displayRpc = { method, body -> core.rpc(method, body) }
        PeerNativeHooks.shutdowns.add { core.shutdown() }
        PluginRegistry.register(FnPlugin("cast-display") { method, body -> core.rpc(method, body) })
    }
}
