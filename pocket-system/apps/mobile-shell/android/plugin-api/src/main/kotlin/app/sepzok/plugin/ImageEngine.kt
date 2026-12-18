package app.sepzok.plugin

import android.content.Context
import app.sepzok.runtime.image.ImageOnDeviceException
import org.json.JSONObject

/**
 * Image engine. A missing callback means this build has no image-engine plugin.
 * The host installs download, import, and capability checks. The plugin owns stable-diffusion.cpp.
 */
object ImageEngine {
    const val PACK_ID = "image-engine-ondevice"

    var minAvailMb: Long = 80L
    var installRelDir: String? = null
    var pack: (() -> ToolEnginePack)? = null
    var tryImportPack: ((Context, (Long, Long) -> Unit) -> Boolean)? = null
    var installed: ((Context) -> Boolean)? = null
    var linked: ((Context) -> Boolean)? = null
    var ensureLoaded: ((Context) -> Unit)? = null
    var status: ((Context) -> JSONObject)? = null
    var download: ((Context, () -> Boolean, (Long, Long) -> Unit) -> Unit)? = null
    var cancelDownload: (() -> Unit)? = null
    var remove: ((Context) -> Unit)? = null
    var available: (() -> Boolean)? = null
    var load: ((String, Int) -> Unit)? = null
    var unload: (() -> Unit)? = null
    var render: (
        (
            String,
            String,
            Int,
            Int,
            Int,
            Float,
            Long,
            ((Int, Int, String) -> Unit)?,
        ) -> Pair<String, Long>
    )? = null

    fun isInstalled(context: Context): Boolean = installed?.invoke(context) == true

    fun isLinked(context: Context): Boolean = linked?.invoke(context) == true

    fun isAvailable(): Boolean = available?.invoke() == true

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

    fun unloadModel() {
        unload?.invoke()
    }

    fun loadModel(path: String, threads: Int) {
        val fn = load ?: throw absent()
        fn(path, threads)
    }

    fun generate(
        prompt: String,
        negativePrompt: String,
        width: Int,
        height: Int,
        steps: Int,
        cfg: Float,
        seed: Long,
        onPreview: ((Int, Int, String) -> Unit)?,
    ): Pair<String, Long> {
        val fn = render ?: throw absent()
        return fn(prompt, negativePrompt, width, height, steps, cfg, seed, onPreview)
    }

    fun resetForTests() {
        minAvailMb = 80L
        installRelDir = null
        pack = null
        tryImportPack = null
        installed = null
        linked = null
        ensureLoaded = null
        status = null
        download = null
        cancelDownload = null
        remove = null
        available = null
        load = null
        unload = null
        render = null
    }

    private fun absent(): ImageOnDeviceException =
        ImageOnDeviceException(404, "还没有出图引擎", "img_native_not_installed")

    private fun storeBlocked(): ImageOnDeviceException =
        ImageOnDeviceException(403, "当前安装包不能下载本机出图引擎", "play_store")
}
