package app.sepzok.runtime.bridge

import app.sepzok.runtime.network.NetworkAudit
import org.json.JSONObject

/** Body for [PocketBridge.networkAuditRpc]. Entry stays on [PocketBridge]. */
internal object BridgeNetworkAudit {
    fun handle(method: String, bodyJson: String?): String {
        val body =
            try {
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            } catch (_: Exception) {
                return JSONObject()
                    .put("ok", false)
                    .put("status", 400)
                    .put("body", JSONObject().put("error", "bodyJson 无效"))
                    .toString()
            }
        return when (method) {
            "setBlocked" -> {
                NetworkAudit.setBlocked(body.optBoolean("blocked", false))
                JSONObject()
                    .put("ok", true)
                    .put("status", 200)
                    .put("body", JSONObject().put("blocked", NetworkAudit.isBlocked()))
                    .toString()
            }
            "getBlocked" ->
                JSONObject()
                    .put("ok", true)
                    .put("status", 200)
                    .put("body", JSONObject().put("blocked", NetworkAudit.isBlocked()))
                    .toString()
            "tail" ->
                JSONObject()
                    .put("ok", true)
                    .put("status", 200)
                    .put("body", JSONObject().put("entries", NetworkAudit.tail()))
                    .toString()
            "clear" -> {
                NetworkAudit.clear()
                JSONObject()
                    .put("ok", true)
                    .put("status", 200)
                    .put("body", JSONObject())
                    .toString()
            }
            else ->
                JSONObject()
                    .put("ok", false)
                    .put("status", 404)
                    .put("body", JSONObject().put("error", "未知 method: $method"))
                    .toString()
        }
    }
}
