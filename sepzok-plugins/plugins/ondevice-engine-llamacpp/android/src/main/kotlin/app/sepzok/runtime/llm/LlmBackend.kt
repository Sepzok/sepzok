package app.sepzok.runtime.llm

interface LlmBackend {
    fun available(): Boolean

    fun load(modelPath: String, nCtx: Int, nThreads: Int, mmprojPath: String = "")

    fun unload()

    fun chat(
        messages: List<LlmChatMessage>,
        maxTokens: Int,
    ): String

    fun chatStream(
        messages: List<LlmChatMessage>,
        maxTokens: Int,
        onToken: (String) -> Unit,
    ): String

    fun cancel()

    fun hasVision(): Boolean = false
}
