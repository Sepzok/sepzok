package app.sepzok.runtime

import android.app.Application
import android.content.ComponentCallbacks2
import android.content.Context
import app.sepzok.runtime.gateway.GatewayCore
import app.sepzok.runtime.network.NetworkAudit
import app.sepzok.plugin.ImageHost
import app.sepzok.plugin.ImagePackInstall
import app.sepzok.plugin.ImageRuntimeBridge
import app.sepzok.plugin.VideoPublish
import app.sepzok.plugin.VideoRuntimeBridge
import app.sepzok.runtime.image.ImageDownloadService
import app.sepzok.plugin.LlmHost
import app.sepzok.plugin.LlmRuntimeBridge
import app.sepzok.plugin.OnDeviceHostFlags
import app.sepzok.plugin.OnDeviceHttp
import app.sepzok.plugin.MemoryHost
import app.sepzok.plugin.OnDeviceMemoryPrefs
import app.sepzok.plugin.ImeBridge
import app.sepzok.plugin.ChatEngine
import app.sepzok.plugin.DetectBridge
import app.sepzok.plugin.DecisionBridge
import app.sepzok.plugin.ModelPackBridge
import app.sepzok.plugin.OcrBridge
import app.sepzok.plugin.SpeechEngine
import app.sepzok.plugin.SpeechRuntimeBridge
import app.sepzok.plugin.ToolModelBridge
import app.sepzok.runtime.llm.LlmDownloadService
import app.sepzok.runtime.edition.EditionCaps
import app.sepzok.plugin.ImeRecorder
import app.sepzok.runtime.clipboard.ClipboardCore
import app.sepzok.runtime.speech.SpeechAsrText
import app.sepzok.runtime.speech.SpeechPcm
import app.sepzok.plugin.SpeechCaptureBridge
import app.sepzok.runtime.studio.StudioAgentCore
import org.json.JSONObject
import java.util.concurrent.CopyOnWriteArrayList

class PocketApp : Application() {
    var imeInputViewActive: Boolean
        get() = ImeBridge.inputViewActive
        set(value) {
            ImeBridge.inputViewActive = value
        }

    /** MainActivity sets this so on-device model import can open a picker. */
    @Volatile
    var openLlmImportPicker: (() -> Boolean)? = null

    private val ocrListeners = CopyOnWriteArrayList<(JSONObject) -> Unit>()
    private val detectListeners = CopyOnWriteArrayList<(JSONObject) -> Unit>()
    private val decisionListeners = CopyOnWriteArrayList<(JSONObject) -> Unit>()
    private val capabilityStreamListeners = CopyOnWriteArrayList<(JSONObject) -> Unit>()

    val gateway: GatewayCore by lazy {
        GatewayCore(
            this,
            onStreamEvent = { event ->
                for (listener in capabilityStreamListeners) {
                    listener(event)
                }
            },
            speechOnDevice = SpeechRuntimeBridge.runtime,
            llmOnDevice = LlmRuntimeBridge.runtime,
        )
    }

    fun addSpeechListener(listener: (JSONObject) -> Unit) {
        SpeechRuntimeBridge.addListener(listener)
    }

    fun removeSpeechListener(listener: (JSONObject) -> Unit) {
        SpeechRuntimeBridge.removeListener(listener)
    }

    fun addLlmListener(listener: (JSONObject) -> Unit) {
        LlmRuntimeBridge.addListener(listener)
    }

    fun removeLlmListener(listener: (JSONObject) -> Unit) {
        LlmRuntimeBridge.removeListener(listener)
    }

    fun addImageListener(listener: (JSONObject) -> Unit) {
        ImageRuntimeBridge.addListener(listener)
    }

    fun removeImageListener(listener: (JSONObject) -> Unit) {
        ImageRuntimeBridge.removeListener(listener)
    }

    fun addOcrListener(listener: (JSONObject) -> Unit) {
        ocrListeners.add(listener)
    }

