package app.sepzok.plugin.motion

import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.MotionRelease
import app.sepzok.plugin.PluginRegistry
import app.sepzok.runtime.device.MotionCore

object MotionPlugin {
    fun register(host: HostContext) {
        MotionRelease.release?.invoke()
        val core = MotionCore(host.appContext)
        MotionRelease.release = { core.release() }
        PluginRegistry.register(FnPlugin("motion-bridge") { method, body -> core.rpc(method, body) })
    }
}
