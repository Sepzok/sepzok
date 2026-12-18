package app.sepzok.runtime.studio

internal object StudioToolCopy {
    fun isEn(locale: String): Boolean = locale == "en"

    fun wrote(locale: String, path: String, append: Boolean, existed: Boolean): String =
        if (append && existed) {
            if (isEn(locale)) "Appended $path" else "已追加 $path"
        } else {
            if (isEn(locale)) "Wrote $path" else "已写入 $path"
        }

    fun wrotePartial(locale: String, path: String, chars: Int): String =
        if (isEn(locale)) {
            "Wrote a partial $path (output was truncated; now $chars characters). Immediately write_file path=\"$path\" append=true for the rest. Do not rewrite what is already there, and do not emit the whole file again."
        } else {
            "已写入 $path 的部分内容（输出被截断，现 $chars 字符）。请立刻 write_file path=\"$path\" append=true 续写剩余代码，不要重写已写入部分，也不要再一次写出整个文件。"
        }

    fun truncatedOverwrite(locale: String, path: String): String =
        if (isEn(locale)) {
            "Output was truncated; did not overwrite existing $path (original kept). read_file then edit_file for a local change, or put new logic in a new file; do not rewrite the whole file, and do not append this fragment."
        } else {
            "输出被截断，未覆盖已有文件 $path（原文已保留）。请 read_file 后用 edit_file 局部修改，或把新增逻辑拆到新文件；不要整文件重写，也不要 append 这段半截内容。"
        }

    fun mustAppendAfterTruncate(locale: String, path: String): String =
        if (isEn(locale)) {
            "Output was truncated earlier for $path. Continue with write_file path=\"$path\" append=true, or edit_file a local change / write a new module. Do not overwrite the whole file."
        } else {
            "此前 $path 因输出过长只落下了前缀。请 write_file path=\"$path\" append=true 续写，或用 edit_file 局部修改 / 写到新模块；不要整文件覆盖。"
        }

    fun appendedSyntaxFail(locale: String, path: String, reason: String): String =
        if (isEn(locale)) {
            "Appended $path. Syntax not yet valid: $reason. Keep write_file append=true to finish; do not rewrite what is already there."
        } else {
            "已追加 $path。语法尚未通过：$reason。请继续 write_file append=true 补全，不要重写已写入部分。"
        }

    fun edited(locale: String, path: String, count: Int): String =
        if (isEn(locale)) {
            "Replaced $count occurrence(s) in $path"
        } else {
            "已在 $path 完成 $count 处替换"
        }

    fun deleted(locale: String, path: String): String =
        if (isEn(locale)) "Deleted $path" else "已删除 $path"

    fun metaUpdated(locale: String): String =
        if (isEn(locale)) "Updated metadata" else "已更新元数据"

    fun briefCleared(locale: String): String =
        if (isEn(locale)) "Cleared the task brief" else "已清除任务计划"

    fun briefKept(locale: String): String =
        if (isEn(locale)) {
            "Kept the current plan. A one-line brief does not replace a checklist."
        } else {
            "已保留当前计划。一行说明不会盖掉已有清单。"
        }

    fun briefUpdated(locale: String, chars: Int, truncatedTo: Int?): String {
        val note =
            if (truncatedTo != null) {
                if (isEn(locale)) " (truncated to $truncatedTo chars)" else "（已截断至 $truncatedTo 字）"
            } else {
                ""
            }
        return if (isEn(locale)) {
            "Updated the task brief ($chars chars)$note"
        } else {
            "已更新任务计划（$chars 字）$note"
        }
    }

    fun noted(locale: String): String = if (isEn(locale)) "Noted." else "已记下"

    fun planAskIgnored(locale: String): String =
        if (isEn(locale)) {
            "A pausing question is already open; this plan question was ignored."
        } else {
            "已有须暂停的提问，本条计划问已忽略。"
        }

    fun planAskContinue(locale: String, assumption: String): String =
        if (isEn(locale)) {
            "Asked the user; this turn continues. Until they answer, proceed with: $assumption"
        } else {
            "已向用户提问，本轮继续；未答前按假设继续：$assumption"
        }

    fun askPaused(locale: String, question: String): String =
        if (isEn(locale)) {
            "Asked the user; this turn pauses for an answer: $question"
        } else {
            "已向用户提问，本轮暂停等待回答：$question"
        }

    fun thenLengthMismatch(locale: String): String =
        if (isEn(locale)) {
            "then must be the same length as options, and each id must be a host catalog action."
        } else {
            "then 须与 options 等长，且每项须是宿主动作表里的 id。"
        }

    fun thenUnknownAction(locale: String): String =
        if (isEn(locale)) {
            "then contains an unknown or non-button action id."
        } else {
            "then 含有未知或不能由按钮发出的动作 id。"
        }

    fun finishIgnoredForAsk(locale: String): String =
        if (isEn(locale)) {
            "Asked the user; this turn follows ask_user and ignores finish."
        } else {
            "已向用户提问，本轮以 ask_user 为准，忽略 finish。"
        }

    fun defaultFinished(locale: String): String = if (isEn(locale)) "Done" else "已完成"

    fun noGrepMatch(locale: String): String = if (isEn(locale)) "No matches" else "无匹配"

    fun fileMissing(locale: String, path: String): String =
        if (isEn(locale)) "File not found: $path" else "文件不存在：$path"
}
