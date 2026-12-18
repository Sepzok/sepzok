package app.sepzok.plugin

import android.content.Context
import app.sepzok.runtime.speech.SpeechBackend
import app.sepzok.runtime.speech.SpeechOnDeviceException
import java.io.File
import org.json.JSONObject

/**
 * Speech engine. A missing callback means this build has no speech-engine plugin.
 * The host installs download, import, and capability checks. The plugin owns sherpa.
 */
object SpeechEngine {
    const val PACK_ID = "speech-engine-ondevice"

    var minAvailMb: Long = 120L
    var installRelDir: String? = null
    var pack: (() -> ToolEnginePack)? = null
    var tryImportPack: ((Context, (Long, Long) -> Unit) -> Boolean)? = null
    var installed: ((Context) -> Boolean)? = null
    var ensureLoaded: ((Context) -> Unit)? = null
    var status: ((Context) -> JSONObject)? = null
    var download: ((Context, () -> Boolean, (Long, Long) -> Unit) -> Unit)? = null
    var cancelDownload: (() -> Unit)? = null
    var remove: ((Context) -> Unit)? = null
    var nativeBackend: (() -> SpeechBackend)? = null
    var instructBackend: (() -> SpeechBackend)? = null
    var packFilesPresent: ((String, File) -> Boolean)? = null

    fun isInstalled(context: Context): Boolean = installed?.invoke(context) == true

    fun ensureReady(context: Context) {
        val fn = ensureLoaded ?: throw absent()
        fn(context)
    }

    fun statusJson(context: Context): JSONObject =
        status?.invoke(context)
            ?: JSONObject()
                .put("linked", false)
                .put("installed", false)
                .put("version", "")
                .put("abi", "")
                .put("available", false)
                .put("bytes", 0)

    fun importPack(context: Context, onProgress: (Long, Long) -> Unit): Boolean =
        tryImportPack?.invoke(context, onProgress) == true

    fun downloadEngine(
        context: Context,
        isCanceled: () -> Boolean,
        onProgress: (Long, Long) -> Unit,
    ) {
        if (ToolModelBridge.modelDownload?.invoke() != true) throw storeBlocked()
        val fn = download ?: throw absent()
        fn(context, isCanceled, onProgress)
    }

    fun cancelEngine() {
        cancelDownload?.invoke()
    }

    fun removeEngine(context: Context) {
        remove?.invoke(context)
    }

    fun openNative(): SpeechBackend? = nativeBackend?.invoke()

    fun openInstruct(): SpeechBackend? = instructBackend?.invoke()

    fun filesPresent(packId: String, dir: File): Boolean =
        packFilesPresent?.invoke(packId, dir) == true

    fun resetForTests() {
        minAvailMb = 120L
        installRelDir = null
        pack = null
        tryImportPack = null
        installed = null
        ensureLoaded = null
        status = null
        download = null
        cancelDownload = null
        remove = null
        nativeBackend = null
        instructBackend = null
        packFilesPresent = null
    }

    private fun absent(): SpeechOnDeviceException =
        SpeechOnDeviceException(404, "还没有语音引擎", "engine_not_installed")

    private fun storeBlocked(): SpeechOnDeviceException =
        SpeechOnDeviceException(403, "当前安装包不能下载本机语音引擎", "play_store")
}
