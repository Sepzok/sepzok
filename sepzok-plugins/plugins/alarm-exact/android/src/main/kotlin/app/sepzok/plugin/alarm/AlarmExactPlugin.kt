package app.sepzok.plugin.alarm

import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.HostActivitySession
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.PermissionSettingsRequest
import app.sepzok.plugin.PluginRegistry
import app.sepzok.plugin.RemindBridge
import org.json.JSONObject

object AlarmExactPlugin {
    fun register(host: HostContext) {
        val core = { RemindCore(host.appContext) }
        RemindBridge.call = { method, body ->
            if (method == "requestPermission") pendingPermission() else core().rpc(method, body)
        }
        RemindBridge.permissionResult = { core().buildPermissionResult().toString() }
        val session = host.activitySession()
        if (session != null) {
            RemindBridge.requestPermissions = { requestPermissions(session) }
        }
        PluginRegistry.onHostReady("alarm-exact") { ready ->
            RemindCore(ready.appContext).rescheduleAllFromStore()
        }
        PluginRegistry.register(FnPlugin("alarm-exact") { method, body ->
            if (method == "requestPermission") pendingPermission() else core().rpc(method, body)
        })
    }

    private fun requestPermissions(session: HostActivitySession) {
        PermissionSettingsRequest.start(session, fullScreenIntent = false) {
            val raw = RemindBridge.permissionResult?.invoke() ?: return@start
            session.postPageEvent("sepzap-remind-permission", raw)
        }
    }

    private fun pendingPermission(): String {
        val request = RemindBridge.requestPermissions
        if (request == null) {
            return JSONObject()
                .put("ok", false)
                .put("status", 500)
                .put("body", JSONObject().put("error", "系统提醒权限申请不可用"))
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
