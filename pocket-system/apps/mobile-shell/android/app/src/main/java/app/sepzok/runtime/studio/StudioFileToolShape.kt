package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject

object StudioFileToolShape {
    const val EMPTY_WRITE_STREAK_LIMIT = 5
    val EMPTY_WRITE_STREAK_REMIND_AT = listOf(2, 4)

    val EMPTY_WRITE_REJECT_KINDS =
        setOf("missing_contents", "missing_pair", "empty_contents", "chars_only", "compressed_stub")

    private val FILE_BODY_KEYS = listOf("contents", "content", "text", "body")
    private val EDIT_CHAR_KEYS = listOf("old_chars", "new_chars")

    data class EditShape(
        val keys: List<String>,
        val path: String,
        val hasPair: Boolean,
        val charsOnly: Boolean,
        val compressedStub: Boolean,
        val rejectKind: String?,
    )

    data class Shape(
        val keys: List<String>,
        val path: String,
        val hasBodyKey: Boolean,
        val bodyEmpty: Boolean,
        val bodyText: String?,
        val charsOnly: Boolean,
        val compressedStub: Boolean,
        val looksStripped: Boolean,
        val rejectKind: String?,
    )

    fun inspectWriteFileArgs(arguments: String): Shape {
        if (isInvalidWriteFileJson(arguments)) {
            return Shape(
                keys = emptyList(),
                path = "",
                hasBodyKey = false,
                bodyEmpty = false,
                bodyText = null,
                charsOnly = false,
                compressedStub = false,
                looksStripped = false,
                rejectKind = "invalid_json",
            )
        }
        val rec =
            try {
                StudioAgentTools.parseFileToolArgs(arguments)
            } catch (_: Exception) {
                JSONObject()
            }
        val keys = rec.keys().asSequence().filter { !rec.isNull(it) }.toList()
        val path = StudioAgentTools.workspacePathFromArgs(rec)
        val hasBodyKey = FILE_BODY_KEYS.any { rec.has(it) && !rec.isNull(it) }
        val rawBody = FILE_BODY_KEYS.firstNotNullOfOrNull { key ->
            if (rec.has(key) && !rec.isNull(key)) rec.opt(key) else null
        }
        val bodyEmpty = hasBodyKey && isBlankBody(rawBody)
        val bodyText = StudioAgentTools.workspaceFileBodyFromArgs(rec)
        val hasChars = rec.has("chars") && !rec.isNull("chars")
        val compressedStub = looksLikeCompressedStub(rec, rawBody ?: bodyText)
        val looksStripped =
            compressedStub ||
                (
                    keys.isNotEmpty() &&
                        keys.all {
                            it in
                                setOf(
                                    "path",
                                    "file",
                                    "filename",
                                    "filepath",
                                    "file_path",
                                    "_compressed",
                                    "_note",
                                    "chars",
                                )
                        } &&
                        !hasBodyKey
                )
        val rejectKind =
            when {
                bodyText != null && StudioAgentTools.isOmittedStub(bodyText) -> "compressed_stub"
                hasBodyKey && bodyEmpty -> "empty_contents"
                !hasBodyKey && compressedStub -> "compressed_stub"
                !hasBodyKey && hasChars -> "chars_only"
                !hasBodyKey -> "missing_contents"
                else -> null
            }
        return Shape(
            keys = keys,
            path = path,
            hasBodyKey = hasBodyKey,
            bodyEmpty = bodyEmpty,
            bodyText = bodyText,
            charsOnly = !hasBodyKey && hasChars,
            compressedStub = compressedStub,
            looksStripped = looksStripped,
            rejectKind = rejectKind,
        )
    }

    fun isEmptyWriteRejectKind(kind: String?): Boolean = kind in EMPTY_WRITE_REJECT_KINDS

