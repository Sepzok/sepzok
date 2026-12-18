package app.sepzok.plugin.llamacpp

import app.sepzok.runtime.llm.LlmModelManifest

/** Vision comes from the model-family catalog, not from a name guess. */
object OnDeviceChatVision {
    fun matches(model: String): Boolean =
        LlmModelManifest.find(model)?.inferenceKind == "vision"
}
