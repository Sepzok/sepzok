package app.sepzok.plugin.device

import android.content.Context
import android.os.Build
import android.os.Vibrator
import android.os.VibratorManager
import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.PluginRegistry
import app.sepzok.runtime.device.DeviceCore
import org.json.JSONObject

object DevicePlugin {
    private val mainThreadMethods = setOf("keepAwake", "releaseAwake", "releaseAll")

    fun register(host: HostContext) {
        val session = host.activitySession() ?: return
        val core = DeviceCore(session) { systemVibrator(host.appContext) }
        PluginRegistry.register(FnPlugin("device-bridge") { method, body -> handle(core, method, body) })
    }

    private fun systemVibrator(context: Context): Vibrator? {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            context.getSystemService(VibratorManager::class.java)?.defaultVibrator
        } else {
            context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }
    }

    internal fun handle(core: DeviceCore, method: String, bodyJson: String?): String {
        if (method !in mainThreadMethods) return core.rpc(method, bodyJson)
        var out = ""
        val applied = core.runOnMain { out = core.rpc(method, bodyJson) }
        if (!applied) return error(500, "无法在主线程设置常亮")
        return out
    }

    private fun error(status: Int, message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()
}
