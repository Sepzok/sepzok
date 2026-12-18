package app.sepzok.runtime.video

import org.json.JSONObject

data class VideoEditRequest(
    val op: String,
    val startMs: Long?,
    val endMs: Long?,
) {
    companion object {
        fun parse(body: JSONObject): VideoEditRequest {
            val op = body.optString("op", "").trim()
            if (op != "sideBySide" && op != "trim" && op != "concat") {
                throw VideoEditException(400, "请选择拼接、裁切或连接", "unknown_op")
            }
            val startMs = body.optLongOrNull("startMs")
            val endMs = body.optLongOrNull("endMs")
            if (op == "trim") {
                if (startMs == null || endMs == null) {
                    throw VideoEditException(400, "裁切需要开始和结束时间", "trim_range")
                }
                if (startMs < 0 || endMs <= startMs) {
                    throw VideoEditException(400, "裁切时间无效", "trim_range")
                }
            }
            return VideoEditRequest(op, startMs, endMs)
        }

        private fun JSONObject.optLongOrNull(key: String): Long? {
            if (!has(key) || isNull(key)) return null
            return optLong(key)
        }
    }
}
