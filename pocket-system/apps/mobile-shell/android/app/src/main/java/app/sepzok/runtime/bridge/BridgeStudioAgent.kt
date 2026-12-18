package app.sepzok.runtime.bridge
import app.sepzok.runtime.pushStudioAgentEventToDocument

import app.sepzok.runtime.MainActivity
import app.sepzok.runtime.keepalive.TaskKeepAliveCore
import app.sepzok.plugin.LlmRuntime
import app.sepzok.runtime.studio.StudioAgentCore
import app.sepzok.runtime.studio.StudioLivePreview
import org.json.JSONObject

/** Body for [PocketBridge.studioAgentRpc]. Entry stays on [PocketBridge]. */
internal object BridgeStudioAgent {
    fun handle(
        activity: MainActivity,
        taskKeepAlive: TaskKeepAliveCore,
        llmOnDevice: LlmRuntime?,
        method: String,
        bodyJson: String?,
    ): String {
        if (method == "previewRain") {
            val body = if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            val result = StudioLivePreview.rain(body)
            val ok = result.optBoolean("ok", true)
            return JSONObject()
                .put("ok", ok)
                .put("status", if (ok) 200 else 400)
                .put("body", result)
                .toString()
        }
        val core =
            StudioAgentCore.get()
                ?: StudioAgentCore.init(
                    activity.applicationContext,
                    taskKeepAlive,
                    llmOnDevice,
                ) { event -> activity.pushStudioAgentEventToDocument(event) }
        return core.rpc(method, bodyJson)
    }
}
