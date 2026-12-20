package app.sepzok.runtime.studio

import org.json.JSONObject

/**
 * Portable Studio tool-loop control flow (effort cap, context trim, abort,
 * finish / ask_user). Production Android uses this from [StudioAgentCore].
 */
object StudioAgentLoop {
    /** ~4MB UTF-8 for CJK; not a V8 survival cap. */
    const val NATIVE_CONTEXT_CHAR_BUDGET = 1_300_000
    const val MAX_LENGTH_CONTINUES = StudioLoopDecide.MAX_LENGTH_CONTINUES
    const val LENGTH_CONTINUE_HINT = StudioLoopDecide.LENGTH_CONTINUE_HINT_ZH
    const val LENGTH_CONTINUE_HINT_EN = StudioLoopDecide.LENGTH_CONTINUE_HINT_EN
    const val FINISH_NOW_HINT = StudioLoopDecide.FINISH_NOW_HINT_ZH
    const val FINISH_NOW_HINT_EN = StudioLoopDecide.FINISH_NOW_HINT_EN
    const val PREVIEW_THEN_FINISH_HINT = StudioLoopDecide.PREVIEW_THEN_FINISH_HINT_ZH
    const val PREVIEW_THEN_FINISH_HINT_EN = StudioLoopDecide.PREVIEW_THEN_FINISH_HINT_EN

    fun lengthContinueHint(locale: String): String = StudioLoopDecide.lengthContinueHint(locale)

    fun formatLiveInject(text: String): String {
        val answer = text.trim().ifBlank { "（空）" }
        return "【用户回答】\n问题：补充\n回答：$answer\n\n请据此继续修改应用，不要当作全新需求。"
    }

    fun finishNudgeHint(locale: String, previewOk: Boolean): String =
        StudioLoopDecide.finishNudgeHint(locale, previewOk)

    internal fun assistantMessage(
        response: StudioLlmResponse,
        content: String? = response.content.ifBlank { null },
        toolCalls: List<StudioToolCallJson>? = null,
    ): StudioLlmMessage =
        StudioLlmMessage(
            role = "assistant",
            content = content,
            toolCalls = toolCalls,
            reasoningContent = response.thinking,
        )

    fun looksLikeUserQuestion(text: String): Boolean = StudioLoopDecide.looksLikeUserQuestion(text)

    fun shouldNudgeFinish(
        mutated: Boolean,
        @Suppress("UNUSED_PARAMETER") requirePreview: Boolean,
        workspaceTag: String,
        awaiting: Boolean,
        finished: Boolean,
    ): Boolean =
        StudioLoopDecide.canNudgeFinish(
            mutated = mutated,
            workspaceTag = workspaceTag,
            awaiting = awaiting,
            finished = finished,
        )

    /** WebView survival budgets (hundreds of thousands) stay ignored; MiniCPM / page packs stay tight. */
    const val ON_DEVICE_PACK_CHAR_BUDGET_MAX = 8_000
    const val MINICPM_CONTEXT_CHAR_BUDGET = 2_400

    fun clampMinicpmBudget(limits: StudioLoopLimits): StudioLoopLimits {
        if (limits.contextCharBudget <= MINICPM_CONTEXT_CHAR_BUDGET) return limits
        return limits.copy(contextCharBudget = MINICPM_CONTEXT_CHAR_BUDGET)
    }

    fun resolveLimits(
        tier: String,
        packMaxTurns: Int?,
        packContextCharBudget: Int?,
        packEnableThinking: Boolean?,
        packMaxCheckPreview: Int?,
        packMaxRunTests: Int? = 20,
    ): StudioLoopLimits {
        val turbo = tier == "turbo"
        val maxTurns = packMaxTurns
        val context =
            if (packContextCharBudget != null &&
                packContextCharBudget in 1..ON_DEVICE_PACK_CHAR_BUDGET_MAX
            ) {
                packContextCharBudget
            } else {
                NATIVE_CONTEXT_CHAR_BUDGET
            }
        val thinking = packEnableThinking ?: !turbo
        return StudioLoopLimits(maxTurns, context, thinking, packMaxCheckPreview, packMaxRunTests)
    }

