package app.sepzok.runtime.ocr

import android.content.Context
import android.os.Build
import android.util.Log
import app.sepzok.plugin.ToolModelBridge
import app.sepzok.runtime.llm.LlmOnDeviceException
import java.io.File
import org.json.JSONObject

/** Dynamically loads ONNX Runtime after the host installer writes the so. */
object OcrEngineLoader {
    private const val TAG = "OcrEngineLoader"

    @Volatile
    private var loaded = false

    fun isInstalled(context: Context): Boolean =
        OcrEngineManifest.isInstalledIn(OcrEngineManifest.installRoot(context))

    fun isLoaded(): Boolean = loaded

    fun engineLinked(context: Context): Boolean = isInstalled(context) && loaded

    fun status(context: Context): JSONObject {
        val abi = Build.SUPPORTED_ABIS.firstOrNull().orEmpty()
        val arm64 = abi.contains("arm64", ignoreCase = true)
        val allowed = ToolModelBridge.capOn?.invoke("ondevice.ocr") == true
        return JSONObject()
            .put("linked", loaded)
            .put("installed", isInstalled(context))
            .put("version", OcrEngineManifest.VERSION)
            .put("abi", abi)
            .put("available", allowed && arm64)
            .put("bytes", OcrEngineManifest.BYTES)
    }

    @Synchronized
    fun ensureLoaded(context: Context) {
        if (loaded) return
        val app = context.applicationContext
        if (!isInstalled(app)) {
            throw OcrOnDeviceException(404, "还没有识字引擎", "ocr_native_not_installed")
        }
        val libDir = OcrEngineManifest.libDir(app)
        OcrOrtSonameIsolator.isolate(libDir)
        loadNativeLibs(libDir)
        OcrOrtJavaInit.prepareAfterNativeLoad()
        loaded = true
    }

    fun downloadAndInstall(
        context: Context,
        isCanceled: () -> Boolean = { false },
        onProgress: (received: Long, total: Long) -> Unit,
    ) {
        if (ToolModelBridge.modelDownload?.invoke() != true) {
            throw OcrOnDeviceException(403, "当前安装包不能下载本机识字引擎", "play_store")
        }
        val app = context.applicationContext
        if (!Build.SUPPORTED_ABIS.any { it.contains("arm64", ignoreCase = true) }) {
            throw OcrOnDeviceException(501, "这台手机不支持本机识字引擎", "unsupported_abi")
        }
        val download =
            ToolModelBridge.downloadPack
                ?: throw OcrOnDeviceException(403, "当前安装包不能下载本机识字引擎", "play_store")
        try {
            download.run(app.filesDir, OcrEngineManifest.toPack(), isCanceled, onProgress)
        } catch (e: LlmOnDeviceException) {
            throw OcrOnDeviceException(
                e.status,
                when (e.code) {
                    "sha256_mismatch" -> "识字引擎校验失败，请再试。"
                    "bad_archive" -> "识字引擎包不完整"
                    else -> e.message ?: "识字引擎下载失败，请再试。"
                },
                e.code,
                e.detail,
            )
        }
        synchronized(this) { loaded = false }
        ensureLoaded(app)
    }

    fun cancelActiveDownload() {
        ToolModelBridge.cancelPack?.invoke(OcrEngineManifest.PACK_ID)
    }

    @Synchronized
    fun remove(context: Context) {
        loaded = false
        val remove = ToolModelBridge.removePack ?: return
        remove(context.applicationContext.filesDir, OcrEngineManifest.toPack())
    }

    private fun loadNativeLibs(libDir: File) {
        for (name in OcrEngineManifest.LIB_NAMES) {
            val file = File(libDir, name)
            if (!file.isFile) {
                throw OcrOnDeviceException(500, "识字引擎文件缺失", "ocr_native_missing")
            }
            try {
                System.load(file.absolutePath)
            } catch (e: UnsatisfiedLinkError) {
                Log.e(TAG, "System.load failed for ${file.name}", e)
                throw OcrOnDeviceException(
                    501,
                    "识字引擎加载失败，请重新下载",
                    "ocr_native_load_failed",
                    e.message,
                )
            }
        }
    }
}
