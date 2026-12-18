package app.sepzok.plugin.stepcounter

import app.sepzok.plugin.ActivityBridge
import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.PluginRegistry

object ActivityStepsPlugin {
    fun register(host: HostContext) {
        ActivityBridge.release?.invoke()
        val core = ActivityCore(host.appContext)
        ActivityBridge.generation += 1
        ActivityBridge.call = { method, body -> core.rpc(method, body) }
        ActivityBridge.release = { core.release() }
        PluginRegistry.register(FnPlugin("step-counter") { method, body ->
            core.rpc(method, body)
        })
    }
}
