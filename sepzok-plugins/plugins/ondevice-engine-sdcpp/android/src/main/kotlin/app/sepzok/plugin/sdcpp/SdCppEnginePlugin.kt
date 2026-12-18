package app.sepzok.plugin.sdcpp

import app.sepzok.plugin.HostContext
import app.sepzok.plugin.ImageEngine
import app.sepzok.runtime.image.ImageEngineLoader
import app.sepzok.runtime.image.ImageEngineManifest
import app.sepzok.runtime.image.SdCppBackend

object SdCppEnginePlugin {
    fun register(@Suppress("UNUSED_PARAMETER") host: HostContext) {
        val backend = SdCppBackend()
        ImageEngine.minAvailMb = ImageEngineManifest.MIN_AVAIL_MB
        ImageEngine.installRelDir = "image-engine/${ImageEngineManifest.VERSION}"
        ImageEngine.pack = { ImageEngineManifest.toPack() }
        ImageEngine.installed = { context -> ImageEngineLoader.isInstalled(context) }
        ImageEngine.linked = { context -> ImageEngineLoader.engineLinked(context) }
        ImageEngine.ensureLoaded = { context -> ImageEngineLoader.ensureLoaded(context) }
        ImageEngine.status = { context -> ImageEngineLoader.status(context) }
        ImageEngine.download = { context, canceled, progress ->
            ImageEngineLoader.downloadAndInstall(context, canceled, progress)
        }
        ImageEngine.cancelDownload = { ImageEngineLoader.cancelActiveDownload() }
        ImageEngine.remove = { context -> ImageEngineLoader.remove(context) }
        ImageEngine.available = { backend.available() }
        ImageEngine.load = { path, threads -> backend.load(path, threads) }
        ImageEngine.unload = { backend.unload() }
        ImageEngine.render = { prompt, negative, width, height, steps, cfg, seed, onPreview ->
            backend.generate(prompt, negative, width, height, steps, cfg, seed, onPreview)
        }
    }
}
