package app.sepzok.plugin.needle

import app.sepzok.plugin.HostContext
import app.sepzok.plugin.ToolModelBridge
import app.sepzok.runtime.llm.NeedleBackend
import app.sepzok.runtime.llm.NeedleEngineLoader
import app.sepzok.runtime.llm.NeedleEngineManifest

object NeedleEnginePlugin {
    fun register(@Suppress("UNUSED_PARAMETER") host: HostContext) {
        val backend = NeedleBackend()
        ToolModelBridge.installRelDir = "needle-engine/${NeedleEngineManifest.VERSION}"
        ToolModelBridge.pack = { NeedleEngineManifest.toPack() }
        ToolModelBridge.engineLinked = { backend.engineLinked() }
        ToolModelBridge.available = { backend.available() }
        ToolModelBridge.load = { path, tools -> backend.load(path, tools) }
        ToolModelBridge.complete = { input, tools, maxTokens -> backend.complete(input, tools, maxTokens) }
        ToolModelBridge.reset = { backend.reset() }
        ToolModelBridge.unload = { backend.unload() }
        ToolModelBridge.installed = { context -> NeedleEngineLoader.isInstalled(context) }
        ToolModelBridge.ensureLoaded = { context -> NeedleEngineLoader.ensureLoaded(context) }
        ToolModelBridge.status = { context -> NeedleEngineLoader.status(context) }
        ToolModelBridge.download = { context, canceled, progress ->
            NeedleEngineLoader.downloadAndInstall(context, canceled, progress)
        }
        ToolModelBridge.cancelDownload = { NeedleEngineLoader.cancelActiveDownload() }
        ToolModelBridge.remove = { context -> NeedleEngineLoader.remove(context) }
    }
}