    fun inspectEditFileArgs(arguments: String): EditShape {
        val rec =
            try {
                StudioAgentTools.parseFileToolArgs(arguments)
            } catch (_: Exception) {
                JSONObject()
            }
        val keys = rec.keys().asSequence().filter { !rec.isNull(it) }.toList()
        val path = StudioAgentTools.workspacePathFromArgs(rec)
        val pair = StudioAgentTools.workspaceEditPairFromArgs(rec)
        val hasPair = pair != null
        val charsOnly = !hasPair && EDIT_CHAR_KEYS.any { rec.has(it) && !rec.isNull(it) }
        val compressedStub =
            looksLikeCompressedStub(rec, pair?.oldText ?: pair?.newText) ||
                (
                    pair != null &&
                        (
                            StudioAgentTools.isOmittedStub(pair.oldText) ||
                                StudioAgentTools.isOmittedStub(pair.newText)
                        )
                )
        val rejectKind =
            when {
                compressedStub -> "compressed_stub"
                charsOnly -> "chars_only"
                !hasPair -> "missing_pair"
                else -> null
            }
        return EditShape(
            keys = keys,
            path = path,
            hasPair = hasPair,
            charsOnly = charsOnly,
            compressedStub = compressedStub,
            rejectKind = rejectKind,
        )
    }

    fun emptyWriteStreakKind(name: String, arguments: String): String? {
        if (name == "write_file") {
            val kind = inspectWriteFileArgs(arguments).rejectKind
            return if (isEmptyWriteRejectKind(kind)) kind else null
        }
        if (name != "edit_file") return null
        val kind = inspectEditFileArgs(arguments).rejectKind
        return if (isEmptyWriteRejectKind(kind)) kind else null
    }

    fun rejectKindFromResult(content: String): String? {
        val match = Regex("rejectKind=([a-z_]+)").find(content) ?: return null
        val kind = match.groupValues[1]
        return if (isEmptyWriteRejectKind(kind)) kind else null
    }

    private const val WRITE_EXPECTED_KEYS = "path, contents"
    private const val EDIT_EXPECTED_KEYS = "path, old_string, new_string"

    private fun formatKeys(keys: List<String>, locale: String): String =
        if (keys.isEmpty()) {
            if (StudioToolCopy.isEn(locale)) "(none)" else "（无）"
        } else {
            keys.joinToString(", ")
        }

    private fun expectedReceivedLine(expected: String, received: String, locale: String): String =
        if (StudioToolCopy.isEn(locale)) {
            "expected: $expected. received: $received."
        } else {
            "期望键：$expected。本轮收到键：$received。"
        }

    fun rejectMessage(shape: Shape, locale: String): String {
        val kind = shape.rejectKind ?: "missing_contents"
        val keys = formatKeys(shape.keys, locale)
        val pair = expectedReceivedLine(WRITE_EXPECTED_KEYS, keys, locale)
        val stripped =
            if (StudioToolCopy.isEn(locale)) {
                "This execute used the arguments you just sent; contents were not stripped again before write."
            } else {
                "执行未再剥 contents（本轮仍用你刚传来的参数，没有在写入前再剥正文）。"
            }
        val del =
            if (StudioToolCopy.isEn(locale)) {
                "To remove a file, use the existing delete_file tool. Do not write an empty string."
            } else {
                "要去掉文件用已有 delete_file，不要 write 空串。"
            }
        if (StudioToolCopy.isEn(locale)) {
            return when (kind) {
                "empty_contents" ->
                    "Refused empty write. rejectKind=empty_contents. $pair This is not a missing argument. $del $stripped"
                "chars_only" ->
                    "This is not an empty file and nothing was written. rejectKind=chars_only. $pair chars is a history placeholder count, not file text. Put the full text in contents. Do not pass chars on the next write_file. $stripped"
                "compressed_stub", "stripped" ->
                    "This is not an empty file and nothing was written. rejectKind=$kind. $pair Those marks are history compression, not file text. read_file, then send real contents. $stripped"
                "invalid_json" ->
                    "Tool arguments are not valid JSON (output was truncated). rejectKind=invalid_json. Split the file into smaller modules, or land a complete prefix then write_file append=true. Do not rewrite the whole file."
                else ->
                    "Missing file body. rejectKind=missing_contents. $pair write_file needs contents. Do not pass chars. $del $stripped"
            }
        }
        return when (kind) {
            "empty_contents" ->
                "拒绝写入空文件。rejectKind=empty_contents。${pair}这不是缺少参数。$del $stripped"
            "chars_only" ->
                "这不是空文件，也没有写入。rejectKind=chars_only。${pair}chars 是历史占位字数，不是正文。请把全文放在 contents。不要传 chars。$stripped"
            "compressed_stub", "stripped" ->
                "这不是空文件，也没有写入。rejectKind=$kind。${pair}那是历史压缩标记，不是正文。请 read_file 后再写真实 contents。$stripped"
            "invalid_json" ->
                "工具参数不是合法 JSON（输出被截断）。rejectKind=invalid_json。请把文件拆成更小的模块，或先写能一次落地的前缀再 write_file append=true。不要整文件再写一遍。"
            else ->
                "缺少文件正文。rejectKind=missing_contents。${pair}write_file 必须带 contents。不要传 chars。$del $stripped"
        }
    }

