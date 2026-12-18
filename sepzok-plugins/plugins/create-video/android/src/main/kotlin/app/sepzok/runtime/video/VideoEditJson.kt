package app.sepzok.runtime.video

import org.json.JSONObject

object VideoEditJson {
    fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    fun err(
        status: Int,
        message: String,
        code: String = "video_edit",
        detail: String? = null,
    ): String {
        val body = JSONObject().put("error", message).put("code", code)
        if (!detail.isNullOrBlank()) body.put("detail", detail)
        return JSONObject().put("ok", false).put("status", status).put("body", body).toString()
    }
}
