package io.legado.app.cosy

/** JNI face for libcosy_llm_jni.so (symbols are io.legado.app.cosy.*). */
object CosyVoiceLlmNative {
    external fun run(
        configPath: String,
        promptsPath: String,
        maxTokens: Int,
        promptSpeechTokensPath: String,
        outputDirectory: String,
        appendPromptSpeechTokens: Boolean,
    ): Int

    external fun reset()
}