    fun removeOcrListener(listener: (JSONObject) -> Unit) {
        ocrListeners.remove(listener)
    }

    fun addVideoListener(listener: (JSONObject) -> Unit) {
        VideoRuntimeBridge.addListener(listener)
    }

    fun removeVideoListener(listener: (JSONObject) -> Unit) {
        VideoRuntimeBridge.removeListener(listener)
    }

    fun addDetectListener(listener: (JSONObject) -> Unit) {
        detectListeners.add(listener)
    }

    fun removeDetectListener(listener: (JSONObject) -> Unit) {
        detectListeners.remove(listener)
    }

    fun addDecisionListener(listener: (JSONObject) -> Unit) {
        decisionListeners.add(listener)
    }

    fun removeDecisionListener(listener: (JSONObject) -> Unit) {
        decisionListeners.remove(listener)
    }

    fun addCapabilityStreamListener(listener: (JSONObject) -> Unit) {
        capabilityStreamListeners.add(listener)
    }

    fun removeCapabilityStreamListener(listener: (JSONObject) -> Unit) {
        capabilityStreamListeners.remove(listener)
    }

    override fun onCreate() {
        super.onCreate()
        NetworkAudit.install(this)
        app.sepzok.runtime.studio.OpenAppStoreHost.install()
        OnDeviceHostFlags.player = BuildConfig.PLAYER
        OnDeviceHostFlags.debug = BuildConfig.DEBUG
        OnDeviceHostFlags.hostCertSha256 = BuildConfig.ONDEVICE_HOST_CERT_SHA256
        OnDeviceHostFlags.profileId = EditionCaps.profileId
        OnDeviceHttp.interceptor = NetworkAudit.interceptor
        installLlmPacks()
        installImagePacks()
        installVideoPublish()
        installMemoryHost()
        installImeBridge()
        installToolModelEngine()
        installModelPacks()
        NativeCrashLog.noteAbnormalExitIfNeeded(this)
        NativeCrashLog.install(this)
        PocketBridgeGuard.attach(this)
        NativeCrashLog.noteLifecycle(this, "created")
    }

    override fun onLowMemory() {
        super.onLowMemory()
        NativeCrashLog.write(
            this,
            kind = "low_memory",
            message = "onLowMemory",
        )
        StudioAgentCore.onTrimMemory(ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW)
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        StudioAgentCore.onTrimMemory(level)
        if (shouldRecordTrimMemory(level)) {
            NativeCrashLog.write(
                this,
                kind = "trim_memory",
                message = "onTrimMemory $level",
                extra = JSONObject().put("level", level),
            )
        }
    }

    private fun installLlmPacks() {
        LlmHost.capOn = { EditionCaps.on("ondevice.llm") }
        LlmHost.lazyLoadPolicy = {
            applicationContext
                .getSharedPreferences(OnDeviceMemoryPrefs.NAME, Context.MODE_PRIVATE)
                .getBoolean(OnDeviceMemoryPrefs.LAZY_LOAD_LLM, true)
        }
        LlmHost.openImportPicker = { openLlmImportPicker?.invoke() == true }
        LlmHost.noteInflight = { ctx, op -> NativeCrashLog.noteInflight(ctx, op) }
        LlmHost.clearInflight = { ctx -> NativeCrashLog.clearInflight(ctx) }
    }

    private fun installImagePacks() {
        ImageHost.capOn = { EditionCaps.on("ondevice.image") }
        ImagePackInstall.noteStart = { ctx, packId -> ImageDownloadService.start(ctx, packId) }
        ImagePackInstall.noteStop = { ctx -> ImageDownloadService.stop(ctx) }
    }

    private fun installVideoPublish() {
        VideoPublish.moviesFolder = { app.sepzok.runtime.store.UserFileStore.FOLDER }
    }

