package app.sepzok.runtime.studio

/**
 * Shared Studio loop decisions. Same contract as loopDecide.ts.
 * Cases live in loopDecide.cases.json (copied to test resources).
 */
object StudioLoopDecide {
    const val MAX_LENGTH_CONTINUES = 8
    const val STANDALONE_PACK_ID = "official.standalone"
    const val SUITE_PACK_ID = "official.suite"
    const val LEGACY_STANDALONE_PACK_ID = "official.minicpm"
    const val LEGACY_SUITE_PACK_ID = "official.minicpm2b"
    const val MINICPM_PACK_ID = STANDALONE_PACK_ID
    const val MINICPM2B_PACK_ID = SUITE_PACK_ID

    const val LENGTH_CONTINUE_HINT_ZH = "上一轮回复被截断了，请从断开处继续。"
    const val LENGTH_CONTINUE_HINT_EN =
        "The previous reply was cut off. Continue from the cutoff."
    const val FINISH_NOW_HINT_ZH =
        "预览已通过。请立刻调用 finish，summary 写给非技术用户：做了什么、怎么用。不要教用户点按钮。不要再改文件，不要 ask_user。"
    const val FINISH_NOW_HINT_EN =
        "Preview passed. Call finish now; summary is for a non-technical user: what you did and how to use it. Do not tell them to tap a button. Do not edit files. Do not ask_user."
    const val PREVIEW_THEN_FINISH_HINT_ZH =
        "任务尚未完成。写过文件后请 check_preview；做成一条就勾完成，做不到勾跳过并写 skipReason。todo/doing 未关不能 finish。若需用户选择请 ask_user。"
    const val PREVIEW_THEN_FINISH_HINT_EN =
        "The task is not done. After writing files, check_preview. Tick items done or skipped with skipReason. Finish is blocked while items are still todo/doing. Use ask_user when the user must choose."
    const val PAGE_RETRY_HINT_ZH =
        "上一轮没有工具调用。不要写方案或贴 HTML。请继续调用工具。改页面用 write_file。"
    const val PAGE_RETRY_HINT_EN =
        "The previous turn had no tool calls. Do not write a plan or paste HTML. Keep calling tools. Edit the page with write_file."
    const val MINICPM2B_PAGE_RETRY_HINT_ZH =
        "上一轮没有收下完整页面。请用围栏贴齐 index.html / styles.css / main.js（外链的样式和脚本必须一起贴）。"
    const val MINICPM2B_PAGE_RETRY_HINT_EN =
        "The previous reply did not include a complete page. Paste fenced index.html / styles.css / main.js (linked CSS and JS must be in the same reply)."
    const val VOXEL_ISLAND_HINT_ZH =
        "还是空白起始世界。请 write_file 写出 current() 后改地形并 lookAt 的 overlay（index.html / main.js），或 world.pvox，再 check_preview → finish。不要只留 HUD。不要空口收尾。不要写 Three.js。"
    const val VOXEL_ISLAND_HINT_EN =
        "This is still the empty starter world. write_file overlay that current() then builds the terrain and lookAt, or world.pvox, then check_preview → finish. Do not ship HUD-only. Do not finish in prose. Do not write Three.js."
    fun isStandalone(packId: String): Boolean =
        packId == STANDALONE_PACK_ID || packId == LEGACY_STANDALONE_PACK_ID

    fun isSuite(packId: String): Boolean =
        packId == SUITE_PACK_ID || packId == LEGACY_SUITE_PACK_ID

    fun isMinicpmFamily(packId: String): Boolean =
        isStandalone(packId) || isSuite(packId)

    data class NoToolCallsInput(
        val locale: String,
        val workspaceTag: String,
        val mutated: Boolean,
        val hasFiles: Boolean,
        val hasAssistantText: Boolean,
        val assistantText: String,
        val finishReason: String,
        val lengthContinues: Int,
        val finishNudged: Boolean,
        val retryNoToolTextOnce: Boolean,
        val pageRetried: Boolean,
        val awaiting: Boolean,
        val finished: Boolean,
        val previewOk: Boolean,
        val finishReady: Boolean,
        val skipNudge: Boolean,
        val packId: String = "",
        val emptyVoxelIsland: Boolean = false,
    )

