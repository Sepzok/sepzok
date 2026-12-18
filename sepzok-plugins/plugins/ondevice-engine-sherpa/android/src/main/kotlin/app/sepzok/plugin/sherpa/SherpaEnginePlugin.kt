package app.sepzok.plugin.sherpa

import app.sepzok.plugin.HostContext
import app.sepzok.plugin.SpeechEngine
import app.sepzok.plugin.SpeechPackInstall
import app.sepzok.runtime.speech.CosyVoiceMnnBackend
import app.sepzok.runtime.speech.CosyVoicePaths
import app.sepzok.runtime.speech.SherpaOnnxBackend
import app.sepzok.runtime.speech.SherpaPackPaths
import app.sepzok.runtime.speech.SpeechEngineLoader
import app.sepzok.runtime.speech.SpeechEngineManifest
import app.sepzok.runtime.speech.SpeechPackManifest
import java.io.File

object SherpaEnginePlugin {
    fun register(@Suppress("UNUSED_PARAMETER") host: HostContext) {
        SpeechEngine.minAvailMb = SpeechEngineManifest.MIN_AVAIL_MB
        SpeechEngine.installRelDir = "speech-engine/${SpeechEngineManifest.VERSION}"
        SpeechEngine.pack = { SpeechEngineManifest.toPack() }
        SpeechEngine.installed = { context -> SpeechEngineLoader.isInstalled(context) }
        SpeechEngine.ensureLoaded = { context -> SpeechEngineLoader.ensureLoaded(context) }
        SpeechEngine.status = { context -> SpeechEngineLoader.status(context) }
        SpeechEngine.download = { context, canceled, progress ->
            SpeechEngineLoader.downloadAndInstall(context, canceled, progress)
        }
        SpeechEngine.cancelDownload = { SpeechEngineLoader.cancelActiveDownload() }
        SpeechEngine.remove = { context -> SpeechEngineLoader.remove(context) }
        SpeechEngine.nativeBackend = { SherpaOnnxBackend() }
        SpeechEngine.instructBackend = { CosyVoiceMnnBackend() }
        SpeechEngine.packFilesPresent = { packId, dir -> archiveFilesPresent(packId, dir) }
        SpeechPackInstall.tokenFileNames = { SpeechPackManifest.tokenFileNames() }
    }

    private fun archiveFilesPresent(packId: String, dir: File): Boolean {
        val entry = SpeechPackManifest.find(packId) ?: return false
        return try {
            when (entry.nativeLayout) {
                "paraformer", "whisper", "sense-voice" -> SherpaPackPaths.resolveAsr(packId, dir)
                "piper", "kokoro", "zipvoice" -> SherpaPackPaths.resolveTts(packId, dir)
                "cosyvoice" -> {
                    CosyVoicePaths.resolve(dir, entry.nativeDirs)
                    CosyVoicePaths.resolveLib(dir, entry.nativeDirs)
                }
                else -> return false
            }
            true
        } catch (_: Throwable) {
            false
        }
    }
}
