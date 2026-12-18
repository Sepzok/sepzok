package app.sepzok.plugin

import android.app.Activity
import android.content.Context
import app.sepzok.runtime.llm.LlmOnDeviceException
import java.io.File
import org.json.JSONObject

object HostContract {
    const val OPEN_EXTRA = "open"
    const val LAUNCH_ACTIVITY_META = "app.sepzok.plugin.launch_activity"
}

interface HostContext {
    val appContext: Context
    /** True on the development flavor. Release and store builds stay false. */
    val devBuild: Boolean
        get() = false

    /** Activity that owns the permission launcher and activity-result launcher. Null before the page activity exists. */
    fun activitySession(): HostActivitySession? = null

    /** Edition capability. The activity host reads the edition map; plugins do not. */
    fun editionOn(capabilityId: String): Boolean = false
}

/**
 * Old host-page reminder bridge. A missing handler means the plugin is not in this build.
 * The permission callback stays here until the activity UI moves into the plugin.
 */
object RemindBridge {
    var call: ((method: String, bodyJson: String?) -> String)? = null
    var permissionResult: (() -> String)? = null
    var requestPermissions: (() -> Unit)? = null
}

/**
 * WebView geolocation. A missing prompt means this build has no location plugin.
 * The host supplies the permission dialog; the plugin decides the grant.
 */
object LocationBridge {
    var requestPermissions: ((Array<String>, (Boolean) -> Unit) -> Unit)? = null
    var prompt: ((String, (Boolean) -> Unit) -> Unit)? = null
}

/**
 * Pedometer bridge. A missing call means this build has no step plugin.
 * generation lets a replaced activity ignore the previous activity's release.
 */
object ActivityBridge {
    var generation: Int = 0
    var call: ((method: String, bodyJson: String?) -> String)? = null
    var release: (() -> Unit)? = null
}

/**
 * Full-screen alert. A missing call means this build has no alert plugin.
 * The host reports whether its page is resumed and delivers the payload into that page.
 */
object AlertBridge {
    var call: ((method: String, bodyJson: String?) -> String)? = null
    var permissionResult: (() -> String)? = null
    var requestPermissions: (() -> Unit)? = null
    var hostResumed: (() -> Boolean)? = null
    var deliverToPage: ((json: String) -> Unit)? = null
}

/**
 * System keyboard. A missing call means this build has no input-method plugin.
 * Speech, clipboard, and the gateway stay in the host; the service can start
 * before any activity, so the host installs these hooks from application startup.
 */
interface ImeRecorder {
    fun rpc(method: String, bodyJson: String?): String
    fun shutdown()
}

object ImeBridge {
    @Volatile var inputViewActive: Boolean = false
    var call: ((Context, String, String?) -> String)? = null
    var openRecorder: ((Context) -> ImeRecorder)? = null
    var recordShared: ((String, String?) -> String)? = null
    var recognize: ((String, String?) -> String)? = null
    var listAsrPacks: ((Context) -> String)? = null
    var engineInstalled: ((Context) -> Boolean)? = null
    var sanitizeAsr: ((String) -> String)? = null
    var recordSampleRate: Int = 16_000
    var clampPresenceLevel: ((Int) -> Int)? = null
    var clampPresenceCeil: ((Int) -> Int)? = null
    var presenceLevelDefault: Int = 50
    var presenceCeilDefault: Int = 88
    var clipboard: ((Context, String, String?) -> String)? = null
    var gateway: ((String, String, String?) -> String)? = null
    var reportError: ((String, String, Throwable, String, String) -> String)? = null

    fun resetForTests() {
        inputViewActive = false
        call = null
        openRecorder = null
        recordShared = null
        recognize = null
        listAsrPacks = null
        engineInstalled = null
        sanitizeAsr = null
        recordSampleRate = 16_000
        clampPresenceLevel = null
        clampPresenceCeil = null
        presenceLevelDefault = 50
        presenceCeilDefault = 88
        clipboard = null
        gateway = null
        reportError = null
    }
}

data class AssetKitPackFile(
    val path: String,
    val url: String,
    val sha256: String,
    val sizeBytes: Long,
)

data class AssetKitPackSpec(
    val id: String,
    val installRelDir: String,
    val files: List<AssetKitPackFile>,
    val bytes: Long,
    val minAvailMb: Long,
    val markerText: String,
)

class AssetKitPackException(
    val status: Int,
    message: String,
    val code: String? = null,
) : Exception(message)

fun interface AssetKitDownload {
    fun run(
        filesDir: File,
        spec: AssetKitPackSpec,
        isCanceled: () -> Boolean,
        onProgress: (received: Long, total: Long) -> Unit,
    )
}

/**
 * On-device WebGL asset kits. A missing call means this build has no asset-kit plugin.
 * The host installs the downloader; the plugin owns the pack list.
 */
object AssetKitBridge {
    const val URL_PREFIX = "/ondevice-asset-kits/"
    const val INSTALL_PARENT = "asset-kits"

