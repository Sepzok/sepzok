package app.sepzok.plugin.openai

/**
 * OpenAI Chat Completions address and bearer headers.
 * The path string is checked against plugins/ai-protocol-openai/web/wire.ts.
 */
object OpenAiWire {
    const val CHAT_COMPLETIONS = "/chat/completions"

    fun chatCompletionsUrl(baseUrl: String): String {
        val base = baseUrl.trim().trimEnd('/')
        if (base.endsWith(CHAT_COMPLETIONS)) return base
        return "$base$CHAT_COMPLETIONS"
    }

    fun chatHeaders(apiKey: String): Map<String, String> =
        mapOf(
            "Content-Type" to "application/json",
            "Authorization" to "Bearer $apiKey",
        )
}
