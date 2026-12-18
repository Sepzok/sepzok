package app.sepzok.plugin

import android.content.Context
import app.sepzok.runtime.llm.LlmChatMessage
import app.sepzok.runtime.llm.LlmOnDeviceException
import org.json.JSONObject

/**
 * Chat engine. A missing callback means this build has no chat-engine plugin.
 * The host installs download, import, and capability checks. The plugin owns llama.cpp.
 */
object ChatEngine {
    const val PACK_ID = "llm-engine-ondevice"

    var installRelDir: String? = null
    var pack: (() -> ToolEnginePack)? = null
    var tryImportPack: ((Context, (Long, Long) -> Unit) -> Boolean)? = null
    var linked: (() -> Boolean)? = null
    var available: (() -> Boolean)? = null
    var load: ((String, Int, Int, String) -> Unit)? = null
    var unload: (() -> Unit)? = null
    var cancel: (() -> Unit)? = null
    var hasVision: (() -> Boolean)? = null
    var setPromptProfile: ((String) -> Unit)? = null
    var setEnableThinking: ((Boolean) -> Unit)? = null
    var chat: ((List<LlmChatMessage>, Int) -> String)? = null
    var chatStream: ((List<LlmChatMessage>, Int, (String) -> Unit) -> String)? = null
    var installed: ((Context) -> Boolean)? = null
    var ensureLoaded: ((Context) -> Unit)? = null
    var status: ((Context) -> JSONObject)? = null
    var download: ((Context, () -> Boolean, (Long, Long) -> Unit) -> Unit)? = null
    var cancelDownload: (() -> Unit)? = null
    var remove: ((Context) -> Unit)? = null
    var noteDownload: ((Context, String) -> Unit)? = null
    var noteDownloadStop: ((Context) -> Unit)? = null

    fun isLinked(): Boolean = linked?.invoke() == true

    fun isAvailable(): Boolean = available?.invoke() == true

    fun vision(): Boolean = hasVision?.invoke() == true

    fun isInstalled(context: Context): Boolean = installed?.invoke(context) == true

    fun unloadModel() {
        unload?.invoke()
    }

    fun cancelRun() {
        cancel?.invoke()
    }

    fun promptProfile(modelId: String) {
        setPromptProfile?.invoke(modelId)
    }

    fun thinking(enabled: Boolean) {
        setEnableThinking?.invoke(enabled)
    }

    fun loadModel(path: String, nCtx: Int, threads: Int, mmproj: String) {
        val fn = load ?: throw absent()
        fn(path, nCtx, threads, mmproj)
    }

    fun complete(messages: List<LlmChatMessage>, maxTokens: Int): String {
        val fn = chat ?: throw absent()
        return fn(messages, maxTokens)
    }

    fun completeStream(
        messages: List<LlmChatMessage>,
        maxTokens: Int,
        onToken: (String) -> Unit,
    ): String {
        val fn = chatStream ?: throw absent()
        return fn(messages, maxTokens, onToken)
    }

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

    fun startNotice(context: Context, modelId: String) {
        noteDownload?.invoke(context, modelId)
    }

    fun stopNotice(context: Context) {
        noteDownloadStop?.invoke(context)
    }

    fun resetForTests() {
        installRelDir = null
        pack = null
        tryImportPack = null
        linked = null
        available = null
        load = null
        unload = null
        cancel = null
        hasVision = null
        setPromptProfile = null
        setEnableThinking = null
        chat = null
        chatStream = null
        installed = null
        ensureLoaded = null
        status = null
        download = null
        cancelDownload = null
        remove = null
        noteDownload = null
        noteDownloadStop = null
    }

    private fun absent(): LlmOnDeviceException =
        LlmOnDeviceException(404, "还没有对话引擎", "llm_native_not_installed")

    private fun storeBlocked(): LlmOnDeviceException =
        LlmOnDeviceException(403, "当前安装包不能下载设备内模型引擎", "shipping_cap")
}
