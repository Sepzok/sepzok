package app.sepzok.plugin.assetlibrary

import android.content.Context
import android.util.Log
import app.sepzok.plugin.AssetKitBridge
import app.sepzok.plugin.AssetKitPackException
import org.json.JSONObject
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class AssetKitCore(
    appContext: Context,
) {
    private val context = appContext.applicationContext
    private val executor = Executors.newCachedThreadPool()
    private val downloadRunning = AtomicBoolean(false)
    private val downloadCanceled = AtomicBoolean(false)
    private val spec by lazy { WebglCorePackManifest.toSpec() }

    fun rpc(method: String, bodyJson: String?): String {
        return try {
            when (method) {
                "available" -> ok(availableBody())
                "download" -> {
                    startDownloadAsync()
                    ok(
                        JSONObject()
                            .put("started", true)
                            .put("packId", WebglCorePackManifest.PACK_ID),
                    )
                }
                "cancel" -> ok(cancelDownload())
                "remove" -> ok(removePack())
                else -> err(400, "未知方法：$method")
            }
        } catch (e: AssetKitPackException) {
            err(e.status, e.message ?: "立体游戏素材失败", e.code)
        } catch (e: Throwable) {
            Log.e(TAG, "assetKitRpc failed", e)
            err(500, "立体游戏素材异常，请稍后再试", "asset_kit_internal")
        }
    }

    fun shutdown() {
        cancelDownload()
        executor.shutdownNow()
    }

    private fun availableBody(): JSONObject {
        val installed = AssetKitBridge.isInstalled?.invoke(context.filesDir, spec) == true
        return JSONObject()
            .put("available", true)
            .put("installed", installed)
            .put("downloading", downloadRunning.get())
            .put("packId", WebglCorePackManifest.PACK_ID)
            .put("bytes", WebglCorePackManifest.BYTES)
    }

    private fun startDownloadAsync() {
        val download = AssetKitBridge.download
            ?: throw AssetKitPackException(501, "当前安装包没有立体游戏素材下载。", "shipping_cap")
        if (AssetKitBridge.isInstalled?.invoke(context.filesDir, spec) == true) {
            emitNative(
                JSONObject()
                    .put("event", "done")
                    .put("packId", WebglCorePackManifest.PACK_ID),
            )
            return
        }
        if (!downloadRunning.compareAndSet(false, true)) return
        downloadCanceled.set(false)
        executor.execute {
            try {
                download.run(
                    context.filesDir,
                    spec,
                    { downloadCanceled.get() },
                ) { received, total ->
                    emitNative(
                        JSONObject()
                            .put("event", "progress")
                            .put("packId", WebglCorePackManifest.PACK_ID)
                            .put("received", received)
                            .put("total", total),
                    )
                }
                emitNative(
                    JSONObject()
                        .put("event", "done")
                        .put("packId", WebglCorePackManifest.PACK_ID),
                )
            } catch (e: Throwable) {
                if (downloadCanceled.get() ||
                    e is java.io.InterruptedIOException ||
                    e.message == "Canceled"
                ) {
                    emitNative(
                        JSONObject()
                            .put("event", "error")
                            .put("packId", WebglCorePackManifest.PACK_ID)
                            .put("error", "已取消")
                            .put("code", "canceled"),
                    )
                } else {
                    Log.e(TAG, "asset kit download failed", e)
                    val code = (e as? AssetKitPackException)?.code ?: "ondevice_asset_kit"
                    emitNative(
                        JSONObject()
                            .put("event", "error")
                            .put("packId", WebglCorePackManifest.PACK_ID)
                            .put("error", e.message ?: "准备失败，请重试。")
                            .put("code", code),
                    )
                }
            } finally {
                downloadRunning.set(false)
                downloadCanceled.set(false)
            }
        }
    }

    private fun cancelDownload(): JSONObject {
        if (!downloadRunning.get()) {
            return JSONObject().put("canceled", false)
        }
        downloadCanceled.set(true)
        AssetKitBridge.cancel?.invoke(WebglCorePackManifest.PACK_ID)
        return JSONObject().put("canceled", true)
    }

    private fun removePack(): JSONObject {
        cancelDownload()
        val remove = AssetKitBridge.remove
            ?: throw AssetKitPackException(501, "当前安装包没有立体游戏素材下载。", "shipping_cap")
        remove(context.filesDir, spec)
        emitNative(availableBody().put("event", "status"))
        return JSONObject().put("removed", true).put("packId", WebglCorePackManifest.PACK_ID)
    }

    private fun emitNative(event: JSONObject) {
        try {
            AssetKitBridge.emit?.invoke(event.toString())
        } catch (e: Throwable) {
            Log.e(TAG, "emit failed", e)
        }
    }

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(status: Int, message: String, code: String? = null): String {
        val body = JSONObject().put("error", message)
        if (!code.isNullOrBlank()) body.put("code", code)
        return JSONObject().put("ok", false).put("status", status).put("body", body).toString()
    }

    companion object {
        private const val TAG = "AssetKitCore"
    }
}
