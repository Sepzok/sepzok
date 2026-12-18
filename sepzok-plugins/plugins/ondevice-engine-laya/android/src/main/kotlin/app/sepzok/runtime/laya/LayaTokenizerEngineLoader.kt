package app.sepzok.runtime.laya

import android.content.Context
import android.os.Build
import android.util.Log
import app.sepzok.plugin.ModelPackBridge
import app.sepzok.plugin.ToolModelBridge
import app.sepzok.runtime.ondevice.OnDevicePackException
import java.io.File

/** Loads DJL `libdjl_tokenizer.so` after pack install. */
object LayaTokenizerEngineLoader {
    private const val TAG = "LayaTokEngine"

    @Volatile
    private var loaded = false

    fun isInstalled(context: Context): Boolean =
        LayaTokenizerEngineManifest.isInstalledIn(LayaTokenizerEngineManifest.installRoot(context))

    fun isLoaded(): Boolean = loaded

    @Synchronized
    fun ensureLoaded(context: Context) {
        if (loaded) return
        val app = context.applicationContext
        if (!isInstalled(app)) {
            throw LayaOnDeviceException(404, "还没有决策分词引擎", "laya_tokenizer_not_installed")
        }
        val so = File(LayaTokenizerEngineManifest.libDir(app), LayaTokenizerEngineManifest.LIB_NAME)
        if (!so.isFile) {
            throw LayaOnDeviceException(500, "决策分词引擎文件缺失", "laya_tokenizer_missing")
        }
        try {
            System.load(so.absolutePath)
        } catch (e: UnsatisfiedLinkError) {
            Log.e(TAG, "System.load djl_tokenizer failed", e)
            throw LayaOnDeviceException(501, "决策分词引擎没准备好", "laya_tokenizer_load_failed")
        }
        loaded = true
    }

    fun downloadAndInstall(
        context: Context,
        isCanceled: () -> Boolean = { false },
        onProgress: (received: Long, total: Long) -> Unit,
    ) {
        if (ToolModelBridge.modelDownload?.invoke() != true) {
            throw LayaOnDeviceException(403, "当前安装包不能下载决策分词引擎", "play_store")
        }
        val app = context.applicationContext
        if (!Build.SUPPORTED_ABIS.any { it.contains("arm64", ignoreCase = true) }) {
            throw LayaOnDeviceException(501, "这台手机不支持决策分词引擎", "unsupported_abi")
        }
        try {
            ModelPackBridge.downloadAndInstall(
                app.filesDir,
                LayaTokenizerEngineManifest.toSpec(),
                isCanceled,
                onProgress,
            )
        } catch (e: OnDevicePackException) {
            throw LayaOnDeviceException(
                e.status,
                when (e.code) {
                    "sha256_mismatch" -> "决策分词引擎校验失败，请再试。"
                    "bad_archive" -> "决策分词引擎包不完整"
                    else -> e.message ?: "决策分词引擎下载失败，请再试。"
                },
                e.code,
            )
        }
        synchronized(this) { loaded = false }
        ensureLoaded(app)
    }

    fun cancelActiveDownload() {
        ModelPackBridge.cancel(LayaTokenizerEngineManifest.PACK_ID)
    }

    @Synchronized
    fun remove(context: Context) {
        loaded = false
        ModelPackBridge.remove(
            context.applicationContext.filesDir,
            LayaTokenizerEngineManifest.toSpec(),
        )
    }
}
