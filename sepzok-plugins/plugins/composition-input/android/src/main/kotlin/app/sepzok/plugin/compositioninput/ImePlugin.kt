package app.sepzok.plugin.compositioninput

import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.ImeBridge
import app.sepzok.plugin.PluginRegistry

object ImePlugin {
    fun register(host: HostContext) {
        ImeBridge.call = { context, method, body ->
            SpeechImeHost.rpc(context, method, body)
        }
        PluginRegistry.register(FnPlugin("composition-input") { method, body ->
            try {
                SpeechImeHost.rpc(host.appContext, method, body)
            } catch (error: Throwable) {
                imeBridgeFailure(
                    "composition-input",
                    method,
                    error,
                    "输入法设置失败，请再试",
                    "ime_internal_error",
                )
            }
        })
    }
}
