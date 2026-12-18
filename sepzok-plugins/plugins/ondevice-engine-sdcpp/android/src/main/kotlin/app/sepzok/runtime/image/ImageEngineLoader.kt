package app.sepzok.runtime.image

import android.content.Context
import android.os.Build
import android.util.Log
import app.sepzok.plugin.ToolModelBridge
import app.sepzok.runtime.llm.LlmOnDeviceException
import java.io.File
import org.json.JSONObject

/** Dynamically loads the image engine after the host installer writes the so. */
object ImageEngineLoader {
    private const val TAG = "ImageEngineLoader"

    @Volatile
    private var loaded = false

    fun isInstalled(context: Context): Boolean =
        ImageEngineManifest.isInstalledIn(ImageEngineManifest.installRoot(context))

    fun isLoaded(): Boolean = loaded

    fun engineLinked(context: Context): Boolean = isInstalled(context) && loaded

    fun status(context: Context): JSONObject {
        val abi = Build.SUPPORTED_ABIS.firstOrNull().orEmpty()
        val arm64 = abi.contains("arm64", ignoreCase = true)
        val allowed = ToolModelBridge.capOn?.invoke("ondevice.image") == true
        return JSONObject()
            .put("linked", loaded)
            .put("installed", isInstalled(context))
            .put("version", ImageEngineManifest.VERSION)
            .put("abi", abi)
            .put("available", allowed && arm64)
            .put("bytes", ImageEngineManifest.BYTES)
    }

    @Synchronized
    fun ensureLoaded(context: Context) {
        if (loaded) return
        val app = context.applicationContext
        if (!isInstalled(app)) {
            throw ImageOnDeviceException(
                404,
                "还没有出图引擎",
                "img_native_not_installed",
            )
        }
        loadNativeLibs(ImageEngineManifest.libDir(app))
        loaded = true
    }

    fun downloadAndInstall(
        context: Context,
        isCanceled: () -> Boolean = { false },
        onProgress: (received: Long, total: Long) -> Unit,
    ) {
        if (ToolModelBridge.modelDownload?.invoke() != true) {
            throw ImageOnDeviceException(403, "当前安装包不能下载本机出图引擎", "play_store")
        }
        val app = context.applicationContext
        if (!Build.SUPPORTED_ABIS.any { it.contains("arm64", ignoreCase = true) }) {
            throw ImageOnDeviceException(501, "这台手机不支持本机出图引擎", "unsupported_abi")
        }
        val download =
            ToolModelBridge.downloadPack
                ?: throw ImageOnDeviceException(403, "当前安装包不能下载本机出图引擎", "play_store")
        try {
            download.run(app.filesDir, ImageEngineManifest.toPack(), isCanceled, onProgress)
        } catch (e: LlmOnDeviceException) {
            throw ImageOnDeviceException(
                e.status,
                when (e.code) {
                    "sha256_mismatch" -> "出图引擎校验失败，请再试。"
                    "bad_archive" -> "出图引擎包不完整"
                    else -> e.message ?: "出图引擎下载失败，请再试。"
                },
                e.code,
                e.detail,
            )
        }
        synchronized(this) { loaded = false }
        ensureLoaded(app)
    }

    fun cancelActiveDownload() {
        ToolModelBridge.cancelPack?.invoke(ImageEngineManifest.PACK_ID)
    }

    @Synchronized
    fun remove(context: Context) {
        loaded = false
        val remove = ToolModelBridge.removePack ?: return
        remove(context.applicationContext.filesDir, ImageEngineManifest.toPack())
    }

    private fun loadNativeLibs(libDir: File) {
        val file =
            ImageEngineManifest.resolveLibFile(libDir)
                ?: throw ImageOnDeviceException(500, "出图引擎文件缺失", "img_native_missing")
        try {
            System.load(file.absolutePath)
        } catch (e: UnsatisfiedLinkError) {
            Log.e(TAG, "System.load failed for ${file.name}", e)
            throw ImageOnDeviceException(
                501,
                "出图引擎加载失败，请重新下载",
                "img_native_load_failed",
                e.message,
            )
        }
    }
}
