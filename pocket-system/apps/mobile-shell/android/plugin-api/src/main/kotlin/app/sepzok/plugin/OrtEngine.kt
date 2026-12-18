package app.sepzok.plugin

import android.content.Context
import app.sepzok.runtime.ocr.OcrOnDeviceException
import org.json.JSONObject

/**
 * ONNX Runtime engine. A missing callback means this build has no runtime plugin.
 * The host installs download and capability checks. The plugin owns the native libraries.
 */
object OrtEngine {
    const val PACK_ID = "ocr-engine-ondevice"

    var minAvailMb: Long = 80L
    var installRelDir: String? = null
    var pack: (() -> ToolEnginePack)? = null
    var installed: ((Context) -> Boolean)? = null
    var linked: ((Context) -> Boolean)? = null
    var ensureLoaded: ((Context) -> Unit)? = null
    var status: ((Context) -> JSONObject)? = null
    var download: ((Context, () -> Boolean, (Long, Long) -> Unit) -> Unit)? = null
    var cancelDownload: (() -> Unit)? = null
    var remove: ((Context) -> Unit)? = null

    fun isInstalled(context: Context): Boolean = installed?.invoke(context) == true

    fun isLinked(context: Context): Boolean = linked?.invoke(context) == true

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

    fun resetForTests() {
        minAvailMb = 80L
        installRelDir = null
        pack = null
        installed = null
        linked = null
        ensureLoaded = null
        status = null
        download = null
        cancelDownload = null
        remove = null
    }

    private fun absent(): OcrOnDeviceException =
        OcrOnDeviceException(404, "还没有识字引擎", "ocr_native_not_installed")

    private fun storeBlocked(): OcrOnDeviceException =
        OcrOnDeviceException(403, "当前安装包不能下载本机识字引擎", "play_store")
}
