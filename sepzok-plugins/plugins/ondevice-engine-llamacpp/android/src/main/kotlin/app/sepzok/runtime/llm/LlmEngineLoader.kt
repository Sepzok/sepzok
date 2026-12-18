package app.sepzok.runtime.llm

import android.content.Context
import android.os.Build
import android.util.Log
import app.sepzok.plugin.ToolModelBridge
import java.io.File
import org.json.JSONObject

/** Dynamically loads zaoget_llm after the host installer writes the so. */
object LlmEngineLoader {
    private const val TAG = "LlmEngineLoader"

    @Volatile
    private var loaded = false

    fun isInstalled(context: Context): Boolean =
        LlmEngineManifest.isInstalledIn(LlmEngineManifest.installRoot(context))

    fun isLoaded(): Boolean = loaded

    fun status(context: Context): JSONObject {
        val abi = Build.SUPPORTED_ABIS.firstOrNull().orEmpty()
        val arm64 = abi.contains("arm64", ignoreCase = true)
        val allowed = ToolModelBridge.capOn?.invoke("ondevice.llm") == true
        return JSONObject()
            .put("linked", loaded)
            .put("installed", isInstalled(context))
            .put("version", LlmEngineManifest.VERSION)
            .put("abi", abi)
            .put("available", allowed && arm64)
            .put("bytes", LlmEngineManifest.BYTES)
    }

    @Synchronized
    fun ensureLoaded(context: Context) {
        if (loaded) return
        val app = context.applicationContext
        if (!isInstalled(app)) {
            throw LlmOnDeviceException(
                404,
                "还没有对话引擎",
                "llm_native_not_installed",
            )
        }
        loadNativeLibs(LlmEngineManifest.libDir(app))
        loaded = true
    }

    fun downloadAndInstall(
        context: Context,
        isCanceled: () -> Boolean = { false },
        onProgress: (received: Long, total: Long) -> Unit,
    ) {
        if (ToolModelBridge.modelDownload?.invoke() != true) {
            throw LlmOnDeviceException(403, "当前安装包不能下载设备内模型引擎", "shipping_cap")
        }
        val app = context.applicationContext
        if (!Build.SUPPORTED_ABIS.any { it.contains("arm64", ignoreCase = true) }) {
            throw LlmOnDeviceException(501, "这台手机不支持设备内模型引擎", "unsupported_abi")
        }
        val download =
            ToolModelBridge.downloadPack
                ?: throw LlmOnDeviceException(403, "当前安装包不能下载设备内模型引擎", "shipping_cap")
        try {
            download.run(app.filesDir, LlmEngineManifest.toPack(), isCanceled, onProgress)
        } catch (e: LlmOnDeviceException) {
            throw LlmOnDeviceException(
                e.status,
                when (e.code) {
                    "sha256_mismatch" -> "对话引擎校验失败，请再试。"
                    "bad_archive" -> "对话引擎包不完整"
                    else -> e.message ?: "对话引擎下载失败，请再试。"
                },
                e.code,
                e.detail,
            )
        }
        synchronized(this) { loaded = false }
        ensureLoaded(app)
    }

    fun cancelActiveDownload() {
        ToolModelBridge.cancelPack?.invoke(LlmEngineManifest.PACK_ID)
    }

    @Synchronized
    fun remove(context: Context) {
        loaded = false
        val remove = ToolModelBridge.removePack ?: return
        remove(context.applicationContext.filesDir, LlmEngineManifest.toPack())
    }

    private fun loadNativeLibs(libDir: File) {
        val file =
            LlmEngineManifest.resolveLibFile(libDir)
                ?: throw LlmOnDeviceException(500, "对话引擎文件缺失", "llm_native_missing")
        try {
            System.load(file.absolutePath)
        } catch (e: UnsatisfiedLinkError) {
            Log.e(TAG, "System.load failed for ${file.name}", e)
            throw LlmOnDeviceException(
                501,
                "对话引擎加载失败，请重新下载",
                "llm_native_load_failed",
                e.message,
            )
        }
    }
}