    fun editRejectMessage(shape: EditShape, locale: String): String {
        val kind = shape.rejectKind ?: "missing_pair"
        val keys = formatKeys(shape.keys, locale)
        val pair = expectedReceivedLine(EDIT_EXPECTED_KEYS, keys, locale)
        if (StudioToolCopy.isEn(locale)) {
            return when (kind) {
                "chars_only" ->
                    "This is not an empty file and nothing was edited. rejectKind=chars_only. $pair old_chars / new_chars are history placeholder counts, not the original text. Put the exact file text in old_string and the replacement in new_string."
                "compressed_stub" ->
                    "This is not an empty file and nothing was edited. rejectKind=compressed_stub. $pair Those marks are history compression, not the original text. read_file, then send real old_string and new_string."
                else ->
                    "Missing the text to replace. rejectKind=missing_pair. $pair edit_file needs old_string and new_string. Do not pass old_chars / new_chars."
            }
        }
        return when (kind) {
            "chars_only" ->
                "这不是空文件，也没有改写。rejectKind=chars_only。${pair}old_chars / new_chars 是历史占位字数，不是原文。请把原文放入 old_string，改后的文本放入 new_string。"
            "compressed_stub" ->
                "这不是空文件，也没有改写。rejectKind=compressed_stub。${pair}那是历史压缩标记，不是原文。请 read_file 后再传真实 old_string 与 new_string。"
            else ->
                "缺少要替换的原文。rejectKind=missing_pair。${pair}edit_file 必须带 old_string 与 new_string。不要传 old_chars / new_chars。请先 read_file，再把文件里的原文原样放入 old_string。"
        }
    }

    fun successReceipt(
        locale: String,
        path: String,
        landedBody: String,
        append: Boolean,
        existed: Boolean,
    ): String {
        val head = StudioToolCopy.wrote(locale, path, append, existed)
        // Keep in sync with fileToolShape.ts WRITE_FILE_RECEIPT_MAX_CHARS (unbounded).
        return "$head\n${StudioAgentTools.formatRead(path, landedBody, maxChars = Int.MAX_VALUE)}"
    }

    const val WIRE_ARGS_MAX = 4000
    const val HTTP_PIECES_MAX = 16

    fun isFileWriteTool(name: String): Boolean = name == "write_file" || name == "edit_file"

    fun clipWireText(text: String, max: Int = WIRE_ARGS_MAX): String {
        if (text.length <= max) return text
        return text.substring(0, max) + "… [${text.length} chars]"
    }