    fun messageChars(message: StudioLlmMessage): Int {
        var n = message.content?.length ?: 0
        message.reasoningContent?.let { n += it.length }
        message.toolCalls?.forEach { n += it.name.length + it.arguments.length }
        return n
    }

    fun assertToolCallShape(calls: List<StudioToolCallJson>): Boolean {
        if (calls.isEmpty()) return false
        return calls.all { it.id.isNotEmpty() && it.name.isNotEmpty() }
    }

    fun chatWithTransientRetry(
        llm: StudioLlmClient,
        messages: List<StudioLlmMessage>,
        tools: Set<String>,
        enableThinking: Boolean,
        toolChoice: String,
        locale: String,
        turn: Int,
        aborted: () -> Boolean,
        onEvent: ((JSONObjectEvent) -> Unit)?,
    ): StudioLlmResponse {
        var attempt = 1
        while (true) {
            if (aborted()) throw StudioAgentAbortException()
            try {
                return llm.chat(messages, tools, enableThinking, toolChoice)
            } catch (e: StudioAgentAbortException) {
                throw e
            } catch (e: Throwable) {
                if (StudioFileToolShape.isSessionExpired(e.message)) throw e
                if (!StudioLlmTransient.isTransient(e) || attempt >= StudioLlmTransient.LOOP_MAX_ATTEMPTS) {
                    throw e
                }
                onEvent?.invoke(
                    JSONObjectEvent(
                        "status",
                        text =
                            StudioLlmTransient.retryStatusText(
                                locale,
                                attempt + 1,
                                StudioLlmTransient.LOOP_MAX_ATTEMPTS,
                            ),
                        turn = turn,
                    ),
                )
                StudioLlmTransient.sleepAbortable(StudioLlmTransient.backoffMs(attempt), aborted)
                attempt += 1
            }
        }
    }

    fun run(
        input: StudioLoopInput,
        llm: StudioLlmClient,
        tools: StudioToolExecutor,
        aborted: () -> Boolean = { false },
        onEvent: ((JSONObjectEvent) -> Unit)? = null,
        onHeapSample: (
            (
                gate: String,
                messages: List<StudioLlmMessage>,
                rawFileCalls: List<StudioToolCallJson>?,
            ) -> Unit
        )? = null,
        trace: StudioAgentEventSink? = null,
        jobs: StudioAgentJobs? = null,
        pullLiveInjects: (() -> List<String>)? = null,
    ): StudioLoopResult = StudioAgentLoopRun.run(
        input, llm, tools, aborted, onEvent, onHeapSample, trace, jobs, pullLiveInjects,
    )


    data class JSONObjectEvent(
        val type: String,
        val text: String? = null,
        val turn: Int? = null,
        val toolName: String? = null,
        val toolArgs: String? = null,
        val toolResult: String? = null,
        val isError: Boolean? = null,
        val files: Map<String, String>? = null,
        val dirtyPaths: List<String>? = null,
        val deletedPaths: List<String>? = null,
        val entry: String? = null,
        val name: String? = null,
        val icon: String? = null,
        val recordDeclaration: String? = null,
        val recordContractVersion: Int? = null,
        val requestedCapabilities: String? = null,
        val quickActions: String? = null,
        val emitQuickActions: Boolean = false,
        val packageKey: String? = null,
        val packageVersion: String? = null,
        val ports: String? = null,
        val emitPackageMeta: Boolean = false,
        val appSpec: String? = null,
        val previewCheckOk: Boolean? = null,
        val taskBrief: String? = null,
        val createPlan: String? = null,
        val question: String? = null,
        val options: List<String>? = null,
        val purpose: String? = null,
        val optionActions: List<String>? = null,
        val nextSteps: List<String>? = null,
    )
}

class StudioAgentAbortException : RuntimeException("Aborted")