    private fun installMemoryHost() {
        MemoryHost.keepAliveActive = {
            app.sepzok.runtime.keepalive.TaskKeepAliveCore.hasActiveLeases()
        }
        MemoryHost.imeInputActive = { imeInputViewActive }
    }

    private fun speechCaptureMissing(): String =
        """{"ok":false,"status":404,"body":{"error":"这一版没有语音采集","code":"speech_capture_absent"}}"""

    private fun installImeBridge() {
        ImeBridge.recordSampleRate = SpeechPcm.TARGET_RATE
        ImeBridge.presenceLevelDefault = SpeechPcm.PRESENCE_LEVEL_DEFAULT
        ImeBridge.presenceCeilDefault = SpeechPcm.PRESENCE_CEIL_DEFAULT
        ImeBridge.clampPresenceLevel = { SpeechPcm.clampPresenceLevel(it) }
        ImeBridge.clampPresenceCeil = { SpeechPcm.clampPresenceCeil(it) }
        ImeBridge.engineInstalled = { SpeechEngine.isInstalled(it) }
        ImeBridge.listAsrPacks = { _ ->
            val runtime = SpeechRuntimeBridge.runtime
            if (runtime == null) {
                """{"ok":false}"""
            } else {
                try {
                    runtime.rpc("packs", null)
                } catch (_: Throwable) {
                    """{"ok":false}"""
                }
            }
        }
        ImeBridge.openRecorder = { ctx ->
            val opened = SpeechCaptureBridge.open?.invoke(ctx)
            object : ImeRecorder {
                override fun rpc(method: String, bodyJson: String?) =
                    opened?.rpc(method, bodyJson) ?: speechCaptureMissing()
                override fun shutdown() {
                    opened?.shutdown()
                }
            }
        }
        ImeBridge.recordShared = { method, body ->
            SpeechCaptureBridge.shared?.rpc(method, body) ?: speechCaptureMissing()
        }
        ImeBridge.recognize = { method, body ->
            val runtime = SpeechRuntimeBridge.runtime
            if (runtime == null) {
                """{"ok":false,"status":501,"body":{"error":"还没有语音引擎","code":"engine_not_installed"}}"""
            } else {
                runtime.rpc(method, body)
            }
        }
        ImeBridge.sanitizeAsr = { SpeechAsrText.sanitize(it) }
        ImeBridge.clipboard = { ctx, method, body ->
            ClipboardCore(ctx.applicationContext).rpc(method, body)
        }
        ImeBridge.gateway = { appId, method, body ->
            gateway.rpc(gateway.hostSessionSecret(), "app:$appId", method, body)
        }
        ImeBridge.reportError = { bridge, method, error, userMessage, code ->
            PocketBridgeGuard.rpcEnvelope(bridge, method, error, userMessage, code)
        }
    }

    private fun installModelPacks() {
        OcrBridge.emit = { event ->
            for (listener in ocrListeners) listener(event)
        }
        DetectBridge.emit = { event ->
            for (listener in detectListeners) listener(event)
        }
        DecisionBridge.emit = { event ->
            for (listener in decisionListeners) listener(event)
        }
    }

    private fun installToolModelEngine() {
        ToolModelBridge.capOn = { EditionCaps.on(it) }
        ToolModelBridge.modelDownload = { EditionCaps.modelDownload() }
        ChatEngine.noteDownload = { context, modelId -> LlmDownloadService.start(context, modelId) }
        ChatEngine.noteDownloadStop = { context -> LlmDownloadService.stop(context) }
    }

    companion object {
        fun from(context: Context): PocketApp = context.applicationContext as PocketApp

        /** Exclude TRIM_MEMORY_UI_HIDDEN (20) / BACKGROUND (40) from crash log noise. */
        internal fun shouldRecordTrimMemory(level: Int): Boolean =
            level == ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL ||
                level >= ComponentCallbacks2.TRIM_MEMORY_MODERATE
    }
}
