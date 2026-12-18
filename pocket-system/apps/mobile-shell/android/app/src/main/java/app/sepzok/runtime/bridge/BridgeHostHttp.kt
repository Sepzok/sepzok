package app.sepzok.runtime.bridge

import app.sepzok.runtime.gateway.HostHttpCore
import org.json.JSONObject

/** Body for [PocketBridge.hostHttpRpc]. Entry stays on [PocketBridge]. */
internal object BridgeHostHttp {
    fun handle(
        hostHttp: HostHttpCore,
        method: String,
        bodyJson: String?,
    ): String {
        val body =
            try {
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            } catch (_: Exception) {
                return JSONObject().put("ok", false).put("error", "无效 JSON").toString()
            }
        return when (method) {
            "request" -> hostHttp.request(body).toString()
            "cancel" -> hostHttp.cancel(body.optString("requestId")).toString()
            else ->
                JSONObject()
                    .put("ok", false)
                    .put("error", "未知 method")
                    .toString()
        }
    }
}
