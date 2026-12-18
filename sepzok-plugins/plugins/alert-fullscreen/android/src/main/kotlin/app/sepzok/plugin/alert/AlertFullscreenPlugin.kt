package app.sepzok.plugin.alert

import app.sepzok.plugin.AlertBridge
import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.HostActivitySession
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.PermissionSettingsRequest
import app.sepzok.plugin.PluginRegistry
import org.json.JSONObject

object AlertFullscreenPlugin {
    fun register(host: HostContext) {
        val core = { AlertCore(host.appContext) }
        val handle: (String, String?) -> String = { method, body ->
            if (method == "requestPermission") pendingPermission() else core().rpc(method, body)
        }
        AlertBridge.call = handle
        AlertBridge.permissionResult = { core().buildPermissionResult().toString() }
        val session = host.activitySession()
        if (session != null) {
            AlertBridge.requestPermissions = { requestPermissions(session) }
        }
        PluginRegistry.onHostReady("alert-fullscreen") { ready ->
            AlertCore(ready.appContext).rescheduleAllFromStore()
        }
        PluginRegistry.register(FnPlugin("alert-fullscreen", handle))
    }

    private fun requestPermissions(session: HostActivitySession) {
        PermissionSettingsRequest.start(session, fullScreenIntent = true) {
            val raw = AlertBridge.permissionResult?.invoke()
            val json =
                raw
                    ?: JSONObject()
                        .put("notifications", if (session.notificationsEnabled()) "granted" else "denied")
                        .put("canScheduleExact", false)
                        .put("canUseFullScreenIntent", false)
                        .toString()
            session.postPageEvent("sepzap-alert-permission", json)
        }
    }

    private fun pendingPermission(): String {
        val request = AlertBridge.requestPermissions
        if (request == null) {
            return JSONObject()
                .put("ok", false)
                .put("status", 500)
                .put("body", JSONObject().put("error", "全屏提醒权限申请不可用"))
                .toString()
        }
        request()
        return JSONObject()
            .put("ok", true)
            .put("status", 200)
            .put("body", JSONObject().put("pending", true))
            .toString()
    }
}
