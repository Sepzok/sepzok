package app.sepzok.plugin.assetlibrary

import app.sepzok.plugin.AssetKitBridge
import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.PluginRegistry

/** One process-scoped core. The host page only attaches the event listener. */
object AssetKitPlugin {
    private var core: AssetKitCore? = null

    fun register(host: HostContext) {
        val next = core ?: AssetKitCore(host.appContext).also { core = it }
        AssetKitBridge.call = { method, body -> next.rpc(method, body) }
        PluginRegistry.register(FnPlugin("asset-library") { method, body ->
            next.rpc(method, body)
        })
        AssetKitBridge.resolveInstalledJs = { filesDir, path ->
            AssetKitFiles.resolve(filesDir, path)
        }
    }
}
