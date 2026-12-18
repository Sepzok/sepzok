package app.sepzok.runtime.llm

data class LlmChatMessage(
    val role: String,
    val text: String,
    val images: List<ByteArray> = emptyList(),
)
