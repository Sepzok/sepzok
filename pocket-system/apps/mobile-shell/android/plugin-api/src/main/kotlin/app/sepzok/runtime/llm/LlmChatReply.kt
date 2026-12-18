package app.sepzok.runtime.llm

/** Blank native completions are not a successful chat. */
object LlmChatReply {
    const val HEADLINE_EMPTY = "模型没有说出内容，请再试一次。"
    const val HEADLINE_TOO_LONG = "这段对话超出本机模型容量，请把要求写短一些再试。"
    const val HEADLINE_DECODE = "本机模型这一步没算完，请再试一次。"
    const val CODE_EMPTY = "empty_reply"
    const val CODE_TOO_LONG = "prompt_too_long"
    const val CODE_DECODE = "decode_failed"

    fun requireNonEmpty(text: String): String {
        if (text.isBlank()) {
            throw LlmOnDeviceException(503, HEADLINE_EMPTY, CODE_EMPTY)
        }
        return text
    }

    fun fromNativeEmpty(detail: String?): LlmOnDeviceException {
        val text = detail.orEmpty().trim()
        return when {
            text.startsWith("prompt_too_long") ->
                LlmOnDeviceException(400, HEADLINE_TOO_LONG, CODE_TOO_LONG, text)
            text.startsWith("decode") ->
                LlmOnDeviceException(400, HEADLINE_DECODE, CODE_DECODE, text)
            text.startsWith("tokenize") ->
                LlmOnDeviceException(400, HEADLINE_DECODE, "tokenize_failed", text)
            else -> LlmOnDeviceException(503, HEADLINE_EMPTY, CODE_EMPTY, text.ifBlank { null })
        }
    }
}
