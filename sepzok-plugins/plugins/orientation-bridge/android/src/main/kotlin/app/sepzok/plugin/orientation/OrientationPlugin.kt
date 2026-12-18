package app.sepzok.plugin.orientation

import android.content.pm.ActivityInfo
import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.HostActivitySession
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.PluginRegistry
import org.json.JSONObject

object OrientationPlugin {
    fun register(host: HostContext) {
        val session = host.activitySession() ?: return
        PluginRegistry.register(FnPlugin("orientation-bridge") { method, body -> handle(session, method, body) })
    }

    internal fun handle(session: HostActivitySession, method: String, bodyJson: String?): String {
        return when (method) {
            "clear" -> apply(session, ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT, "portrait", "设置竖屏超时（主线程未执行）")
            "set" -> {
                val body =
                    try {
                        if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
                    } catch (_: Exception) {
                        return error(400, "bodyJson 无效")
                    }
                val orientation = body.optString("orientation", "").trim()
                val flag =
                    when (orientation) {
                        "landscape" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                        "portrait" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
                        else -> return error(400, "orientation 须为 landscape 或 portrait")
                    }
                apply(session, flag, orientation, "设置方向超时（主线程未执行）: $orientation")
            }
            else -> error(404, "未知 method: $method")
        }
    }

    private fun apply(
        session: HostActivitySession,
        flag: Int,
        name: String,
        timeout: String,
    ): String {
        val applied = session.runOnMainSync { session.setRequestedOrientation(flag) }
        if (!applied) return error(500, timeout)
        return JSONObject()
            .put("ok", true)
            .put("status", 200)
            .put("body", JSONObject().put("orientation", name))
            .toString()
    }

    private fun error(status: Int, message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()
}