    /** Assembled arguments after SSE merge; write/edit success and error (capped). */
    @Suppress("UNUSED_PARAMETER")
    fun wireArguments(name: String, arguments: String?, isError: Boolean): String? {
        if (!isFileWriteTool(name)) return null
        return clipWireText(arguments ?: "")
    }

    @Suppress("UNUSED_PARAMETER")
    fun httpArgPieces(
        name: String,
        pieces: List<StudioHttpArgPiece>?,
        isError: Boolean,
    ): JSONArray? {
        if (!isFileWriteTool(name) || pieces.isNullOrEmpty()) return null
        val arr = JSONArray()
        for (piece in pieces.take(HTTP_PIECES_MAX)) {
            arr.put(
                JSONObject()
                    .put("kind", if (piece.kind == "object") "object" else "string")
                    .put("text", clipWireText(piece.text)),
            )
        }
        return arr
    }

    fun slimLogArgs(name: String, arguments: String?, isError: Boolean): JSONObject {
        val raw = arguments ?: ""
        if (name != "write_file" && name != "edit_file" && name != "delete_file") {
            return ToolSchedule.parseArgs(arguments)
        }
        if (isError) {
            slimFailLogFromRaw(raw)?.let { return it }
        }
        if (name == "edit_file") {
            val shape = inspectEditFileArgs(raw)
            if (isError) {
                val out =
                    JSONObject()
                        .put("keys", org.json.JSONArray(shape.keys))
                        .put("rejectKind", shape.rejectKind ?: JSONObject.NULL)
                if (shape.path.isNotBlank()) out.put("path", shape.path)
                return out
            }
            return JSONObject().put("path", shape.path)
        }
        val shape = inspectWriteFileArgs(raw)
        if (isError && name == "write_file") {
            val out =
                JSONObject()
                    .put("keys", org.json.JSONArray(shape.keys))
                    .put("rejectKind", shape.rejectKind ?: JSONObject.NULL)
            if (shape.path.isNotBlank()) out.put("path", shape.path)
            return out
        }
        return JSONObject().put("path", shape.path)
    }

    fun shouldRemindEmptyWrite(count: Int): Boolean = count in EMPTY_WRITE_STREAK_REMIND_AT

    fun emptyWriteStreakReminder(locale: String): String =
        if (StudioToolCopy.isEn(locale)) {
            "Do not repeat the same write/edit with missing file text. Resend with the expected keys: write_file needs path and contents; edit_file needs path, old_string, and new_string."
        } else {
            "不要再用同一套缺参写文件。请对照期望键重发：write_file 需要 path 与 contents；edit_file 需要 path、old_string 与 new_string。"
        }

    fun emptyWriteStreakMessage(locale: String): String =
        if (StudioToolCopy.isEn(locale)) {
            "Stopped after 5 writes with no file body. This turn is incomplete."
        } else {
            "连续 5 次写文件没有正文，这一轮先停下。"
        }

    fun isSessionExpired(message: String?): Boolean {
        val blob = message ?: return false
        return blob.contains("登录已过期") ||
            blob.contains("Sign-in expired", ignoreCase = true) ||
            blob.contains("sessionExpired", ignoreCase = true)
    }

    fun sessionExpiredUserText(locale: String): String =
        if (StudioToolCopy.isEn(locale)) {
            "Sign-in expired. Sign in again in Settings."
        } else {
            "登录已过期，请在设置里重新登录。"
        }

    fun applyFirstWriteReveal(workspace: StudioWorkspace, path: String, userPrompt: String) {
        if (path != workspace.entry && path != "index.html") return
        if (isPlaceholderName(workspace.name)) {
            val next = resolveFirstWriteName(createPlanJson = workspace.createPlanJson)
            if (!next.isNullOrBlank()) workspace.name = next
        }
        if (userPrompt.isEmpty()) return
    }

    fun isPlaceholderName(name: String): Boolean {
        val trimmed = name.trim()
        return trimmed in
            setOf("新应用", "新建应用", "未命名应用", "New app", "Untitled app")
    }

