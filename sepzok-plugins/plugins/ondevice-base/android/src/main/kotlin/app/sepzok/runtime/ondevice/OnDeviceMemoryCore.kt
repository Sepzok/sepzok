package app.sepzok.runtime.ondevice

import android.app.ActivityManager
import android.content.ComponentCallbacks2
import android.content.Context
import app.sepzok.plugin.ImageRuntimeBridge
import app.sepzok.plugin.LlmRuntimeBridge
import app.sepzok.plugin.MemoryHost
import app.sepzok.plugin.MemoryRuntime
import app.sepzok.plugin.OnDeviceMemoryPrefs
import app.sepzok.plugin.SpeechRuntimeBridge
import org.json.JSONObject

/**
 * Coordinates on-device LLM + speech + image RAM: policy sync, status, manual
 * release, and automatic release on background / low memory.
 */
class OnDeviceMemoryCore(appContext: Context) : MemoryRuntime {
    private val context = appContext.applicationContext
    private val prefs =
        context.getSharedPreferences(OnDeviceMemoryPrefs.NAME, Context.MODE_PRIVATE)
    private val llm get() = LlmRuntimeBridge.runtime
    private val speech get() = SpeechRuntimeBridge.runtime
    private val image get() = ImageRuntimeBridge.runtime

    override fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "syncPolicy" -> ok(syncPolicy(body))
                "status" -> ok(statusBody())
                "release" -> ok(release(body))
                "recentLogs" -> ok(JSONObject().put("logs", OnDeviceRuntimeLog.snapshot()))
                "clearLogs" -> {
                    OnDeviceRuntimeLog.clear()
                    ok(JSONObject().put("cleared", true))
                }
                else -> err(400, "未知内存管理方法：$method")
            }
        } catch (e: Throwable) {
            err(500, e.message ?: "内存管理异常，请稍后再试")
        }
    }

    fun lazyLoadLlmEnabled(): Boolean = prefs.getBoolean(OnDeviceMemoryPrefs.LAZY_LOAD_LLM, true)

    override fun onAppBackgrounded() {
        if (!prefs.getBoolean(KEY_AUTO_UNLOAD_BACKGROUND, true)) return
        if (MemoryHost.hasKeepAliveLeases()) {
            OnDeviceRuntimeLog.info(
                "memory",
                "skip auto-unload background; keep-alive leases active " +
                    "llm=${llm?.getLoadedModelId().orEmpty()}",
            )
            return
        }
        val keepAsr = MemoryHost.imeInputViewActive()
        OnDeviceRuntimeLog.info(
            "memory",
            "auto-unload background keepAsr=$keepAsr llm=${llm?.getLoadedModelId().orEmpty()} " +
                "asr=${speech?.memoryStatus()?.optString("loadedAsrPackId").orEmpty()} " +
                "tts=${speech?.memoryStatus()?.optString("loadedTtsPackId").orEmpty()} " +
                "image=${image?.getLoadedPackId().orEmpty()}",
        )
        releaseLoadedModels(keepAsr = keepAsr)
    }

    override fun onTrimMemory(level: Int) {
        if (!prefs.getBoolean(KEY_AUTO_UNLOAD_LOW_MEMORY, true)) return
        if (level < ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) return
        val keepAsr = MemoryHost.imeInputViewActive()
        OnDeviceRuntimeLog.info(
            "memory",
            "auto-unload low-memory keepAsr=$keepAsr level=$level " +
                "llm=${llm?.getLoadedModelId().orEmpty()} " +
                "asr=${speech?.memoryStatus()?.optString("loadedAsrPackId").orEmpty()} " +
                "tts=${speech?.memoryStatus()?.optString("loadedTtsPackId").orEmpty()} " +
                "image=${image?.getLoadedPackId().orEmpty()}",
        )
        releaseLoadedModels(keepAsr = keepAsr)
    }

    private fun syncPolicy(body: JSONObject): JSONObject {
        val editor = prefs.edit()
        if (body.has("lazyLoadLlm")) {
            editor.putBoolean(OnDeviceMemoryPrefs.LAZY_LOAD_LLM, body.optBoolean("lazyLoadLlm", true))
        }
        if (body.has("autoUnloadOnBackground")) {
            editor.putBoolean(
                KEY_AUTO_UNLOAD_BACKGROUND,
                body.optBoolean("autoUnloadOnBackground", true),
            )
        }
        if (body.has("autoUnloadOnLowMemory")) {
            editor.putBoolean(
                KEY_AUTO_UNLOAD_LOW_MEMORY,
                body.optBoolean("autoUnloadOnLowMemory", true),
            )
        }
        editor.apply()
        if (!prefs.getBoolean(OnDeviceMemoryPrefs.LAZY_LOAD_LLM, true)) {
            llm?.maybeWarmFromInstalled()
        }
        return policyBody()
    }

    private fun policyBody(): JSONObject =
        JSONObject()
            .put("lazyLoadLlm", prefs.getBoolean(OnDeviceMemoryPrefs.LAZY_LOAD_LLM, true))
            .put(
                "autoUnloadOnBackground",
                prefs.getBoolean(KEY_AUTO_UNLOAD_BACKGROUND, true),
            )
            .put(
                "autoUnloadOnLowMemory",
                prefs.getBoolean(KEY_AUTO_UNLOAD_LOW_MEMORY, true),
            )

    private fun statusBody(): JSONObject {
        val mem = memoryInfo()
        val speechStatus = speech?.memoryStatus() ?: JSONObject()
        return JSONObject()
            .put("policy", policyBody())
            .put("loadedLlmModelId", llm?.getLoadedModelId().orEmpty())
            .put("loadedAsrPackId", speechStatus.optString("loadedAsrPackId", ""))
            .put("loadedTtsPackId", speechStatus.optString("loadedTtsPackId", ""))
            .put("loadedImagePackId", image?.getLoadedPackId().orEmpty())
            .put("speechEngineInstalled", speechStatus.optBoolean("engineInstalled", false))
            .put("totalRamMb", mem.first)
            .put("availMb", mem.second)
    }

    private fun release(body: JSONObject): JSONObject {
        val releaseAll = body.optBoolean("all", false)
        val releaseLlm = releaseAll || body.optBoolean("llm", false)
        val releaseSpeechAll = releaseAll || body.optBoolean("speechAll", false)
        val releaseAsr = releaseSpeechAll || body.optBoolean("speechAsr", false)
        val releaseTts = releaseSpeechAll || body.optBoolean("speechTts", false)
        val releaseImage = releaseAll || body.optBoolean("image", false)
        var releasedLlm = false
        var releasedAsr = false
        var releasedTts = false
        var releasedImage = false
        if (releaseLlm) releasedLlm = llm?.releaseLoaded() == true
        if (releaseAsr) releasedAsr = speech?.releaseAsr() == true
        if (releaseTts) releasedTts = speech?.releaseTts() == true
        if (releaseImage) releasedImage = image?.releaseLoaded() == true
        OnDeviceRuntimeLog.info(
            "memory",
            "release manual llm=$releasedLlm asr=$releasedAsr tts=$releasedTts image=$releasedImage",
        )
        return JSONObject()
            .put("releasedLlm", releasedLlm)
            .put("releasedAsr", releasedAsr)
            .put("releasedTts", releasedTts)
            .put("releasedImage", releasedImage)
            .put("loadedLlmModelId", llm?.getLoadedModelId().orEmpty())
            .put("loadedAsrPackId", speech?.memoryStatus()?.optString("loadedAsrPackId", "").orEmpty())
            .put("loadedTtsPackId", speech?.memoryStatus()?.optString("loadedTtsPackId", "").orEmpty())
            .put("loadedImagePackId", image?.getLoadedPackId().orEmpty())
    }

    private fun releaseLoadedModels(keepAsr: Boolean = false) {
        llm?.releaseLoaded()
        image?.releaseLoaded()
        if (keepAsr) {
            speech?.releaseTts()
        } else {
            speech?.releaseAllModels()
        }
    }

    private fun memoryInfo(): Pair<Long, Long> {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val info = ActivityManager.MemoryInfo()
        am.getMemoryInfo(info)
        return (info.totalMem / (1024 * 1024)) to (info.availMem / (1024 * 1024))
    }

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(status: Int, message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()

    private companion object {
        const val KEY_AUTO_UNLOAD_BACKGROUND = "autoUnloadOnBackground"
        const val KEY_AUTO_UNLOAD_LOW_MEMORY = "autoUnloadOnLowMemory"
    }
}
