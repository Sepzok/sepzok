package app.sepzok.runtime.clipboard

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import org.json.JSONObject

/** System clipboard write for pocket.clipboard. SPA talks via [SepzokAndroid.clipboardRpc]. */
class ClipboardCore(
    private val context: Context,
) {
    fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "write" -> ok(write(body))
                "read" -> ok(read())
                "available" ->
                    ok(JSONObject().put("write", true).put("read", true))
                else -> err(400, "未知剪贴板方法：$method")
            }
        } catch (e: ClipboardException) {
            err(e.status, e.message ?: "剪贴板失败")
        } catch (e: Throwable) {
            err(500, "剪贴板异常，请稍后再试")
        }
    }

    private fun write(body: JSONObject): JSONObject {
        val text = body.optString("text", "")
        val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
            ?: throw ClipboardException(500, "系统剪贴板不可用")
        cm.setPrimaryClip(ClipData.newPlainText("pocket", text))
        return JSONObject().put("ok", true)
    }

    private fun read(): JSONObject {
        val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
            ?: throw ClipboardException(500, "系统剪贴板不可用")
        val clip = cm.primaryClip
        if (clip == null || clip.itemCount <= 0) {
            return JSONObject().put("text", "")
        }
        val item = clip.getItemAt(0)
        val text = item.coerceToText(context)?.toString()
        if (text == null) {
            throw ClipboardException(415, "剪贴板里不是文字")
        }
        return JSONObject().put("text", text)
    }

    class ClipboardException(val status: Int, message: String) : Exception(message)

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(status: Int, message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()
}
