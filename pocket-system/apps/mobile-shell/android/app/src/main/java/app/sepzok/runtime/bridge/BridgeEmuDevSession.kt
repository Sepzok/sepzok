package app.sepzok.runtime.bridge

import android.content.Context
import app.sepzok.runtime.EmuDevSession
import org.json.JSONObject

/** Body for [PocketBridge.emuDevSessionRpc]. Entry stays on [PocketBridge]. */
internal object BridgeEmuDevSession {
    fun handle(
        context: Context,
        debug: Boolean,
        method: String,
        bodyJson: String?,
    ): String {
        val body =
            if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
        return when (method) {
            "get" -> EmuDevSession.read(context, debug).toString()
            "set" ->
                EmuDevSession.write(
                    context,
                    debug,
                    body.optString("sessionToken", ""),
                    EmuDevSession.jsonRefreshToken(body),
                ).toString()
            "clear" -> EmuDevSession.clear(context, debug).toString()
            "llm" -> EmuDevSession.readLlm(context, debug).toString()
            else ->
                JSONObject()
                    .put("ok", false)
                    .put("status", 400)
                    .put("body", JSONObject().put("error", "缺少 method"))
                    .toString()
        }
    }
}
