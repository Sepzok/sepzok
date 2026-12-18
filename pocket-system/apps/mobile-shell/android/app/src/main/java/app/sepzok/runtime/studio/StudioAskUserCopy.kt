package app.sepzok.runtime.studio

/** Shared with TS askUserCopyNeedsRewrite; cases in askUserCopy.cases.json. */
internal object StudioAskUserCopy {
    fun needsRewrite(question: String, options: List<String> = emptyList()): String? {
        val q = question.trim()
        if (q.isEmpty()) return "question 不能为空"
        val blob = (listOf(q) + options).joinToString("\n")
        if (Regex("""\b(check_preview|write_file|edit_file|set_meta|finish|ask_user|interact_preview)\b""").containsMatchIn(blob)) {
            return "问题/选项含工具名，请改成生活化短句后再 ask_user"
        }
        if (Regex("""\.(js|html|css|json|mjs|ts|tsx)\b""", RegexOption.IGNORE_CASE).containsMatchIn(blob)) {
            return "问题/选项含文件路径，请改成生活化短句后再 ask_user"
        }
        if (
            Regex("""[`'"][a-z][a-z0-9_.]*[`'"]""", RegexOption.IGNORE_CASE).containsMatchIn(blob) &&
                Regex("""_(id|name|type|status|ids)\b""", RegexOption.IGNORE_CASE).containsMatchIn(blob)
        ) {
            return "请用业务说法提问（勿把字段 API 名当主文案），可再试 ask_user"
        }
        return null
    }
}
