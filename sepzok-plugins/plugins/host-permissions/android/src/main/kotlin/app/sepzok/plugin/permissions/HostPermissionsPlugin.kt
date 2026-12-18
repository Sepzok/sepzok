package app.sepzok.plugin.permissions

import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.HostActivitySession
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.HostPermissions
import app.sepzok.plugin.PluginRegistry
import org.json.JSONObject

object HostPermissionsPlugin {
    fun register(host: HostContext) {
        PluginRegistry.register(FnPlugin("host-permissions") { method, body ->
            handle(host, method, body)
        })
    }

    internal fun handle(host: HostContext, method: String, bodyJson: String?): String {
        val session =
            host.activitySession()
                ?: return error(500, "权限服务不可用")
        val editionOn = { id: String -> host.editionOn(id) }
        val body =
            try {
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            } catch (_: Exception) {
                return error(400, "bodyJson 无效")
            }
        return when (method) {
            "list" ->
                ok(
                    JSONObject().put("groups", HostPermissions.listGroupsJson()),
                )
            "status" -> {
                val groupId = body.optString("group", "").trim()
                if (groupId.isEmpty()) {
                    ok(HostPermissions.allStatusJson(session, editionOn))
                } else {
                    val group =
                        HostPermissions.Group.fromId(groupId)
                            ?: return error(400, "未知 group: $groupId")
                    ok(HostPermissions.statusJson(session, group, editionOn))
                }
            }
            "request" -> {
                val groupId = body.optString("group", "").trim()
                val group =
                    HostPermissions.Group.fromId(groupId)
                        ?: return error(
                            400,
                            "group 须为 notifications|camera|microphone|location|" +
                                "nearby_wifi|bluetooth|media_images|media_video|activity",
                        )
                session.runOnMain { requestGroup(session, group, editionOn) }
                ok(JSONObject().put("pending", true).put("group", group.id))
            }
            "openSettings" -> {
                session.runOnMain { session.openApplicationSettings() }
                ok(JSONObject().put("opened", true))
            }
            else -> error(404, "未知 method: $method")
        }
    }

    private fun requestGroup(
        session: HostActivitySession,
        group: HostPermissions.Group,
        editionOn: (String) -> Boolean,
    ) {
        if (
            !HostPermissions.groupDeclaredInPackage(session, group) ||
            HostPermissions.unavailableOnStore(group, editionOn)
        ) {
            postGroup(session, group, "unavailable", editionOn)
            return
        }
        val missing = HostPermissions.missingRuntime(session, group)
        if (missing.isEmpty()) {
            postGroup(session, group, "granted", editionOn)
            return
        }
        session.requestRuntimePermissions(missing) {
            postGroup(session, group, HostPermissions.requestOutcome(session, group), editionOn)
        }
    }

    private fun postGroup(
        session: HostActivitySession,
        group: HostPermissions.Group,
        result: String,
        editionOn: (String) -> Boolean,
    ) {
        val detail =
            JSONObject()
                .put("group", group.id)
                .put("granted", result == "granted")
                .put("result", result)
                .put("status", HostPermissions.statusJson(session, group, editionOn))
        session.postPageEvent("sepzok-host-permission", detail.toString())
    }

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun error(status: Int, message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()
}
