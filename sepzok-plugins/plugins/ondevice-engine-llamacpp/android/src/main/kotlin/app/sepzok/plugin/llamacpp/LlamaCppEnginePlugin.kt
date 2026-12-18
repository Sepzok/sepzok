package app.sepzok.plugin.llamacpp

import app.sepzok.plugin.ChatEngine
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.LlmHost
import app.sepzok.plugin.OnDeviceVision
import app.sepzok.runtime.llm.LlamaCppBackend
import app.sepzok.runtime.llm.LlmEngineLoader
import app.sepzok.runtime.llm.LlmEngineManifest
import app.sepzok.runtime.llm.OnDeviceToolCallParser

object LlamaCppEnginePlugin {
    fun register(@Suppress("UNUSED_PARAMETER") host: HostContext) {
        installToolCallLift()
        installVision()
        installUserSlots()
        val backend = LlamaCppBackend()
        ChatEngine.installRelDir = "llm-engine/${LlmEngineManifest.VERSION}"
        ChatEngine.pack = { LlmEngineManifest.toPack() }
        ChatEngine.linked = { backend.engineLinked() }
        ChatEngine.available = { backend.available() }
        ChatEngine.load = { path, nCtx, threads, mmproj -> backend.load(path, nCtx, threads, mmproj) }
        ChatEngine.unload = { backend.unload() }
        ChatEngine.cancel = { backend.cancel() }
        ChatEngine.hasVision = { backend.hasVision() }
        ChatEngine.setPromptProfile = { backend.setPromptProfile(it) }
        ChatEngine.setEnableThinking = { backend.setEnableThinking(it) }
        ChatEngine.chat = { messages, maxTokens -> backend.chat(messages, maxTokens) }
        ChatEngine.chatStream = { messages, maxTokens, onToken ->
            backend.chatStream(messages, maxTokens, onToken)
        }
        ChatEngine.installed = { context -> LlmEngineLoader.isInstalled(context) }
        ChatEngine.ensureLoaded = { context -> LlmEngineLoader.ensureLoaded(context) }
        ChatEngine.status = { context -> LlmEngineLoader.status(context) }
        ChatEngine.download = { context, canceled, progress ->
            LlmEngineLoader.downloadAndInstall(context, canceled, progress)
        }
        ChatEngine.cancelDownload = { LlmEngineLoader.cancelActiveDownload() }
        ChatEngine.remove = { context -> LlmEngineLoader.remove(context) }
    }

    fun installToolCallLift() {
        LlmHost.liftToolCalls = { text -> OnDeviceToolCallParser.parse(text) }
    }

    fun installVision() {
        OnDeviceVision.decide = { model -> OnDeviceChatVision.matches(model) }
    }

    fun installUserSlots() {
        UserSlotModels.install()
    }
}
