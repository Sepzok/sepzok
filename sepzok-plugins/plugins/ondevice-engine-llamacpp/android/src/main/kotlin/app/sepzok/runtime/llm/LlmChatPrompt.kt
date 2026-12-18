package app.sepzok.runtime.llm

/**
 * ChatML prompt for on-device short replys.
 * Qwen 3.5 still reasons unless the assistant turn starts with an empty think block;
 * `/no_think` in the user text does not stop that, and 0.8B often copies the mark
 * into a short reply (especially translations). Prefill the empty think instead.
 */
object LlmChatPrompt {
    /** Qwen ChatML end-of-turn marker (same family as im_start). */
    const val CHAT_IM_END = "<|" + "im_end" + "|>"

    /** Must match llama.cpp mtmd_default_marker(). */
    const val MEDIA_MARKER = "<__media__>"

    private val CONTROL_MARK =
        Regex("""[/／]\s*no[\s_-]*think\b|[/／]\s*不思考|[/／]\s*不打算想""", RegexOption.IGNORE_CASE)
    private val BARE_NO_THINK = Regex("""\bno[_-]*think\b""", RegexOption.IGNORE_CASE)
    private val EXTRA_SPACES = Regex("""[ \t]{2,}""")
    private val TRAILING_LINE_SPACES = Regex("""[ \t]+\n""")

    fun usesEmptyThinkPrefill(modelId: String): Boolean =
        LlmModelManifest.find(modelId)?.emptyThinkPrefill == true

    fun stripControlMarks(text: String): String {
        return text
            .replace(CONTROL_MARK, "")
            .replace(BARE_NO_THINK, "")
            .replace(EXTRA_SPACES, " ")
            .replace(TRAILING_LINE_SPACES, "\n")
            .trim()
    }

    fun format(messages: List<LlmChatMessage>, noThink: Boolean, emptyThinkPrefill: Boolean): String {
        val sb = StringBuilder()
        for (msg in messages) {
            val r =
                when (msg.role) {
                    "system" -> "system"
                    "assistant" -> "assistant"
                    else -> "user"
                }
            var text = msg.text.trim()
            if (msg.images.isNotEmpty()) {
                val markers = msg.images.joinToString("\n") { MEDIA_MARKER }
                text = if (text.isEmpty()) markers else "$markers\n$text"
            }
            if (noThink && r == "user" && text.isNotEmpty()) {
                text =
                    if (emptyThinkPrefill) {
                        stripControlMarks(text)
                    } else if (!text.contains("/no_think")) {
                        "$text /no_think"
                    } else {
                        text
                    }
            }
            sb.append("<|im_start|>").append(r).append('\n')
            sb.append(text).append('\n').append(CHAT_IM_END).append('\n')
        }
        if (noThink && emptyThinkPrefill) {
            sb.append("<|im_start|>assistant\n<think>\n\n</think>\n")
        } else {
            sb.append("<|im_start|>assistant\n")
        }
        return sb.toString()
    }
}
