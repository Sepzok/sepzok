package app.sepzok.runtime.studio

import app.sepzok.runtime.llm.LlmContextBudget
import org.json.JSONObject

/** Twin of SPA `src/lib/agent/minicpmShortCtx.ts`. MiniCPM family packs. */
object StudioMinicpmShortCtx {
    const val NCTX_RESERVE_RATIO = 0.3
    const val TOOL_RECEIPT_MAX_CHARS = 200
    const val PRESSURE_RATIO = 0.75
    const val CHAR_BUDGET_MIN = 400
    const val CHAR_BUDGET_MAX = 8_000

    val DISCLOSE_EARLY = listOf("read_file", "write_file", "set_meta", "check_preview")
    val DISCLOSE_AFTER_PREVIEW = DISCLOSE_EARLY + listOf("ask_user", "finish")

    data class Flags(
        val fitBudgetToNctx: Boolean = true,
        val capToolReceipts: Boolean = true,
        val pairTrimHistory: Boolean = true,
        val compactOnPressure: Boolean = true,
        val discloseToolsByTurn: Boolean = true,
    )

    fun resolve(packId: String, loop: JSONObject?): Flags? {
        if (!StudioLoopDecide.isSuite(packId)) return null
        val raw = loop?.optJSONObject("shortCtx")
        return Flags(
            fitBudgetToNctx = raw?.optBoolean("fitBudgetToNctx", true) ?: true,
            capToolReceipts = raw?.optBoolean("capToolReceipts", true) ?: true,
            pairTrimHistory = raw?.optBoolean("pairTrimHistory", true) ?: true,
            compactOnPressure = raw?.optBoolean("compactOnPressure", true) ?: true,
            discloseToolsByTurn = raw?.optBoolean("discloseToolsByTurn", true) ?: true,
        )
    }

    fun fitCharBudget(nCtx: Int): Int {
        val ctx = nCtx.coerceAtLeast(0)
        val output = LlmContextBudget.outputCap(ctx)
        val reserve = maxOf(output, kotlin.math.ceil(ctx * NCTX_RESERVE_RATIO).toInt())
        val prompt = maxOf(256, ctx - reserve - 32)
        return prompt.coerceIn(CHAR_BUDGET_MIN, CHAR_BUDGET_MAX)
    }

    fun pressureBudget(hard: Int): Int = maxOf(1, (hard * PRESSURE_RATIO).toInt())

    fun capToolReceipt(content: String): String {
        if (content.length <= TOOL_RECEIPT_MAX_CHARS) return content
        return content.take(TOOL_RECEIPT_MAX_CHARS - 1) + "…"
    }

    fun discloseTools(previewReady: Boolean): List<String> =
        if (previewReady) DISCLOSE_AFTER_PREVIEW else DISCLOSE_EARLY

    fun isDisclosed(name: String, previewReady: Boolean): Boolean =
        discloseTools(previewReady).contains(name)

    fun disclosePrompt(names: Collection<String>): String {
        val list = names.filter { it.isNotBlank() }.joinToString("、")
        if (list.isEmpty()) return ""
        return "本轮只用：$list。不要调用未列出的工具。"
    }

    fun discloseBlockedReceipt(name: String): String =
        "本轮不能用 $name。先 write_file / check_preview。"

    fun hasOpenWriteFile(messages: List<StudioLlmMessage>): Boolean {
        for (i in messages.indices.reversed()) {
            val m = messages[i]
            if (m.role == "tool") return false
            if (m.role == "assistant" && !m.toolCalls.isNullOrEmpty()) {
                return m.toolCalls.any { it.name == "write_file" }
            }
            break
        }
        return false
    }
}