    var moduleBase: String? = null
    var call: ((method: String, bodyJson: String?) -> String)? = null
    var emit: ((json: String) -> Unit)? = null
    private var page: Any? = null
    var resolveInstalledJs: ((filesDir: File, path: String) -> File?)? = null
    var isInstalled: ((filesDir: File, spec: AssetKitPackSpec) -> Boolean)? = null
    var download: AssetKitDownload? = null
    var cancel: ((packId: String) -> Unit)? = null
    var remove: ((filesDir: File, spec: AssetKitPackSpec) -> Unit)? = null

    fun bindPage(host: Any, emit: (String) -> Unit) {
        page = host
        this.emit = emit
    }

    fun releasePage(host: Any) {
        if (page !== host) return
        emit = null
        page = null
    }

    fun resetForTests() {
        moduleBase = null
        call = null
        emit = null
        page = null
        resolveInstalledJs = null
        isInstalled = null
        download = null
        cancel = null
        remove = null
    }
}

/**
 * Pack a light app into an APK. A missing call means this build has no pack plugin.
 * The host sets the activity before the plugin registers.
 */
object PackBridge {
    var activity: Activity? = null
    var owner: Activity? = null
    var call: ((method: String, bodyJson: String?) -> String)? = null

    fun release(host: Activity) {
        if (owner !== host) return
        call = null
        owner = null
        activity = null
    }

    fun resetForTests() {
        activity = null
        owner = null
        call = null
    }
}

data class ToolEnginePack(
    val id: String,
    val installRelDir: String,
    val archiveName: String,
    val url: String,
    val sha256: String,
    val bytes: Long,
    val minAvailMb: Long,
    val shareKind: String,
    val requiredAfterExtract: List<String>,
    val markerText: String,
    val extractKeepPrefixes: List<String> = emptyList(),
)

fun interface ToolEngineDownload {
    fun run(
        filesDir: File,
        pack: ToolEnginePack,
        isCanceled: () -> Boolean,
        onProgress: (received: Long, total: Long) -> Unit,
    )
}

/**
 * Tool-model engine. A missing callback means this build has no engine plugin.
 * The host installs download and capability checks. The plugin owns the native library.
 */
object ToolModelBridge {
    const val PACK_ID = "needle-engine-ondevice"

    var packHostBase: String? = null

    /** Path under [packHostBase]. Empty when this build has no pack host. */
    fun packUrl(relativePath: String): String {
        val base = packHostBase?.trim()?.trimEnd('/')?.takeIf { it.isNotEmpty() } ?: return ""
        return "$base/${relativePath.trimStart('/')}"
    }

    var capOn: ((String) -> Boolean)? = null
    var modelDownload: (() -> Boolean)? = null
    var downloadPack: ToolEngineDownload? = null
    var cancelPack: ((String) -> Unit)? = null
    var removePack: ((File, ToolEnginePack) -> Unit)? = null
    var tryImportPack: ((Context, (Long, Long) -> Unit) -> Boolean)? = null

    var installRelDir: String? = null
    var pack: (() -> ToolEnginePack)? = null
    var engineLinked: (() -> Boolean)? = null
    var available: (() -> Boolean)? = null
    var load: ((String, String) -> Unit)? = null
    var complete: ((String, String, Int) -> String)? = null
    var reset: (() -> Unit)? = null
    var unload: (() -> Unit)? = null
    var installed: ((Context) -> Boolean)? = null
    var ensureLoaded: ((Context) -> Unit)? = null
    var status: ((Context) -> JSONObject)? = null
    var download: ((Context, () -> Boolean, (Long, Long) -> Unit) -> Unit)? = null
    var cancelDownload: (() -> Unit)? = null
    var remove: ((Context) -> Unit)? = null

    fun isEngineLinked(): Boolean = engineLinked?.invoke() == true

    fun isAvailable(): Boolean = available?.invoke() == true

    fun isInstalled(context: Context): Boolean = installed?.invoke(context) == true

    fun unloadModel() {
        unload?.invoke()
    }

    fun loadModel(path: String, tools: String) {
        val fn = load ?: throw absent()
        fn(path, tools)
    }

    fun completeModel(input: String, tools: String, maxTokens: Int): String {
        val fn = complete ?: throw absent()
        return fn(input, tools, maxTokens)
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
        val fn = download ?: throw storeBlocked()
        fn(context, isCanceled, onProgress)
    }

    fun cancelEngine() {
        cancelDownload?.invoke()
    }

    fun removeEngine(context: Context) {
        remove?.invoke(context)
    }

    fun resetForTests() {
        packHostBase = null
        capOn = null
        modelDownload = null
        downloadPack = null
        cancelPack = null
        removePack = null
        tryImportPack = null
        installRelDir = null
        pack = null
        engineLinked = null
        available = null
        load = null
        complete = null
        reset = null
        unload = null
        installed = null
        ensureLoaded = null
        status = null
        download = null
        cancelDownload = null
        remove = null
    }

    private fun absent(): LlmOnDeviceException =
        LlmOnDeviceException(404, "还没有动作模型引擎", "needle_native_not_installed")

