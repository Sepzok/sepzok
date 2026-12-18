package app.sepzok.plugin.compositioninput

import android.content.Context
import app.sepzok.plugin.ImeBridge
import app.sepzok.plugin.ImeRecorder
import org.json.JSONObject

internal fun imeEngineInstalled(context: Context): Boolean =
    ImeBridge.engineInstalled?.invoke(context) == true

internal fun imeAsrPacksRaw(context: Context): String =
    ImeBridge.listAsrPacks?.invoke(context) ?: """{"ok":false}"""

internal fun clampImePresenceLevel(raw: Int): Int =
    ImeBridge.clampPresenceLevel?.invoke(raw) ?: raw.coerceIn(0, 100)

internal fun clampImePresenceCeil(raw: Int): Int =
    ImeBridge.clampPresenceCeil?.invoke(raw) ?: raw.coerceIn(0, 100)

internal fun imePresenceLevelDefault(): Int = ImeBridge.presenceLevelDefault

internal fun imePresenceCeilDefault(): Int = ImeBridge.presenceCeilDefault

internal fun openImeRecorder(context: Context): ImeRecorder {
    val open = ImeBridge.openRecorder
    if (open != null) return open(context)
    return object : ImeRecorder {
        override fun rpc(method: String, bodyJson: String?): String =
            JSONObject()
                .put("ok", false)
                .put("status", 503)
                .put(
                    "body",
                    JSONObject()
                        .put("error", "语音录音不可用")
                        .put("code", "ime_no_recorder"),
                )
                .toString()

        override fun shutdown() = Unit
    }
}

internal fun imeBridgeFailure(
    bridge: String,
    method: String,
    error: Throwable,
    userMessage: String,
    code: String,
): String {
    val reported = ImeBridge.reportError?.invoke(bridge, method, error, userMessage, code)
    if (reported != null) return reported
    return JSONObject()
        .put("ok", false)
        .put("status", 500)
        .put(
            "body",
            JSONObject().put("error", userMessage).put("code", code),
        )
        .toString()
}