    data class AfterToolsInput(
        val awaiting: Boolean,
        val finished: Boolean,
        val atMaxTurns: Boolean,
        val waitingConfirm: Boolean = false,
    )

    sealed class Decision {
        data class LengthContinue(val hint: String) : Decision()

        data class PageRetry(val hint: String) : Decision()

        data class NudgeFinish(val hint: String) : Decision()

        data class ForceFinish(val hint: String) : Decision()

        data class AwaitingUser(val question: String) : Decision()

        data class Done(
            val endReason: String,
            val summaryKind: String,
        ) : Decision()

        data class ErrorKind(val kind: String) : Decision()

        data object Continue : Decision()

        data object PreviewAndFinish : Decision()

        data object DoneIncomplete : Decision()
    }

    const val SUITE_MAX_LENGTH_CONTINUES = 2

    fun decideSuiteChatAfterReply(
        locale: String,
        salvaged: Boolean,
        emptyStarter: Boolean,
        truncated: Boolean,
        lengthContinues: Int,
    ): Decision {
        if (salvaged && !emptyStarter) return Decision.PreviewAndFinish
        if (truncated && lengthContinues < SUITE_MAX_LENGTH_CONTINUES) {
            return Decision.LengthContinue(lengthContinueHint(locale))
        }
        return Decision.DoneIncomplete
    }

    fun suiteChatIncompleteSummary(locale: String, emptyStarter: Boolean): String {
        if (emptyStarter) {
            return if (locale == "en") "Still the blank starter page." else "还是空白起始页。"
        }
        return if (locale == "en") {
            "Could not take a complete page from the reply."
        } else {
            "没有从回复里收下完整页面。"
        }
    }

    fun looksLikeUserQuestion(text: String): Boolean {
        val s = text.trim()
        if (s.isEmpty()) return false
        if (s.contains('？') || s.contains('?')) return true
        return Regex("请选择|选一个|你想|要不要|还是|哪一个|哪种").containsMatchIn(s)
    }

    fun canNudgeFinish(
        mutated: Boolean,
        workspaceTag: String,
        awaiting: Boolean,
        finished: Boolean,
    ): Boolean {
        if (!mutated || finished || awaiting) return false
        return workspaceTag == "app" || workspaceTag == "light-app"
    }

    /** Matches TS finishGatesAllow: preview/tests and closed checklist items. */
    fun finishReady(workspace: StudioWorkspace): Boolean {
        if (workspace.awaitingQuestion != null || workspace.finished) return false
        if (!workspace.mutatedThisRun) return false
        if (StudioEmptyStarter.finishGate(workspace) != null) return false
        if (StudioVoxelIdentity.finishGate(workspace) != null) return false
        if (StudioHostBridgeContract.finishGate(workspace) != null) return false
        val plan = StudioCreatePlan.parse(workspace.createPlanJson)
        if (StudioVoxelIdentity.isVoxelWorkspace(workspace)) {
            if (StudioCreatePlan.iconTick(plan) != "done") return false
        } else if (StudioCreatePlan.finishItemsBlock(plan)) {
            return false
        }
        return StudioCreatePlan.previewPassed(workspace)
    }

    fun finishNudgeHint(locale: String, previewOk: Boolean): String {
        val english = locale == "en"
        return if (previewOk) {
            if (english) FINISH_NOW_HINT_EN else FINISH_NOW_HINT_ZH
        } else {
            if (english) PREVIEW_THEN_FINISH_HINT_EN else PREVIEW_THEN_FINISH_HINT_ZH
        }
    }

    fun lengthContinueHint(locale: String): String =
        if (locale == "en") LENGTH_CONTINUE_HINT_EN else LENGTH_CONTINUE_HINT_ZH

    fun pageRetryHint(locale: String, packId: String = ""): String {
        if (isSuite(packId)) {
            return if (locale == "en") MINICPM2B_PAGE_RETRY_HINT_EN else MINICPM2B_PAGE_RETRY_HINT_ZH
        }
        return if (locale == "en") PAGE_RETRY_HINT_EN else PAGE_RETRY_HINT_ZH
    }