    private fun storeBlocked(): LlmOnDeviceException =
        LlmOnDeviceException(403, "当前安装包不能下载动作模型引擎", "play_store")
}

/** Old host-page update bridge. A missing call means this build has no update plugin. */
object UpdateBridge {
    var activity: Activity? = null
    var owner: Activity? = null
    var call: ((method: String, bodyJson: String?) -> String)? = null
    var emit: ((json: String) -> Unit)? = null
    var markInstallerLaunched: ((Activity) -> Unit)? = null
    var shutdown: (() -> Unit)? = null
}

interface NativePlugin {
    val id: String
    fun call(method: String, bodyJson: String?): String
}

class FnPlugin(
    override val id: String,
    private val fn: (method: String, bodyJson: String?) -> String,
) : NativePlugin {
    override fun call(method: String, bodyJson: String?): String {
        val allowed = ContractExtras.methods[id] ?: GeneratedContracts.methods[id]
        if (allowed != null && method !in allowed) {
            return pluginError("unknown method $id.$method")
        }
        return fn(method, bodyJson)
    }
}

object PluginRegistry {
    private val plugins = linkedMapOf<String, NativePlugin>()
    private val readyHooks = linkedMapOf<String, (HostContext) -> Unit>()

    fun resetForTests() {
        plugins.clear()
        readyHooks.clear()
        RemindBridge.call = null
        RemindBridge.permissionResult = null
        RemindBridge.requestPermissions = null
        LocationBridge.requestPermissions = null
        LocationBridge.prompt = null
        ActivityBridge.generation = 0
        ActivityBridge.call = null
        ActivityBridge.release = null
        AlertBridge.call = null
        AlertBridge.permissionResult = null
        AlertBridge.requestPermissions = null
        AlertBridge.hostResumed = null
        AlertBridge.deliverToPage = null
        UpdateBridge.activity = null
        UpdateBridge.owner = null
        UpdateBridge.call = null
        UpdateBridge.emit = null
        UpdateBridge.markInstallerLaunched = null
        UpdateBridge.shutdown = null
        RewardedAdBridge.resetForTests()
        AccountBridge.resetForTests()
        BillingBridge.resetForTests()
        PageOriginGate.reset()
        ImeBridge.resetForTests()
        PackBridge.resetForTests()
        AssetKitBridge.resetForTests()
        PackHostAllowList.reset()
        OfficialHostSuffixes.reset()
        ToolModelBridge.resetForTests()
        ChatEngine.resetForTests()
        SpeechEngine.resetForTests()
        ImageEngine.resetForTests()
        OrtEngine.resetForTests()
        ModelPackBridge.resetForTests()
        OcrBridge.resetForTests()
        DetectBridge.resetForTests()
        DecisionBridge.resetForTests()
        SpeechRuntimeBridge.resetForTests()
        SpeechPackInstall.resetForTests()
        LlmRuntimeBridge.resetForTests()
        LlmPackInstall.resetForTests()
        LlmHost.resetForTests()
        app.sepzok.runtime.ondevice.UserSlotArch.resetForTests()
        OpenAiProtocol.resetForTests()
        AnthropicProtocol.resetForTests()
        OfficialChat.resetForTests()
        GatewayPreset.resetForTests()
        VisionPreset.resetForTests()
        OnDeviceVision.resetForTests()
        OnDevicePackHostGate.resetForTests()
        ImageRuntimeBridge.resetForTests()
        ImagePackInstall.resetForTests()
        ImageHost.resetForTests()
        VideoRuntimeBridge.resetForTests()
        VideoPublish.resetForTests()
        MemoryRuntimeBridge.resetForTests()
        StorageRuntimeBridge.resetForTests()
        MemoryHost.resetForTests()
        SpeechCaptureBridge.resetForTests()
        SensorCaptureBridge.resetForTests()
        MotionRelease.resetForTests()
    }

    /** One hook per id. Registering again replaces the previous hook. */
    fun onHostReady(id: String, hook: (HostContext) -> Unit) {
        readyHooks[id] = hook
    }

    fun dispatchHostReady(host: HostContext) {
        readyHooks.values.forEach { hook -> hook(host) }
    }

    fun register(plugin: NativePlugin) {
        plugins[plugin.id] = plugin
    }

    fun ids(): Set<String> = plugins.keys.toSet()

    fun call(pluginId: String, method: String, bodyJson: String?): String {
        val plugin = plugins[pluginId] ?: return pluginError("plugin not installed: $pluginId")
        return plugin.call(method, bodyJson)
    }

    /** Pricing-page methods registered by the installed plugin. Other calls stay on the host token. */
    fun allowPageOrigin(pluginId: String, method: String, topFrameUrl: String?): Boolean =
        PageOriginGate.allow(pluginId, method, topFrameUrl)
}

fun pluginMissing(message: String): String = pluginError(message)

internal fun pluginError(message: String): String {
    val escaped = message.replace("\\", "\\\\").replace("\"", "\\\"")
    return """{"ok":false,"error":"$escaped"}"""
}
