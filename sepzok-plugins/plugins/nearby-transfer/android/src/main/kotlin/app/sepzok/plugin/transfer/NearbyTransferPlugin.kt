package app.sepzok.plugin.transfer

import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.PeerNativeHooks
import app.sepzok.plugin.PluginRegistry
import app.sepzok.runtime.lan.PackageTransferCore

object NearbyTransferPlugin {
    private lateinit var core: PackageTransferCore

    fun register(host: HostContext) {
        val session = host.activitySession() ?: return
        core = PackageTransferCore(host.appContext) { event ->
            session.postPageEvent("sepzok-transfer-native", event.toString())
        }
        core.pickFilesLauncher = { source, onDone ->
            val pick = PeerNativeHooks.pickFiles
                ?: throw IllegalStateException("文件选择器未就绪")
            pick(source, onDone)
        }
        PeerNativeHooks.transferRpc = { method, body -> packageTransferRpc(method, body) }
        PeerNativeHooks.shutdowns.add { core.shutdown() }
        PluginRegistry.register(
            FnPlugin("nearby-transfer") { method, body -> packageTransferRpc(method, body) },
        )
    }

    fun packageTransferRpc(method: String, bodyJson: String?): String = core.rpc(method, bodyJson)
}
