package app.sepzok.plugin.laya

import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.DecisionBridge
import app.sepzok.plugin.PluginRegistry
import app.sepzok.runtime.laya.LayaOnDeviceCore

object LayaEnginePlugin {
    fun register(host: HostContext) {
        val core = LayaOnDeviceCore(host.appContext) { event ->
            DecisionBridge.emit?.invoke(event)
        }
        DecisionBridge.call = { method, body -> core.rpc(method, body) }
        PluginRegistry.register(FnPlugin("ondevice-engine-laya") { method, body ->
            core.rpc(method, body)
        })
    }
}