    fun deriveRetryNoToolTextOnce(
        packId: String,
        workspace: String,
        domain: String,
    ): Boolean {
        if (isSuite(packId)) return false
        return isMinicpmFamily(packId)
    }

    fun deriveRunEndCheck(
        packId: String,
        workspace: String,
        domain: String,
    ): Boolean {
        if (isMinicpmFamily(packId)) return false
        return true
    }

    fun skipNudgeForLoop(skipEndCheck: Boolean, runEndCheck: Boolean): Boolean =
        skipEndCheck || !runEndCheck

    fun decideNoToolCalls(input: NoToolCallsInput): Decision {
        if (input.finishReason == "length" && input.lengthContinues < MAX_LENGTH_CONTINUES) {
            return Decision.LengthContinue(lengthContinueHint(input.locale))
        }
        if (input.retryNoToolTextOnce) {
            when (pageNoToolOutcome(input.mutated, input.hasAssistantText, input.pageRetried)) {
                "retry" -> return Decision.PageRetry(pageRetryHint(input.locale, input.packId))
                "error_noop" -> return Decision.ErrorKind("page_need_tool")
                "error_empty" -> return Decision.ErrorKind("no_answer_no_files")
            }
        }
        if (input.emptyVoxelIsland && !input.finished && !input.awaiting) {
            return if (!input.finishNudged) {
                Decision.NudgeFinish(
                    if (input.locale == "en") VOXEL_ISLAND_HINT_EN else VOXEL_ISLAND_HINT_ZH,
                )
            } else {
                Decision.Done("incomplete", "incomplete")
            }
        }
        val canNudge =
            !input.skipNudge &&
                canNudgeFinish(
                    mutated = input.mutated,
                    workspaceTag = input.workspaceTag,
                    awaiting = input.awaiting,
                    finished = input.finished,
                )
        val prose = input.assistantText.trim()
        if (canNudge && looksLikeUserQuestion(prose)) {
            return Decision.AwaitingUser(prose)
        }
        if (canNudge && !input.finishNudged) {
            return if (input.finishReady) {
                Decision.ForceFinish(finishNudgeHint(input.locale, true))
            } else {
                Decision.NudgeFinish(finishNudgeHint(input.locale, false))
            }
        }
        if (canNudge && input.finishNudged) {
            return if (input.finishReady) {
                Decision.Done("finished", "assistant")
            } else {
                Decision.Done("incomplete", "incomplete")
            }
        }
        if (input.mutated || input.hasAssistantText) {
            return Decision.Done("finished", "assistant")
        }
        return if (input.hasFiles) {
            Decision.ErrorKind("no_answer_no_edit")
        } else {
            Decision.ErrorKind("no_answer_no_files")
        }
    }

    fun decideAfterTools(input: AfterToolsInput): Decision {
        if (input.awaiting) return Decision.AwaitingUser("")
        if (input.finished) return Decision.Done("finished", "assistant")
        if (input.waitingConfirm) return Decision.Done("finished", "assistant")
        if (input.atMaxTurns) return Decision.Done("effort_cap", "effort_cap")
        return Decision.Continue
    }

    fun actionName(decision: Decision): String =
        when (decision) {
            is Decision.LengthContinue -> "length_continue"
            is Decision.PageRetry -> "page_retry"
            is Decision.NudgeFinish -> "nudge_finish"
            is Decision.ForceFinish -> "force_finish"
            is Decision.AwaitingUser -> "awaiting_user"
            is Decision.Done -> "done"
            is Decision.ErrorKind -> "error"
            Decision.Continue -> "continue"
            Decision.PreviewAndFinish -> "preview_and_finish"
            Decision.DoneIncomplete -> "done_incomplete"
        }

    private fun pageNoToolOutcome(
        mutated: Boolean,
        hasAssistantText: Boolean,
        retried: Boolean,
    ): String {
        if (mutated) return "end"
        if (hasAssistantText && !retried) return "retry"
        if (hasAssistantText) return "error_noop"
        return "error_empty"
    }
}
