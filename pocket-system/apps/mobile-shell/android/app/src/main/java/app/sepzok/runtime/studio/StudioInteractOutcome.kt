package app.sepzok.runtime.studio

import org.json.JSONObject

/** Maps Chromium interact payload + optional JPEG to a tool result the LLM can see. */
object StudioInteractOutcome {
    private const val MAX_IMAGE_BYTES = 4 * 1024 * 1024

    /** Keep in sync with previewInteract.ts staleRefAfterRebuild. */
    const val STALE_REF_HINT =
        "查看预览已按最新文件重建，先前的 ref 已失效。请用下面最新 snapshot 的 ref 再点。"

    /**
     * After a live WebView rebuild, click/fill/wait refs from a prior snapshot are invalid.
     * Match web [staleRefAfterRebuild]: only when [rebuilt] and [ref] is non-empty
     * (whitespace still counts; empty/missing does not).
     */
    fun staleRefAfterRebuild(
        rebuilt: Boolean,
        action: String,
        ref: String?,
    ): Boolean {
        // Match web: only empty/missing ref skips; whitespace still counts as a ref.
        if (!rebuilt || ref.isNullOrEmpty()) return false
        return action == "click" || action == "fill" || action == "wait"
    }

    fun assembleStaleRef(
        snapshot: String?,
        logs: List<String> = emptyList(),
    ): StudioToolResult {
        val parts = ArrayList<String>(3)
        parts.add("已按最新内容重新查看预览。")
        parts.add(STALE_REF_HINT)
        if (snapshot != null) {
            parts.add(if (snapshot.isEmpty()) "(empty)" else snapshot)
        }
        return StudioToolResult(appendLogs(parts.joinToString("\n"), logs), isError = true)
    }

    fun assemble(
        action: String,
        jsPayload: String?,
        dataUrl: String?,
        pageOk: Boolean,
        pageErrors: List<String>,
        logs: List<String> = emptyList(),
        rebuilt: Boolean = false,
    ): StudioToolResult {
        val shot = clipDataUrl(dataUrl)
        if (action == "screenshot") {
            if (shot == null) {
                val why =
                    pageErrors.joinToString("\n").ifBlank {
                        "截图失败：页面还没画出来。"
                    }
                return StudioToolResult(appendLogs(why, logs), isError = true)
            }
            val note = formatJs(jsPayload).ifBlank { "已截图。" }
            val prefix = if (rebuilt) "已按最新内容重新查看预览。\n" else ""
            return StudioToolResult(appendLogs(prefix + note, logs), images = listOf(shot))
        }
        val text = formatJs(jsPayload)
        val prefix = if (rebuilt) "已按最新内容重新查看预览。\n" else ""
        if (text.isNotBlank()) {
            return StudioToolResult(appendLogs(prefix + text, logs), isError = false)
        }
        if (pageOk) {
            return StudioToolResult(appendLogs(prefix + "已查看预览（没有读到控件）。", logs), isError = true)
        }
        return StudioToolResult(
            appendLogs(
                prefix + pageErrors.joinToString("\n").ifEmpty { "查看预览未完成" },
                logs,
            ),
            isError = true,
        )
    }

    fun unquoteEvaluate(raw: String?): String? {
        if (raw.isNullOrBlank() || raw == "null") return null
        return try {
            val value = org.json.JSONTokener(raw).nextValue()
            when (value) {
                is String -> value.trim().ifEmpty { null }
                is JSONObject -> value.toString()
                else -> value?.toString()?.trim()?.ifEmpty { null }
            }
        } catch (_: Exception) {
            raw.trim().trim('"').ifEmpty { null }
        }
    }

    fun clipDataUrl(dataUrl: String?): String? {
        val url = dataUrl?.trim().orEmpty()
        if (!url.startsWith("data:image/")) return null
        val mark = "base64,"
        val i = url.indexOf(mark)
        if (i < 0) return null
        val b64 = url.substring(i + mark.length).replace("\\s".toRegex(), "")
        val bytes = b64.length * 3 / 4
        if (bytes <= 0 || bytes > MAX_IMAGE_BYTES) return null
        return url
    }

    private fun formatJs(jsPayload: String?): String {
        val raw = jsPayload?.trim().orEmpty()
        if (raw.isEmpty() || raw == "null" || raw == "{}") return ""
        return try {
            val obj = JSONObject(raw)
            if (obj.has("error") && obj.optString("error").isNotBlank()) {
                return obj.optString("error")
            }
            if (obj.has("snapshot")) {
                val snap = obj.opt("snapshot")
                return if (snap == null || snap == JSONObject.NULL) "" else snap.toString()
            }
            if (obj.optString("dataUrl").startsWith("data:image/")) {
                return "已截图。"
            }
            if (obj.has("title") || obj.has("nodes")) return obj.toString()
            if (obj.has("needHostShot") && obj.optBoolean("needHostShot")) {
                return ""
            }
            obj.toString()
        } catch (_: Exception) {
            raw
        }
    }

    private fun appendLogs(text: String, logs: List<String>): String {
        if (logs.isEmpty()) return text
        val body = logs.takeLast(30).joinToString("\n")
        return text.trimEnd() + "\n运行日志（不计失败，供参考）：\n" + body
    }
}
