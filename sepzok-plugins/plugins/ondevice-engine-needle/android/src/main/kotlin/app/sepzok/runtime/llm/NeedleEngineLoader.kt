package app.sepzok.runtime.llm

import android.content.Context
import android.os.Build
import android.util.Log
import app.sepzok.plugin.ToolModelBridge
import java.io.File
import org.json.JSONObject

/** Dynamically loads zaoget_needle after the host installer writes the so. */
object NeedleEngineLoader {
    private const val TAG = "NeedleEngineLoader"

    @Volatile
    private var loaded = false

    fun isInstalled(context: Context): Boolean =
        NeedleEngineManifest.isInstalledIn(NeedleEngineManifest.installRoot(context))

    fun isLoaded(): Boolean = loaded

    fun status(context: Context): JSONObject {
        val abi = Build.SUPPORTED_ABIS.firstOrNull().orEmpty()
        val arm64 = abi.contains("arm64", ignoreCase = true)
        val allowed = ToolModelBridge.capOn?.invoke("ondevice.needle") == true
        return JSONObject()
            .put("linked", loaded)
            .put("installed", isInstalled(context))
            .put("version", NeedleEngineManifest.VERSION)
            .put("abi", abi)
            .put("available", allowed && arm64)
            .put("bytes", NeedleEngineManifest.BYTES)
    }

    @Synchronized
    fun ensureLoaded(context: Context) {
        if (loaded) return
        val app = context.applicationContext
        if (!isInstalled(app)) {
            throw LlmOnDeviceException(
                404,
                "还没有动作模型引擎",
                "needle_native_not_installed",
            )
        }
        loadNativeLibs(NeedleEngineManifest.libDir(app))
        loaded = true
    }

    fun downloadAndInstall(
        context: Context,
        isCanceled: () -> Boolean = { false },
        onProgress: (received: Long, total: Long) -> Unit,
    ) {
        if (ToolModelBridge.modelDownload?.invoke() != true) {
            throw LlmOnDeviceException(403, "当前安装包不能下载动作模型引擎", "play_store")
        }
        val app = context.applicationContext
        if (!Build.SUPPORTED_ABIS.any { it.contains("arm64", ignoreCase = true) }) {
            throw LlmOnDeviceException(501, "这台手机不支持动作模型引擎", "unsupported_abi")
        }
        val download =
            ToolModelBridge.downloadPack
                ?: throw LlmOnDeviceException(403, "当前安装包不能下载动作模型引擎", "play_store")
        try {
            download.run(app.filesDir, NeedleEngineManifest.toPack(), isCanceled, onProgress)
        } catch (e: LlmOnDeviceException) {
            throw LlmOnDeviceException(
                e.status,
                when (e.code) {
                    "sha256_mismatch" -> "动作模型引擎校验失败，请再试。"
                    "bad_archive" -> "动作模型引擎包不完整"
                    else -> e.message ?: "动作模型引擎下载失败，请再试。"
                },
                e.code,
                e.detail,
            )
        }
        synchronized(this) { loaded = false }
        ensureLoaded(app)
    }

    fun cancelActiveDownload() {
        ToolModelBridge.cancelPack?.invoke(NeedleEngineManifest.PACK_ID)
    }

    @Synchronized
    fun remove(context: Context) {
        loaded = false
        val remove = ToolModelBridge.removePack ?: return
        remove(context.applicationContext.filesDir, NeedleEngineManifest.toPack())
    }

    private fun loadNativeLibs(libDir: File) {
        val file =
            NeedleEngineManifest.resolveLibFile(libDir)
                ?: throw LlmOnDeviceException(500, "动作模型引擎文件缺失", "needle_native_missing")
        try {
            System.load(file.absolutePath)
        } catch (e: UnsatisfiedLinkError) {
            Log.e(TAG, "System.load failed for ${file.name}", e)
            throw LlmOnDeviceException(
                501,
                "动作模型引擎加载失败，请重新下载",
                "needle_native_load_failed",
                e.message,
            )
        }
    }
}