    fun resolveFirstWriteName(createPlanJson: String?): String? {
        if (createPlanJson.isNullOrBlank()) return null
        return try {
            val name = clipShortAppName(JSONObject(createPlanJson).optString("name"))
            if (name.isNullOrBlank()) null else name
        } catch (_: Exception) {
            null
        }
    }

    private val requestPrefix = Regex(
        """^(?:please|(?:can|could|would) you|i (?:want|need)|(?:make|build|create|design|write|develop|generate) (?:me|a|an|the|my))\b""",
        RegexOption.IGNORE_CASE,
    )

    // Same explicit title limit and word boundaries as firstWriteReveal.ts.
    private fun isEnglishAppTitle(title: String): Boolean =
        title.any { it in 'a'..'z' || it in 'A'..'Z' } &&
            title.none { (it !in ' '..'~' && it !in "’‘–—") || it in ",;" } &&
            !requestPrefix.containsMatchIn(title)

    fun clipDocumentTitle(title: String): String {
        if (title.length <= 40) return title
        val boundary = if (isEnglishAppTitle(title)) title.lastIndexOf(' ', 40) else -1
        return title.take(if (boundary > 0) boundary else 40).trimEnd()
    }

    fun clipShortAppName(raw: String?): String {
        val line = raw?.trim()?.split("\n")?.firstOrNull()?.replace(Regex("\\s+"), " ") ?: ""
        val cleaned = line.replace(Regex("^#+\\s*"), "").replace(Regex("[*`]" ), "").trim()
        if (cleaned.isEmpty() || isPlaceholderName(cleaned)) return ""
        return if (isEnglishAppTitle(cleaned)) clipDocumentTitle(cleaned) else cleaned.take(16)
    }

    fun applyAgentSetMetaName(currentName: String, @Suppress("UNUSED_PARAMETER") currentDescription: String, raw: String): Pair<String, String?> {
        val name = clipShortAppName(raw.trim())
        if (name.isEmpty()) return currentName to null
        return name to null
    }

    private fun isInvalidWriteFileJson(arguments: String): Boolean {
        val trimmed = arguments.trim()
        if (trimmed.isEmpty()) return false
        if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return false
        return try {
            StudioAgentTools.parseFileToolArgs(trimmed)
            false
        } catch (_: Exception) {
            true
        }
    }

    private fun looksLikeSlimFailLog(rec: JSONObject): Boolean {
        if (!rec.has("keys") || rec.opt("keys") !is JSONArray) return false
        if (!rec.has("rejectKind")) return false
        return FILE_BODY_KEYS.none { rec.has(it) && !rec.isNull(it) }
    }

    private fun slimFailLogFromRaw(raw: String): JSONObject? {
        return try {
            val rec = JSONObject(raw)
            if (!looksLikeSlimFailLog(rec)) return null
            val out = JSONObject().put("keys", rec.getJSONArray("keys")).put("rejectKind", rec.opt("rejectKind"))
            val path = rec.optString("path")
            if (path.isNotBlank()) out.put("path", path)
            out
        } catch (_: Exception) {
            null
        }
    }

    private fun isBlankBody(value: Any?): Boolean {
        return when (value) {
            is String -> value.trim().isEmpty()
            is org.json.JSONArray -> {
                val parts = ArrayList<String>(value.length())
                for (i in 0 until value.length()) {
                    val item = value.opt(i)
                    if (item !is String) return false
                    parts.add(item)
                }
                parts.joinToString("\n").trim().isEmpty()
            }
            else -> false
        }
    }

    private fun looksLikeCompressedStub(rec: JSONObject, body: Any?): Boolean {
        if (rec.optBoolean("_compressed", false)) return true
        val note = if (rec.has("_note") && !rec.isNull("_note")) rec.optString("_note") else ""
        if (note.contains("已从对话历史压缩")) return true
        if (body is String && StudioAgentTools.isOmittedStub(body)) return true
        return false
    }
}
