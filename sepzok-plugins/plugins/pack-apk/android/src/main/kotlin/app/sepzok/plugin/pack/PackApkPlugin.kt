package app.sepzok.plugin.pack

import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.PackBridge
import app.sepzok.plugin.PluginRegistry

object PackApkPlugin {
    fun register(@Suppress("UNUSED_PARAMETER") host: HostContext) {
        val activity = PackBridge.activity ?: error("pack activity missing")
        val core = AppPackerCore(activity)
        PackBridge.owner = activity
        PackBridge.call = { method, body -> core.rpc(method, body) }
        PluginRegistry.register(FnPlugin("pack-apk") { method, body ->
            core.rpc(method, body)
        })
    }
}
