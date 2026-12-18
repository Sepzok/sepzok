package app.sepzok.runtime.llm

import app.sepzok.runtime.ondevice.OnDeviceRuntimeLog

/**
 * JNI wrapper around llama.cpp. Native lib is downloaded at runtime
 * and loaded via [LlmEngineLoader.ensureLoaded] — never [System.loadLibrary].
 */
class LlamaCppBackend : LlmBackend {
    @Volatile
    private var loaded = false

    @Volatile
    private var cancelled = false

    @Volatile
    private var noThink = true

    @Volatile
    private var emptyThinkPrefill = false

    override fun available(): Boolean = LlmEngineLoader.isLoaded() && loaded

    fun engineLinked(): Boolean = LlmEngineLoader.isLoaded()

    fun setPromptProfile(modelId: String) {
        noThink = true
        emptyThinkPrefill = LlmChatPrompt.usesEmptyThinkPrefill(modelId)
    }

    fun setEnableThinking(enabled: Boolean) {
        noThink = !enabled
    }

    override fun load(modelPath: String, nCtx: Int, nThreads: Int, mmprojPath: String) {
        if (!LlmEngineLoader.isLoaded()) {
            throw LlmOnDeviceException(501, "这台手机还不能运行设备内模型。", "llm_native_missing")
        }
        cancelled = false
        val stage = nativeLoad(modelPath, mmprojPath, nCtx, nThreads).orEmpty()
        if (stage.isNotBlank()) {
            loaded = false
            throw LlmOnDeviceException(
                500,
                "模型没加载成功，请再试。",
                "load_failed",
                "stage=$stage native=${nativeLastLoadError()}",
            )
        }
        loaded = true
    }

    override fun unload() {
        if (LlmEngineLoader.isLoaded()) nativeUnload()
        loaded = false
        noThink = true
        emptyThinkPrefill = false
    }

    override fun hasVision(): Boolean = LlmEngineLoader.isLoaded() && loaded && nativeHasVision()

    override fun chat(
        messages: List<LlmChatMessage>,
        maxTokens: Int,
    ): String {
        if (!LlmEngineLoader.isLoaded()) {
            throw LlmOnDeviceException(501, "这台手机还不能运行设备内模型。", "llm_native_missing")
        }
        if (!loaded) {
            throw LlmOnDeviceException(503, "设备内模型还没准备好。", "not_loaded")
        }
        cancelled = false
        val prompt = LlmChatPrompt.format(messages, noThink, emptyThinkPrefill)
        val images =
            messages
                .flatMap { it.images }
                .take(2)
                .map { LlmVisionImage.shrink(it) }
        val raw =
            if (images.isNotEmpty()) {
                nativeChatVision(prompt, images.toTypedArray(), maxTokens)
            } else {
                nativeChat(prompt, maxTokens)
            }
        val reply = stripThink(raw)
        if (raw.length != reply.length) {
            OnDeviceRuntimeLog.info(
                "llm",
                "chat strip-think rawChars=${raw.length} replyChars=${reply.length}",
            )
        }
        if (reply.isBlank()) {
            throw LlmChatReply.fromNativeEmpty(nativeLastChatError())
        }
        return reply
    }

    override fun chatStream(
        messages: List<LlmChatMessage>,
        maxTokens: Int,
        onToken: (String) -> Unit,
    ): String {
        val text = chat(messages, maxTokens)
        if (text.isNotEmpty()) onToken(text)
        return text
    }

    override fun cancel() {
        cancelled = true
        if (LlmEngineLoader.isLoaded()) nativeCancel()
    }

    fun shouldCancel(): Boolean = cancelled

    /** ASCII phase names from JNI (`vision_tokenize` / `vision_eval` / `vision_sample`). */
    @Suppress("unused")
    fun onNativePhase(phase: String) {
        if (phase.isBlank()) return
        OnDeviceRuntimeLog.info("llm", "chat phase $phase")
    }

    private external fun nativeLoad(path: String, mmprojPath: String, nCtx: Int, nThreads: Int): String

    private external fun nativeLastLoadError(): String

    private external fun nativeLastChatError(): String

    private external fun nativeUnload()

    private external fun nativeChat(prompt: String, maxTokens: Int): String

    private external fun nativeChatVision(prompt: String, images: Array<ByteArray>, maxTokens: Int): String

    private external fun nativeHasVision(): Boolean

    private external fun nativeCancel()

    companion object {
        private val thinkBlock = Regex("(?is)<think\\b[^>]*>.*?</think>")
        private val thinkOpen = Regex("(?is)<think\\b[^>]*>.*")

        fun stripThink(text: String): String {
            return LlmChatPrompt.stripControlMarks(
                text.replace(thinkBlock, "").replace(thinkOpen, ""),
            )
        }
    }
}
