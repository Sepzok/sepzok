package app.sepzok.runtime.speech

import android.content.Context
import android.os.Build
import android.util.Log
import app.sepzok.plugin.ToolModelBridge
import app.sepzok.runtime.llm.LlmOnDeviceException
import java.io.File
import org.json.JSONObject

/** Dynamically loads sherpa-onnx arm64 native libs after the host installer writes them. */
object SpeechEngineLoader {
    private const val TAG = "SpeechEngineLoader"

    @Volatile
    private var loaded = false

    fun isInstalled(context: Context): Boolean =
        SpeechEngineManifest.isInstalledIn(SpeechEngineManifest.installRoot(context.applicationContext))

    fun isLoaded(): Boolean = loaded

    fun status(context: Context): JSONObject {
        val abi = Build.SUPPORTED_ABIS.firstOrNull().orEmpty()
        val arm64 = abi.contains("arm64", ignoreCase = true)
        val allowed = ToolModelBridge.capOn?.invoke("ondevice.speech") == true
        return JSONObject()
            .put("linked", loaded)
            .put("installed", isInstalled(context))
            .put("version", SpeechEngineManifest.VERSION)
            .put("abi", abi)
            .put("available", allowed && arm64)
            .put("bytes", SpeechEngineManifest.BYTES)
    }

    @Synchronized
    fun ensureLoaded(context: Context) {
        if (loaded) return
        val app = context.applicationContext
        if (!isInstalled(app)) {
            throw SpeechOnDeviceException(
                404,
                "还没有语音引擎",
                "engine_not_installed",
            )
        }
        loadNativeLibs(SpeechEngineManifest.libDir(app))
        prewarmSherpaClasses()
        loaded = true
        SpeechAsrLog.step("speech engine loaded version=${SpeechEngineManifest.VERSION}")
    }

    fun downloadAndInstall(
        context: Context,
        isCanceled: () -> Boolean = { false },
        onProgress: (received: Long, total: Long) -> Unit,
    ) {
        if (ToolModelBridge.modelDownload?.invoke() != true) {
            throw SpeechOnDeviceException(403, "当前安装包不能下载本机语音引擎", "play_store")
        }
        val app = context.applicationContext
        if (!Build.SUPPORTED_ABIS.any { it.contains("arm64", ignoreCase = true) }) {
            throw SpeechOnDeviceException(501, "这台手机不支持本机语音引擎", "unsupported_abi")
        }
        val download =
            ToolModelBridge.downloadPack
                ?: throw SpeechOnDeviceException(403, "当前安装包不能下载本机语音引擎", "play_store")
        try {
            download.run(app.filesDir, SpeechEngineManifest.toPack(), isCanceled, onProgress)
        } catch (e: LlmOnDeviceException) {
            throw SpeechOnDeviceException(
                e.status,
                when (e.code) {
                    "sha256_mismatch" -> "语音引擎校验失败，请再试。"
                    "bad_archive" -> "语音引擎包不完整"
                    else -> e.message ?: "语音引擎下载失败，请再试。"
                },
                e.code,
                e.detail,
            )
        }
        synchronized(this) { loaded = false }
        ensureLoaded(app)
    }

    fun cancelActiveDownload() {
        ToolModelBridge.cancelPack?.invoke(SpeechEngineManifest.PACK_ID)
    }

    @Synchronized
    fun remove(context: Context) {
        loaded = false
        val remove = ToolModelBridge.removePack ?: return
        remove(context.applicationContext.filesDir, SpeechEngineManifest.toPack())
    }

    private fun loadNativeLibs(libDir: File) {
        SpeechAsrLog.step("engine loadNativeLibs dir=${libDir.absolutePath}")
        for (name in SpeechEngineManifest.LIB_NAMES) {
            val file = File(libDir, name)
            if (!file.isFile) {
                throw SpeechOnDeviceException(500, "语音引擎文件缺失", "engine_missing")
            }
            try {
                SpeechAsrLog.step("engine System.load ${file.name} (${file.length()} B)")
                System.load(file.absolutePath)
            } catch (e: UnsatisfiedLinkError) {
                Log.e(TAG, "System.load failed for ${file.name}", e)
                SpeechAsrLog.error("engine System.load failed ${file.name}", e)
                throw SpeechOnDeviceException(
                    501,
                    "语音引擎加载失败，请重新下载",
                    "engine_load_failed",
                    e.message,
                )
            }
        }
        probeSherpaJni()
    }

    private fun prewarmSherpaClasses() {
        val classes =
            arrayOf(
                "com.k2fsa.sherpa.onnx.WaveReader",
                "com.k2fsa.sherpa.onnx.OfflineRecognizer",
                "com.k2fsa.sherpa.onnx.OfflineStream",
            )
        for (name in classes) {
            try {
                Class.forName(name)
                SpeechAsrLog.step("engine prewarm ok $name")
            } catch (e: Throwable) {
                SpeechAsrLog.error("engine prewarm failed $name", e)
                throw SpeechOnDeviceException(
                    501,
                    "语音引擎初始化失败，请重新下载",
                    "engine_prewarm_failed",
                )
            }
        }
    }

    private fun probeSherpaJni() {
        try {
            System.loadLibrary("sherpa-onnx-jni")
        } catch (e: UnsatisfiedLinkError) {
            Log.d(TAG, "loadLibrary noop or already loaded: ${e.message}")
        }
    }
}
