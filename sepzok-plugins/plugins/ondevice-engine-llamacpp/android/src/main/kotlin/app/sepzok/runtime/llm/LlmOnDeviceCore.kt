package app.sepzok.runtime.llm

import android.app.ActivityManager
import android.content.Context
import android.net.Uri
import android.os.Build
import android.util.Log
import app.sepzok.plugin.ChatEngine
import app.sepzok.plugin.LlmHost
import app.sepzok.plugin.LlmPackInstall
import app.sepzok.plugin.LlmRuntime
import app.sepzok.plugin.LlmSharedWeight
import app.sepzok.plugin.ToolModelBridge
import app.sepzok.runtime.ondevice.AbandonedCallException
import app.sepzok.runtime.ondevice.EngineRestartGuard
import app.sepzok.runtime.ondevice.OnDeviceLoadFail
import app.sepzok.runtime.ondevice.OnDevicePackException
import app.sepzok.runtime.ondevice.OnDeviceRuntimeLog
import app.sepzok.runtime.ondevice.UserModelSlots
import app.sepzok.runtime.ondevice.UserSlotArch
import app.sepzok.runtime.ondevice.TimedCalls
import android.os.SystemClock
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.TimeoutException
import org.json.JSONArray
import org.json.JSONObject

class LlmOnDeviceCore(
    appContext: Context,
    private val onNativeEvent: ((JSONObject) -> Unit)? = null,
) : LlmRuntime {
    private val context = appContext.applicationContext
    private val executor = Executors.newCachedThreadPool()
    private val lock = Any()
    private val downloadLock = Any()
    private var activeDownloadModelId: String? = null
    private var loadedModelId: String? = null
    private var loadedToolModelId: String? = null
    private var sharedWeight: LlmSharedWeight? = null
    /** Survives [releaseLoaded] so the next chat can lazy-load the same pack. */
    private var lastLoadedModelId: String? = null
    private val llmGuard = EngineRestartGuard()
    @Volatile private var llmBusy = false
    @Volatile private var llmEngineDownloadRunning = false
    @Volatile private var llmEngineDownloadCanceled = false
    @Volatile private var needleEngineDownloadRunning = false
    @Volatile private var needleEngineDownloadCanceled = false
    private val engineReadyLock = Any()
    override var pendingImportUri: Uri? = null
    private var pendingSlot: JSONObject? = null

    private val modelsRoot: File
        get() = File(context.filesDir, "ondevice-models").also { it.mkdirs() }

    init {
        instance = this
    }

    /** Call once after [MainActivity] wiring; must not run from [init] (prefs order). */
    override fun ensureLegacyCatalogMigrated() {
        migrateLegacyCatalogIfNeeded()
    }

    override fun totalRamMb(): Long = memoryInfo().first

    override fun contextTokens(modelId: String): Int =
        LlmModelManifest.nCtxFor(totalRamMb(), modelId)

    override fun shortContextFamily(modelId: String): Boolean =
        LlmModelManifest.isMinicpm(modelId)

    override fun resolveTier(tier: String): String? {
        if (!LlmChatTarget.isCapabilityTier(tier)) return null
        return LlmChatTarget.resolveFromTier(tier, listInstalledIds())
    }

    override fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "available" -> ok(availableBody())
                "engine" -> ok(engineStatus(body.optString("packId", ChatEngine.PACK_ID).trim()))
                "downloadEngine" -> {
                    val packId = body.optString("packId", "").trim()
                    if (packId.isEmpty()) return err(400, "缺少引擎")
                    startEngineDownloadAsync(packId)
                    ok(JSONObject().put("started", true).put("packId", packId))
                }
                "cancelEngineDownload" ->
                    ok(cancelEngineDownloadRpc(body.optString("packId", "").trim()))
                "removeEngine" -> ok(removeEngineRpc(body.optString("packId", "").trim()))
                "recommend" -> ok(recommendBody())
                "downloadAndReady" -> {
                    val modelId = body.optString("modelId", "").trim()
                    if (modelId.isEmpty()) return err(400, "缺少模型")
                    startDownloadAsync(modelId)
                    ok(JSONObject().put("started", true).put("modelId", modelId))
                }
                "cancelDownload" -> ok(cancelDownload(body.optString("modelId", "").trim()))
                "installUserSlot" -> {
                    pendingSlot = JSONObject(body.toString())
                    if (!LlmHost.openPicker()) {
                        pendingSlot = null
                        return err(501, "无法从文件添加")
                    }
                    ok(JSONObject().put("started", true).put("needPicker", true))
                }
                "import" -> {
                    pendingSlot = null
                    val pending = pendingImportUri
                    if (pending != null) {
                        pendingImportUri = null
                        executor.execute { importUri(pending) }
                        ok(JSONObject().put("started", true))
                    } else {
                        if (!LlmHost.openPicker()) {
                            return err(501, "无法从文件添加")
                        }
                        ok(JSONObject().put("started", true).put("needPicker", true))
                    }
                }
                "importUri" -> {
                    val uri = body.optString("uri", "").trim()
                    if (uri.isEmpty()) return err(400, "缺少文件")
                    executor.execute { importUri(Uri.parse(uri)) }
                    ok(JSONObject().put("started", true))
                }
                "remove" -> ok(removeModel(body.optString("modelId", "").trim()))
                "removeUserSlot" -> ok(removeUserSlot(body.optString("id", "").trim()))
                "load" -> {
                    if (llmBusy) {
                        throw LlmOnDeviceException(503, "本机短答正在运行，请稍后再试。", "engine_busy")
                    }
                    ok(loadModel(body.optString("modelId", "").trim()))
                }
                "loadAsync" -> ok(startLoadAsync(body))
                "unload" -> {
                    if (llmGuard.stuck) {
                        throw LlmOnDeviceException(
                            503,
                            "本机短答无响应，请完全退出应用后再打开。",
                            "engine_stuck",
                        )
                    }
                    if (llmBusy) {
                        throw LlmOnDeviceException(503, "本机短答正在运行，请稍后再试。", "engine_busy")
                    }
                    val unloadId = body.optString("modelId", "").trim()
                    if (LlmModelManifest.isToolModel(unloadId)) {
                        synchronized(lock) { ToolModelBridge.unloadModel() }
                        loadedToolModelId = null
                    } else {
                        forceUnloadLlm("manual")
                    }
                    ok(JSONObject().put("unloaded", true))
                }
                "chat" -> ok(chat(body, stream = false))
                "chatStream" -> ok(chat(body, stream = true))
                "chatAsync" -> ok(startChatAsync(body))
                "cancel" -> {
                    OnDeviceRuntimeLog.info("llm", "cancel id=${loadedModelId ?: "-"} busy=$llmBusy")
                    ChatEngine.cancelRun()
                    ok(JSONObject().put("canceled", true))
                }
                "migrateCatalog" -> ok(migrateLegacyCatalog())
                else -> err(400, "未知方法：$method")
            }
        } catch (e: LlmOnDeviceException) {
            err(e.status, e.message ?: "设备内模型失败", e.code, e.detail)
        } catch (e: Throwable) {
            Log.e(TAG, "llmRpc failed", e)
            err(500, "设备内模型异常，请稍后再试", "llm_internal_error", e.message)
        }
    }

    override fun shutdown() {
        cancelDownload("")
        synchronized(lock) {
            ChatEngine.unloadModel()
            ToolModelBridge.unloadModel()
        }
        loadedToolModelId = null
        executor.shutdownNow()
        if (instance === this) instance = null
    }

    private fun availableBody(): JSONObject {
        val arr = JSONArray()
        installedIds().forEach { arr.put(it) }
        val mem = memoryInfo()
        val abi = Build.SUPPORTED_ABIS.firstOrNull().orEmpty()
        val arm64 = abi.contains("arm64", ignoreCase = true)
        return JSONObject()
            .put("available", LlmHost.requireCap() && arm64)
            .put("models", arr)
            .put("abi", abi)
            .put("totalRamMb", mem.first)
            .put("availMb", mem.second)
            .put("engineLinked", ChatEngine.isLinked())
            .put("engineInstalled", ChatEngine.isInstalled(context))
            .put("needleEngineLinked", ToolModelBridge.isEngineLinked())
            .put("needleEngineInstalled", ToolModelBridge.isInstalled(context))
            .put("loadedModelId", getLoadedModelId().orEmpty())
            .put("loadedToolModelId", loadedToolModelId.orEmpty())
            .put("llmStuck", llmGuard.stuck)
            .put("llmBusy", llmBusy)
    }

    private fun recommendBody(): JSONObject {
        val base = availableBody()
        val total = base.optLong("totalRamMb", 0)
        val abi = base.optString("abi")
        val arm64 = abi.contains("arm64", ignoreCase = true)
        val rec = JSONArray()
        if (arm64) {
            for (entry in LlmModelManifest.ENTRIES) {
                if (total <= 0 || total >= entry.minTotalRamMb) rec.put(entry.id)
            }
        }
        return base
            .put("recommendedIds", rec)
            .put("available", LlmHost.requireCap() && arm64)
    }

    override fun listInstalledIds(): List<String> = installedIds()

    private fun installedIds(): List<String> {
        val out = mutableListOf<String>()
        modelsRoot.listFiles()?.forEach { dir ->
            if (dir.isDirectory && File(dir, ".installed").exists()) {
                out.add(dir.name)
            }
        }
        return out
    }

    private fun installedChatIds(): List<String> =
        installedIds().filter { !LlmModelManifest.isToolModel(it) }

    private fun reloadInstalled() {
        if (LlmHost.lazyLoad()) return
        val ids = installedChatIds()
        val first = ids.firstOrNull() ?: return
        try {
            OnDeviceRuntimeLog.info("llm", "load warm-start id=$first")
            loadModel(first)
        } catch (e: Throwable) {
            OnDeviceRuntimeLog.warn("llm", "load warm-start failed id=$first", e)
            Log.w(TAG, "auto-load failed", e)
        }
    }

    /** Load the first installed model when lazy-load policy allows warm start. */
    override fun maybeWarmFromInstalled() {
        reloadInstalled()
    }

    override fun getLoadedModelId(): String? {
        if (llmGuard.stuck) return null
        if (!ChatEngine.isAvailable()) return null
        return loadedModelId
    }

    /** Release weights from RAM; installed files stay on disk. */
    override fun releaseLoaded(): Boolean {
        if (llmGuard.stuck || llmBusy) {
            OnDeviceRuntimeLog.warn(
                "llm",
                "unload skipped reason=release stuck=${llmGuard.stuck} busy=$llmBusy id=${loadedModelId ?: "-"}",
            )
            return false
        }
        return forceUnloadLlm("release")
    }

    private fun forceUnloadLlm(reason: String = "force"): Boolean {
        val prev = loadedModelId
        val released =
            synchronized(lock) {
                if (loadedModelId == null && !ChatEngine.isAvailable()) false
                else {
                    ChatEngine.unloadModel()
                    loadedModelId = null
                    sharedWeight?.close()
                    sharedWeight = null
                    true
                }
            }
        if (released) {
            OnDeviceRuntimeLog.info("llm", "unload reason=$reason id=${prev ?: "-"}")
            emitStatus()
        } else {
            OnDeviceRuntimeLog.info("llm", "unload noop reason=$reason id=${prev ?: "-"}")
        }
        return released
    }

    private fun startDownloadAsync(modelId: String) {
        ChatEngine.startNotice(context, modelId)
        executor.execute {
            try {
                val tryImport = LlmPackInstall.requireTryImport()
                val imported =
                    LlmModelManifest.find(modelId)?.toSpec()?.let { spec ->
                        tryImport(context, spec) { received, total ->
                            emitProgress(modelId, received, total)
                        }
                    } ?: false
                if (imported) {
                    if (LlmModelManifest.isToolModel(modelId)) ensureNeedleEngineReady()
                    else ensureLlmEngineReady()
                    loadModel(modelId)
                    emitNative(
                        JSONObject()
                            .put("event", "done")
                            .put("packId", modelId)
                            .put("modelId", modelId),
                    )
                    return@execute
                }
                downloadAndInstall(modelId)
                emitNative(
                    JSONObject()
                        .put("event", "done")
                        .put("packId", modelId)
                        .put("modelId", modelId),
                )
            } catch (e: Throwable) {
                if (e is java.io.InterruptedIOException || e.message == "Canceled") {
                    emitNative(
                        JSONObject()
                            .put("event", "error")
                            .put("packId", modelId)
                            .put("modelId", modelId)
                            .put("error", "已取消")
                            .put("code", "canceled"),
                    )
                    return@execute
                }
                Log.e(TAG, "download failed modelId=$modelId", e)
                emitNative(
                    JSONObject()
                        .put("event", "error")
                        .put("packId", modelId)
                        .put("modelId", modelId)
                        .put("error", e.message ?: "文件不完整，请再试一次。"),
                )
            } finally {
                synchronized(downloadLock) {
                    if (activeDownloadModelId == modelId) {
                        activeDownloadModelId = null
                    }
                }
                ChatEngine.stopNotice(context)
            }
        }
    }

    fun downloadAndInstall(modelId: String) {
        val manifest =
            LlmModelManifest.find(modelId)
                ?: throw LlmOnDeviceException(400, "未知模型", "unknown_model")
        val abi = Build.SUPPORTED_ABIS.firstOrNull().orEmpty()
        if (!abi.contains("arm64", ignoreCase = true)) {
            throw LlmOnDeviceException(501, "当前手机暂不支持本机模型。", "abi")
        }
        if (LlmModelManifest.isToolModel(modelId)) {
            ensureNeedleEngineReady()
        } else {
            ensureLlmEngineReady()
        }
        val mem = memoryInfo()
        if (mem.first > 0 && mem.first < manifest.minTotalRamMb) {
            throw LlmOnDeviceException(507, "这台手机内存不够，请改用更轻的一项。", "low_ram")
        }
        val nCtx = LlmModelManifest.nCtxFor(mem.first, modelId)
        val needMb =
            LlmModelManifest.downloadNeedMb(nCtx, modelId, manifest.sizeBytes)
        if (mem.second > 0 && mem.second < needMb) {
            throw LlmOnDeviceException(507, "当前可用内存不够，请关掉其他应用再试。", "low_avail")
        }
        synchronized(downloadLock) { activeDownloadModelId = modelId }
        try {
            val download = LlmPackInstall.requireDownload()
            download(context.filesDir, manifest.toSpec(), { false }) { received, total ->
                emitProgress(modelId, received, total)
            }
        } catch (e: OnDevicePackException) {
            throw LlmOnDeviceException(e.status, e.message ?: "准备失败，请重试。", e.code)
        }
        loadModel(modelId)
    }

    private fun importUri(uri: Uri) {
        val draft = pendingSlot
        if (draft != null) {
            pendingSlot = null
            try {
                val meta = UserModelSlots.install(context, uri, draft)
                emitNative(JSONObject().put("event", "slotInstalled").put("slot", meta))
            } catch (e: Throwable) {
                emitNative(
                    JSONObject()
                        .put("event", "slotError")
                        .put("id", draft.optString("id"))
                        .put("error", e.message ?: "没添加成功，请再试。"),
                )
            }
            return
        }
        try {
            val tmp = File(modelsRoot, "import.download")
            if (tmp.exists()) tmp.deleteRecursively()
            tmp.mkdirs()
            val dest = File(tmp, "model.bin")
            context.contentResolver.openInputStream(uri)?.use { input ->
                dest.outputStream().use { output -> input.copyTo(output) }
            } ?: throw LlmOnDeviceException(400, "打不开这个文件。", "import_open")
            val hex = LlmHost.digest(dest)
            val matched = LlmModelManifest.findByFileSha256(hex)
            val modelId = matched?.first?.id ?: "imported"
            if (matched != null) {
                try {
                    LlmHost.verify(dest, matched.second.sha256)
                } catch (e: OnDevicePackException) {
                    throw LlmOnDeviceException(e.status, e.message ?: "文件不完整，请再试一次。", e.code)
                }
            }
            val destDir = File(modelsRoot, modelId)
            synchronized(lock) {
                if (matched == null) {
                    if (destDir.exists()) destDir.deleteRecursively()
                    val named = File(tmp, "model.gguf")
                    if (dest != named) dest.renameTo(named)
                    if (!tmp.renameTo(destDir)) {
                        throw LlmOnDeviceException(500, "安装失败，请再试。", "install_failed")
                    }
                    File(destDir, ".installed").writeText(hex)
                } else {
                    destDir.mkdirs()
                    val named = File(destDir, matched.second.path)
                    if (named.exists()) named.delete()
                    if (dest != named && !dest.renameTo(named)) {
                        throw LlmOnDeviceException(500, "安装失败，请再试。", "install_failed")
                    }
                    val entry = matched.first
                    val allPresent =
                        entry.packFiles.all { pf -> File(destDir, pf.path).exists() }
                    if (allPresent) {
                        File(destDir, ".installed").writeText(entry.sha256)
                    }
                }
            }
            loadModel(modelId)
            emitNative(
                JSONObject()
                    .put("event", "done")
                    .put("packId", modelId)
                    .put("modelId", modelId),
            )
        } catch (e: Throwable) {
            emitNative(
                JSONObject()
                    .put("event", "error")
                    .put("error", e.message ?: "没添加成功，请再试。"),
            )
        }
    }

    private fun removeModel(modelId: String): JSONObject {
        if (modelId.isBlank()) throw LlmOnDeviceException(400, "缺少模型")
        if (llmGuard.stuck) {
            throw LlmOnDeviceException(
                503,
                "本机短答无响应，请完全退出应用后再打开。",
                "engine_stuck",
            )
        }
        if (llmBusy) {
            throw LlmOnDeviceException(503, "本机短答正在运行，请稍后再试。", "engine_busy")
        }
        cancelDownload(modelId)
        synchronized(lock) {
            if (loadedModelId == modelId) {
                ChatEngine.unloadModel()
                loadedModelId = null
            }
            if (loadedToolModelId == modelId) {
                ToolModelBridge.unloadModel()
                loadedToolModelId = null
            }
            if (lastLoadedModelId == modelId) lastLoadedModelId = null
            File(modelsRoot, modelId).deleteRecursively()
        }
        return JSONObject().put("removed", true).put("modelId", modelId)
    }

    private fun removeUserSlot(id: String): JSONObject {
        if (!id.startsWith("user-slot-")) throw LlmOnDeviceException(400, "槽位编号无效", "bad_id")
        synchronized(lock) {
            if (loadedModelId == id) {
                ChatEngine.unloadModel()
                loadedModelId = null
            }
        }
        UserModelSlots.slotRoot(context, id).deleteRecursively()
        File(File(context.filesDir, "speech-packs"), id).deleteRecursively()
        return JSONObject().put("removed", true).put("id", id)
    }

    private fun loadUserTextSlot(modelId: String): JSONObject {
        val meta =
            UserModelSlots.readMeta(context, modelId)
                ?: throw LlmOnDeviceException(404, "还没有这个槽位", "missing_slot")
        val type = meta.optString("type")
        if (type != "text-to-text" && type != "image-text-to-text") {
            throw LlmOnDeviceException(400, "这个槽位不是对话权重", "bad_type")
        }
        val dir = UserModelSlots.slotRoot(context, modelId)
        val file = UserModelSlots.chatWeight(dir)
        if (!file.isFile) throw LlmOnDeviceException(404, "还没有这个槽位", "missing_slot")
        val mmprojFile = UserModelSlots.visionProjection(dir).takeIf { it.isFile }
        if (type == "image-text-to-text" && mmprojFile == null && !meta.optBoolean("mmproj")) {
            throw LlmOnDeviceException(400, "这个槽位还不能识图", "need_mmproj")
        }
        ensureLlmEngineReady()
        val mem = memoryInfo()
        val needMb = file.length() / (1024L * 1024L) + 800L
        if (mem.second > 0 && mem.second < needMb) {
            throw LlmOnDeviceException(507, "当前可用内存不够，请关掉其他应用再试。", "low_avail")
        }
        val arch = meta.optString("arch")
        val profile = UserSlotArch.profile(arch)
        val vision = mmprojFile != null || meta.optBoolean("mmproj")
        val nCtx = UserSlotArch.contextWindow(mem.first, vision)
        val threads = LlmInferTune.threadCount(Runtime.getRuntime().availableProcessors())
        synchronized(lock) {
            ChatEngine.promptProfile(profile)
            ChatEngine.loadModel(file.absolutePath, nCtx, threads, mmprojFile?.absolutePath ?: "")
            loadedModelId = modelId
            lastLoadedModelId = modelId
        }
        emitStatus()
        return JSONObject().put("loaded", true).put("modelId", modelId).put("nCtx", nCtx)
    }

    private fun tryOpenLlmWeight(entry: LlmModelManifest.Entry): LlmSharedWeight? {
        val open = LlmPackInstall.requireOpen()
        return open(context, entry.id, entry.llmFileName(), entry.sha256)
    }

    private fun loadModel(modelId: String): JSONObject {
        if (llmGuard.stuck) {
            throw LlmOnDeviceException(
                503,
                "本机短答无响应，请完全退出应用后再打开。",
                "engine_stuck",
            )
        }
        if (modelId.startsWith("user-slot-")) return loadUserTextSlot(modelId)
        if (LlmModelManifest.isToolModel(modelId)) {
            ensureNeedleEngineReady()
        }
        val manifest =
            LlmModelManifest.find(modelId)
                ?: throw LlmOnDeviceException(404, "还没有这个模型。", "not_installed")
        val attached = tryOpenLlmWeight(manifest)
        val dir = File(modelsRoot, modelId)
        val llmName = manifest.llmFileName()
        val file =
            if (attached != null) {
                null
            } else {
                if (!File(dir, ".installed").exists()) {
                    throw LlmOnDeviceException(404, "还没有这个模型。", "not_installed")
                }
                File(dir, llmName).takeIf { it.isFile }
                    ?: dir.listFiles()?.firstOrNull {
                        it.isFile &&
                            it.name != ".installed" &&
                            (it.name.endsWith(".gguf", ignoreCase = true) ||
                                it.name.endsWith(".cact", ignoreCase = true))
                    }
                    ?: throw LlmOnDeviceException(404, "还没有这个模型。", "not_installed")
            }
        val modelPath = attached?.fdPath ?: file!!.absolutePath
        val modelBytes = file?.length() ?: manifest.sizeBytes
        val modelName = file?.name ?: llmName
        val mem = memoryInfo()
        val gate = LlmModelManifest.loadGateReason(mem.first, mem.second, modelId)
        if (gate == "low_ram" || gate == "low_avail") {
            attached?.close()
            throw LlmOnDeviceException(
                507,
                if (gate == "low_ram") "这台手机内存不够，请改用更轻的一项。"
                else "当前可用内存不够，请关掉其他应用再试。",
                gate,
                OnDeviceLoadFail.format(
                    stage = gate,
                    id = modelId,
                    fileName = modelName,
                    fileBytes = modelBytes,
                    expectedBytes =
                        manifest.packFiles.firstOrNull { it.role == "llm" }?.sizeBytes
                            ?: manifest.sizeBytes,
                    nCtx = LlmModelManifest.nCtxFor(mem.first, modelId),
                    availRamMb = mem.second,
                    totalRamMb = mem.first,
                ),
            )
        }
        val expectedLlmBytes =
            manifest.packFiles.firstOrNull { it.role == "llm" }?.sizeBytes ?: manifest.sizeBytes
        val sizeStage =
            if (attached != null) null
            else OnDeviceLoadFail.fileSizeStage(modelBytes, expectedLlmBytes)
        if (sizeStage != null) {
            attached?.close()
            throw LlmOnDeviceException(
                500,
                OnDeviceLoadFail.HEADLINE_LLM,
                "load_failed",
                OnDeviceLoadFail.format(
                    stage = sizeStage,
                    id = modelId,
                    fileName = modelName,
                    fileBytes = modelBytes,
                    expectedBytes = expectedLlmBytes,
                    availRamMb = mem.second,
                    totalRamMb = mem.first,
                ),
            )
        }
        if (LlmModelManifest.isToolModel(modelId)) {
            ensureNeedleEngineReady()
            val startedAt = SystemClock.elapsedRealtime()
            try {
                synchronized(lock) {
                    ToolModelBridge.loadModel(modelPath, "[]")
                    loadedToolModelId = modelId
                    sharedWeight?.close()
                    sharedWeight = attached
                }
            } catch (e: LlmOnDeviceException) {
                attached?.close()
                throw wrapLoadFail(e, modelId, modelName, modelBytes, 256, 0, mem, expectedLlmBytes)
            }
            OnDeviceRuntimeLog.info(
                "llm",
                "load ok id=$modelId ${SystemClock.elapsedRealtime() - startedAt}ms engine=needle",
            )
            emitStatus()
            return JSONObject().put("loaded", true).put("modelId", modelId).put("nCtx", 256)
        }
        ensureLlmEngineReady()
        val mmprojName = manifest.mmprojFileName()
        val mmproj =
            (if (mmprojName.isNotBlank()) File(dir, mmprojName) else null)?.takeIf { it.isFile }
                ?: dir.listFiles()?.firstOrNull {
                    it.isFile && it.name.startsWith("mmproj", ignoreCase = true) && it.name.endsWith(".gguf", ignoreCase = true)
                }
        val expectedMmproj =
            manifest.packFiles.firstOrNull { it.role == "mmproj" }?.sizeBytes ?: 0L
        if (mmproj != null && expectedMmproj > 0L) {
            val mmStage = OnDeviceLoadFail.fileSizeStage(mmproj.length(), expectedMmproj)
            if (mmStage != null) {
                throw LlmOnDeviceException(
                    500,
                    OnDeviceLoadFail.HEADLINE_LLM,
                    "load_failed",
                    OnDeviceLoadFail.format(
                        stage = "mmproj_size",
                        id = modelId,
                        fileName = mmproj.name,
                        fileBytes = mmproj.length(),
                        expectedBytes = expectedMmproj,
                        availRamMb = mem.second,
                        totalRamMb = mem.first,
                    ),
                )
            }
        }
        var nCtx = LlmModelManifest.nCtxFor(mem.first, modelId)
        if (mmproj != null) nCtx = maxOf(nCtx, 512)
        val threads = LlmInferTune.threadCount(Runtime.getRuntime().availableProcessors())
        OnDeviceRuntimeLog.info(
            "llm",
            "load start id=$modelId nCtx=$nCtx threads=$threads mmproj=${mmproj != null} " +
                "ram=${mem.second}/${mem.first} file=$modelName fileBytes=$modelBytes",
        )
        val startedAt = SystemClock.elapsedRealtime()
        try {
            synchronized(lock) {
                ChatEngine.promptProfile(modelId)
                ChatEngine.loadModel(modelPath, nCtx, threads, mmproj?.absolutePath ?: "")
                loadedModelId = modelId
                lastLoadedModelId = modelId
                sharedWeight?.close()
                sharedWeight = attached
            }
        } catch (e: Throwable) {
            attached?.close()
            OnDeviceRuntimeLog.error(
                "llm",
                "load fail id=$modelId ${SystemClock.elapsedRealtime() - startedAt}ms",
                e,
            )
            if (e is LlmOnDeviceException) {
                throw wrapLoadFail(e, modelId, modelName, modelBytes, nCtx, threads, mem, expectedLlmBytes)
            }
            throw LlmOnDeviceException(
                500,
                OnDeviceLoadFail.HEADLINE_LLM,
                "load_failed",
                OnDeviceLoadFail.format(
                    stage = "throwable",
                    id = modelId,
                    fileName = modelName,
                    fileBytes = modelBytes,
                    expectedBytes = expectedLlmBytes,
                    nCtx = nCtx,
                    threads = threads,
                    availRamMb = mem.second,
                    totalRamMb = mem.first,
                    native = e.message.orEmpty(),
                ),
            )
        }
        val elapsed = SystemClock.elapsedRealtime() - startedAt
        OnDeviceRuntimeLog.info(
            "llm",
            "load ok id=$modelId ${elapsed}ms nCtx=$nCtx vision=${ChatEngine.vision()}",
        )
        llmGuard.noteSuccess()
        emitStatus()
        return JSONObject().put("loaded", true).put("modelId", modelId).put("nCtx", nCtx)
    }

    private fun wrapLoadFail(
        e: LlmOnDeviceException,
        modelId: String,
        fileName: String,
        fileBytes: Long,
        nCtx: Int,
        threads: Int,
        mem: Pair<Long, Long>,
        expectedBytes: Long,
    ): LlmOnDeviceException {
        val raw = e.detail.orEmpty()
        val stage =
            Regex("stage=([^\\s]+)")
                .find(raw)
                ?.groupValues
                ?.getOrNull(1)
                ?: e.code
                ?: "load_failed"
        val native =
            Regex("native=(.*)$")
                .find(raw)
                ?.groupValues
                ?.getOrNull(1)
                ?.trim()
                .orEmpty()
                .ifBlank { raw }
        return LlmOnDeviceException(
            e.status,
            e.message ?: OnDeviceLoadFail.HEADLINE_LLM,
            e.code,
            OnDeviceLoadFail.format(
                stage = stage,
                id = modelId,
                fileName = fileName,
                fileBytes = fileBytes,
                expectedBytes = expectedBytes,
                nCtx = nCtx,
                threads = threads,
                availRamMb = mem.second,
                totalRamMb = mem.first,
                native = native,
            ),
        )
    }

    private fun startLoadAsync(body: JSONObject): JSONObject {
        if (llmBusy) {
            throw LlmOnDeviceException(503, "本机短答正在运行，请稍后再试。", "engine_busy")
        }
        if (llmGuard.stuck) {
            throw LlmOnDeviceException(
                503,
                "本机短答无响应，请完全退出应用后再打开。",
                "engine_stuck",
            )
        }
        val requestId = "load_${System.nanoTime()}"
        val modelId = body.optString("modelId", "").trim()
        executor.execute {
            try {
                val result = loadModel(modelId)
                emitNative(
                    result
                        .put("event", "load")
                        .put("phase", "done")
                        .put("requestId", requestId),
                )
            } catch (e: LlmOnDeviceException) {
                emitNative(
                    OnDeviceLoadFail.putFields(
                        JSONObject()
                            .put("event", "load")
                            .put("phase", "error")
                            .put("requestId", requestId),
                        e.message ?: "设备内模型失败",
                        e.code ?: "ondevice_llm",
                        e.detail,
                    ),
                )
            } catch (e: Throwable) {
                Log.e(TAG, "llm loadAsync failed", e)
                emitNative(
                    OnDeviceLoadFail.putFields(
                        JSONObject()
                            .put("event", "load")
                            .put("phase", "error")
                            .put("requestId", requestId),
                        "设备内模型加载失败",
                        "llm_internal_error",
                        OnDeviceLoadFail.causeDetail(e),
                    ),
                )
            }
        }
        return JSONObject().put("started", true).put("requestId", requestId)
    }

    private fun startChatAsync(body: JSONObject): JSONObject {
        val want = body.optString("modelId", "").trim()
        if (LlmModelManifest.isToolModel(want)) {
            val requestId = "chat_${System.nanoTime()}"
            executor.execute {
                try {
                    val result = chatNeedle(body)
                    emitNative(
                        JSONObject()
                            .put("event", "chat")
                            .put("phase", "done")
                            .put("requestId", requestId)
                            .put("text", result.optString("text"))
                            .put("modelId", result.optString("modelId")),
                    )
                } catch (e: LlmOnDeviceException) {
                    emitNative(
                        OnDeviceLoadFail.putFields(
                            JSONObject()
                                .put("event", "chat")
                                .put("phase", "error")
                                .put("requestId", requestId),
                            e.message ?: "设备内模型失败",
                            e.code ?: "ondevice_llm",
                            e.detail,
                        ),
                    )
                } catch (e: Throwable) {
                    Log.e(TAG, "llm chatAsync needle failed", e)
                    emitNative(
                        OnDeviceLoadFail.putFields(
                            JSONObject()
                                .put("event", "chat")
                                .put("phase", "error")
                                .put("requestId", requestId),
                            e.message ?: "设备内模型异常，请稍后再试",
                            "llm_internal_error",
                            OnDeviceLoadFail.causeDetail(e),
                        ),
                    )
                }
            }
            return JSONObject().put("started", true).put("requestId", requestId)
        }
        if (llmBusy) {
            throw LlmOnDeviceException(503, "本机短答正在运行，请稍后再试。", "engine_busy")
        }
        if (llmGuard.stuck) {
            throw LlmOnDeviceException(
                503,
                "本机短答无响应，请完全退出应用后再打开。",
                "engine_stuck",
            )
        }
        val requestId = "chat_${System.nanoTime()}"
        llmBusy = true
        emitStatus()
        executor.execute {
            try {
                val result = chat(body, stream = true)
                emitNative(
                    JSONObject()
                        .put("event", "chat")
                        .put("phase", "done")
                        .put("requestId", requestId)
                        .put("text", result.optString("text"))
                        .put("modelId", result.optString("modelId")),
                )
            } catch (e: LlmOnDeviceException) {
                emitNative(
                    OnDeviceLoadFail.putFields(
                        JSONObject()
                            .put("event", "chat")
                            .put("phase", "error")
                            .put("requestId", requestId),
                        e.message ?: "设备内模型失败",
                        e.code ?: "ondevice_llm",
                        e.detail,
                    ),
                )
            } catch (e: Throwable) {
                Log.e(TAG, "llm chatAsync failed", e)
                emitNative(
                    OnDeviceLoadFail.putFields(
                        JSONObject()
                            .put("event", "chat")
                            .put("phase", "error")
                            .put("requestId", requestId),
                        e.message ?: "设备内模型异常，请稍后再试",
                        "llm_internal_error",
                        OnDeviceLoadFail.causeDetail(e),
                    ),
                )
            } finally {
                if (llmBusy && !llmGuard.stuck) {
                    llmBusy = false
                    emitStatus()
                }
            }
        }
        return JSONObject().put("started", true).put("requestId", requestId)
    }

    private fun chat(body: JSONObject, stream: Boolean): JSONObject {
        val want = body.optString("modelId", "").trim()
        if (LlmModelManifest.isToolModel(want)) {
            return chatNeedle(body)
        }
        ChatEngine.thinking(body.optBoolean("enableThinking", false))
        val messages = parseMessages(body.optJSONArray("messages"))
        if (messages.isEmpty()) throw LlmOnDeviceException(400, "缺少对话内容")
        if (llmGuard.stuck) {
            throw LlmOnDeviceException(
                503,
                "本机短答无响应，请完全退出应用后再打开。",
                "engine_stuck",
            )
        }
        val modelId = want.ifBlank { getLoadedModelId().orEmpty() }
        val reply = LlmModelManifest.replyTokens(modelId, memoryInfo().first)
        val maxTokens = body.optInt("maxTokens", reply.first).coerceIn(8, reply.second)
        val imageCount = messages.sumOf { it.images.size }
        OnDeviceRuntimeLog.info(
            "llm",
            "chat start model=${want.ifBlank { loadedModelId ?: "-" }} images=$imageCount maxTokens=$maxTokens stream=$stream timeout=${EngineRestartGuard.llmChatTimeoutMs(imageCount)}ms",
        )
        if (imageCount > 0) {
            val target = want.ifBlank { getLoadedModelId().orEmpty() }
            val alreadyOnTarget =
                target.isNotBlank() && getLoadedModelId() == target && ChatEngine.isAvailable()
            if (alreadyOnTarget && !ChatEngine.vision()) {
                OnDeviceRuntimeLog.error(
                    "llm",
                    "chat fail vision_engine_missing loaded=$target",
                )
                throw LlmOnDeviceException(
                    501,
                    "这台手机还不能识图。请先下载带视觉编码的模型包，或用随造官方通道。",
                    "vision_engine_missing",
                )
            }
        }
        val text =
            runLlmChat(want, messages, maxTokens, stream, imageCount)
        return JSONObject().put("text", text).put("modelId", getLoadedModelId().orEmpty())
    }

    private fun chatNeedle(body: JSONObject): JSONObject {
        val modelId = body.optString("modelId", "").trim()
        if (!LlmModelManifest.isToolModel(modelId)) {
            throw LlmOnDeviceException(400, "未知模型", "unknown_model")
        }
        val messages = parseMessages(body.optJSONArray("messages"))
        if (messages.isEmpty()) throw LlmOnDeviceException(400, "缺少对话内容")
        ensureNeedleEngineReady()
        val reply = LlmModelManifest.replyTokens(modelId, 0)
        val maxTokens = body.optInt("maxTokens", reply.first).coerceIn(8, reply.second)
        val tools = body.optJSONArray("tools")?.toString() ?: "[]"
        val input =
            messages.lastOrNull { it.role == "user" }?.text?.trim().orEmpty().ifBlank {
                messages.last().text
            }
        if (loadedToolModelId != modelId || !ToolModelBridge.isAvailable()) {
            loadModel(modelId)
        }
        val text = synchronized(lock) { ToolModelBridge.completeModel(input, tools, maxTokens) }
        return JSONObject()
            .put("text", LlmChatReply.requireNonEmpty(text))
            .put("modelId", modelId)
    }

    private fun runLlmChat(
        want: String,
        messages: List<LlmChatMessage>,
        maxTokens: Int,
        stream: Boolean,
        imageCount: Int,
    ): String {
        llmBusy = true
        emitStatus()
        val startedAt = SystemClock.elapsedRealtime()
        try {
            return try {
                val result =
                    TimedCalls.run(
                        executor,
                        EngineRestartGuard.llmChatTimeoutMs(imageCount),
                        EngineRestartGuard.llmChatGraceMs(imageCount),
                    ) {
                        chatOnce(want, messages, maxTokens, stream)
                    }
                llmGuard.noteSuccess()
                OnDeviceRuntimeLog.info(
                    "llm",
                    "chat ok ${SystemClock.elapsedRealtime() - startedAt}ms chars=${result.length} id=${loadedModelId ?: "-"}",
                )
                result
            } catch (e: TimeoutException) {
                throwChatTimeout(e, startedAt, imageCount)
            } catch (e: LlmOnDeviceException) {
                if (!isRecoverableLlmError(e)) {
                    OnDeviceRuntimeLog.error(
                        "llm",
                        "chat fail ${SystemClock.elapsedRealtime() - startedAt}ms code=${e.code} ${e.message}",
                    )
                    throw e
                }
                OnDeviceRuntimeLog.warn(
                    "llm",
                    "chat recover ${SystemClock.elapsedRealtime() - startedAt}ms code=${e.code}",
                    e,
                )
                recoverLlmChat(want, messages, maxTokens, stream, imageCount)
            } catch (e: Throwable) {
                OnDeviceRuntimeLog.error(
                    "llm",
                    "chat crash ${SystemClock.elapsedRealtime() - startedAt}ms",
                    e,
                )
                Log.e(TAG, "llm chat crashed", e)
                recoverLlmChat(want, messages, maxTokens, stream, imageCount)
            }
        } finally {
            if (!llmGuard.stuck) {
                llmBusy = false
            }
            emitStatus()
        }
    }

    private fun reapAbandoned(timeout: TimeoutException) {
        val future = (timeout as? AbandonedCallException)?.future ?: return
        executor.execute {
            try {
                future.get()
            } catch (e: Throwable) {
                Log.w(TAG, "llm abandoned call ended: ${e.message}")
            }
            try {
                forceUnloadLlm("reap")
                llmGuard.noteSuccess()
            } catch (e: Throwable) {
                Log.e(TAG, "llm reap unload failed", e)
            } finally {
                llmBusy = false
                emitStatus()
            }
        }
    }

    private fun throwChatTimeout(
        e: TimeoutException,
        startedAt: Long,
        imageCount: Int,
    ): Nothing {
        val limitMs =
            EngineRestartGuard.llmChatTimeoutMs(imageCount) +
                EngineRestartGuard.llmChatGraceMs(imageCount)
        OnDeviceRuntimeLog.error(
            "llm",
            "chat timeout ${SystemClock.elapsedRealtime() - startedAt}ms limit=${limitMs}ms images=$imageCount",
        )
        Log.e(TAG, "llm chat timed out images=$imageCount")
        llmGuard.markStuck()
        try {
            ChatEngine.cancelRun()
        } catch (cancelErr: Throwable) {
            Log.w(TAG, "llm cancel after timeout failed", cancelErr)
        }
        reapAbandoned(e)
        if (imageCount > 0) {
            throw LlmOnDeviceException(
                503,
                "识图还在处理。请稍等再试，或换一张小一点的图。",
                "vision_timeout",
            )
        }
        throw LlmOnDeviceException(
            503,
            "本机短答无响应，请完全退出应用后再打开。",
            "engine_stuck",
        )
    }

    private fun recoverLlmChat(
        want: String,
        messages: List<LlmChatMessage>,
        maxTokens: Int,
        stream: Boolean,
        imageCount: Int,
    ): String {
        forceUnloadLlm("recover")
        emitStatus()
        if (!llmGuard.canRestart()) {
            OnDeviceRuntimeLog.error("llm", "chat recover skipped needs_manual_start")
            throw LlmOnDeviceException(
                503,
                "本机短答已停止，请到设置 → 设备内模型手动启动。",
                "needs_manual_start",
            )
        }
        llmGuard.noteRestart()
        val startedAt = SystemClock.elapsedRealtime()
        return try {
            val result =
                TimedCalls.run(
                    executor,
                    EngineRestartGuard.llmChatTimeoutMs(imageCount),
                    EngineRestartGuard.llmChatGraceMs(imageCount),
                ) {
                    chatOnce(want, messages, maxTokens, stream)
                }
            llmGuard.noteSuccess()
            OnDeviceRuntimeLog.info(
                "llm",
                "chat recover ok chars=${result.length} id=${loadedModelId ?: "-"}",
            )
            result
        } catch (e: TimeoutException) {
            throwChatTimeout(e, startedAt, imageCount)
        } catch (e: Throwable) {
            Log.e(TAG, "llm chat recover failed", e)
            OnDeviceRuntimeLog.error("llm", "chat recover fail", e)
            forceUnloadLlm("recover-fail")
            throw LlmOnDeviceException(
                503,
                "本机短答已停止，请到设置 → 设备内模型手动启动。",
                "needs_manual_start",
            )
        }
    }

    private fun chatOnce(
        want: String,
        messages: List<LlmChatMessage>,
        maxTokens: Int,
        stream: Boolean,
    ): String {
        val target =
            LlmChatTarget.resolve(
                want,
                if (ChatEngine.isAvailable()) loadedModelId else null,
                lastLoadedModelId,
                installedChatIds(),
            )
        if (target.isBlank()) {
            throw LlmOnDeviceException(503, "设备内模型还没准备好。", "not_loaded")
        }
        if (loadedModelId != target || !ChatEngine.isAvailable()) {
            loadModel(target)
        }
        if (messages.any { it.images.isNotEmpty() } && !ChatEngine.vision()) {
            throw LlmOnDeviceException(
                501,
                "这台手机还不能识图。请先下载带视觉编码的模型包，或用随造官方通道。",
                "vision_engine_missing",
            )
        }
        LlmHost.note(context, "llm_chat model=$target")
        try {
            return if (stream) {
                ChatEngine.completeStream(messages, maxTokens) { token ->
                    emitNative(
                        JSONObject()
                            .put("event", "token")
                            .put("text", token)
                            .put("modelId", loadedModelId ?: ""),
                    )
                }
            } else {
                ChatEngine.complete(messages, maxTokens)
            }
        } finally {
            LlmHost.clearNote(context)
        }
    }

    private fun isRecoverableLlmError(e: LlmOnDeviceException): Boolean {
        if (e.status == 400 || e.status == 404) return false
        val code = e.code.orEmpty()
        if (code == "engine_stuck" || code == "vision_timeout" || code == "needs_manual_start" ||
            code == "not_installed" || code == "not_loaded" || code == "vision_engine_missing" ||
            code == "engine_missing" || code == "abi" || code == "low_ram" || code == "low_avail" ||
            code == "engine_busy"
        ) {
            return false
        }
        return e.status >= 500 || code == "load_failed"
    }

    private fun emitStatus() {
        emitNative(
            JSONObject()
                .put("event", "status")
                .put("loadedModelId", getLoadedModelId().orEmpty())
                .put("llmStuck", llmGuard.stuck)
                .put("llmBusy", llmBusy),
        )
    }

    private fun parseMessages(arr: JSONArray?): List<LlmChatMessage> {
        if (arr == null) return emptyList()
        val out = mutableListOf<LlmChatMessage>()
        for (i in 0 until arr.length()) {
            val item = arr.optJSONObject(i) ?: continue
            val role = item.optString("role", "user")
            val content = item.opt("content")
            val images = mutableListOf<ByteArray>()
            val text =
                when (content) {
                    is String -> content
                    is JSONArray -> {
                        val sb = StringBuilder()
                        for (j in 0 until content.length()) {
                            val part = content.opt(j)
                            if (part is String) {
                                if (sb.isNotEmpty()) sb.append('\n')
                                sb.append(part)
                            } else if (part is JSONObject) {
                                val partText = part.optString("text")
                                if (partText.isNotBlank()) {
                                    if (sb.isNotEmpty()) sb.append('\n')
                                    sb.append(partText)
                                }
                                val url =
                                    when {
                                        part.optString("type") == "image_url" ->
                                            part.optJSONObject("image_url")?.optString("url").orEmpty()
                                        part.optString("type") == "image" -> part.optString("image")
                                        else -> ""
                                    }
                                decodeDataUrlImage(url)?.let { images.add(it) }
                            }
                        }
                        sb.toString()
                    }
                    else -> item.optString("content", "")
                }
            if (text.isNotBlank() || images.isNotEmpty()) {
                out.add(LlmChatMessage(role, text, images.take(2)))
            }
        }
        return out
    }

    private fun decodeDataUrlImage(url: String): ByteArray? {
        val trimmed = url.trim()
        if (!trimmed.startsWith("data:image/", ignoreCase = true)) return null
        val marker = "base64,"
        val idx = trimmed.indexOf(marker, ignoreCase = true)
        if (idx < 0) return null
        return try {
            android.util.Base64.decode(trimmed.substring(idx + marker.length), android.util.Base64.DEFAULT)
        } catch (_: Exception) {
            null
        }
    }

    private fun cancelDownload(modelId: String): JSONObject {
        synchronized(downloadLock) {
            if (modelId.isNotBlank() && activeDownloadModelId != modelId) {
                return JSONObject().put("canceled", false).put("modelId", modelId)
            }
            val cancelAll = LlmPackInstall.requireCancelAll()
            val cancel = LlmPackInstall.requireCancel()
            if (modelId.isBlank()) cancelAll() else cancel(modelId)
            activeDownloadModelId = null
        }
        return JSONObject().put("canceled", true).put("modelId", modelId)
    }

    private fun engineStatus(packId: String): JSONObject =
        when (packId) {
            ToolModelBridge.PACK_ID -> ToolModelBridge.statusJson(context)
            else -> ChatEngine.statusJson(context)
        }

    private fun startEngineDownloadAsync(packId: String) {
        if (packId != ChatEngine.PACK_ID && packId != ToolModelBridge.PACK_ID) {
            throw LlmOnDeviceException(400, "未知引擎", "unknown_engine")
        }
        val needle = packId == ToolModelBridge.PACK_ID
        if (needle) {
            needleEngineDownloadRunning = true
            needleEngineDownloadCanceled = false
        } else {
            llmEngineDownloadRunning = true
            llmEngineDownloadCanceled = false
        }
        executor.execute {
            try {
                if (needle) ensureNeedleEngineReady() else ensureLlmEngineReady()
                emitNative(JSONObject().put("event", "done").put("packId", packId))
            } catch (e: Throwable) {
                val canceled =
                    (needle && needleEngineDownloadCanceled) ||
                        (!needle && llmEngineDownloadCanceled) ||
                        e is java.io.InterruptedIOException ||
                        e.message == "Canceled"
                if (canceled) {
                    emitNative(
                        JSONObject()
                            .put("event", "error")
                            .put("packId", packId)
                            .put("error", "已取消")
                            .put("code", "canceled"),
                    )
                } else {
                    Log.e(TAG, "engine download failed packId=$packId", e)
                    emitNative(
                        JSONObject()
                            .put("event", "error")
                            .put("packId", packId)
                            .put("error", e.message ?: "引擎下载失败，请再试。")
                            .put("code", (e as? LlmOnDeviceException)?.code ?: "ondevice_llm"),
                    )
                }
            } finally {
                if (needle) {
                    needleEngineDownloadRunning = false
                    needleEngineDownloadCanceled = false
                } else {
                    llmEngineDownloadRunning = false
                    llmEngineDownloadCanceled = false
                }
            }
        }
    }

    private fun cancelEngineDownloadRpc(packId: String): JSONObject {
        val needle = packId == ToolModelBridge.PACK_ID
        val running = if (needle) needleEngineDownloadRunning else llmEngineDownloadRunning
        if (!running) return JSONObject().put("canceled", false).put("packId", packId)
        if (needle) {
            needleEngineDownloadCanceled = true
            ToolModelBridge.cancelEngine()
        } else {
            llmEngineDownloadCanceled = true
            ChatEngine.cancelEngine()
        }
        return JSONObject().put("canceled", true).put("packId", packId)
    }

    private fun removeEngineRpc(packId: String): JSONObject {
        when (packId) {
            ToolModelBridge.PACK_ID -> {
                cancelEngineDownloadRpc(packId)
                synchronized(lock) {
                    ToolModelBridge.unloadModel()
                    loadedToolModelId = null
                }
                ToolModelBridge.removeEngine(context)
            }
            ChatEngine.PACK_ID -> {
                cancelEngineDownloadRpc(packId)
                forceUnloadLlm("remove-engine")
                ChatEngine.removeEngine(context)
            }
            else -> throw LlmOnDeviceException(400, "未知引擎", "unknown_engine")
        }
        emitStatus()
        return JSONObject().put("removed", true).put("packId", packId)
    }

    private fun ensureLlmEngineReady() {
        synchronized(engineReadyLock) {
            if (ChatEngine.isInstalled(context)) {
                ChatEngine.ensureReady(context)
                return
            }
            if (
                ChatEngine.importPack(context) { received, total ->
                    emitProgress(ChatEngine.PACK_ID, received, total)
                }
            ) {
                ChatEngine.ensureReady(context)
                return
            }
            llmEngineDownloadRunning = true
            try {
                ChatEngine.downloadEngine(context, { llmEngineDownloadCanceled }) { received, total ->
                    emitProgress(ChatEngine.PACK_ID, received, total)
                }
            } finally {
                llmEngineDownloadRunning = false
            }
        }
    }

    private fun ensureNeedleEngineReady() {
        synchronized(engineReadyLock) {
            if (ToolModelBridge.isInstalled(context)) {
                ToolModelBridge.ensureReady(context)
                return
            }
            if (
                ToolModelBridge.importPack(context) { received, total ->
                    emitProgress(ToolModelBridge.PACK_ID, received, total)
                }
            ) {
                ToolModelBridge.ensureReady(context)
                return
            }
            needleEngineDownloadRunning = true
            try {
                ToolModelBridge.downloadEngine(
                    context,
                    { needleEngineDownloadCanceled },
                ) { received, total ->
                    emitProgress(ToolModelBridge.PACK_ID, received, total)
                }
            } finally {
                needleEngineDownloadRunning = false
            }
        }
    }

    private fun memoryInfo(): Pair<Long, Long> {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val info = ActivityManager.MemoryInfo()
        am.getMemoryInfo(info)
        return (info.totalMem / (1024 * 1024)) to (info.availMem / (1024 * 1024))
    }

    private fun emitProgress(packId: String, received: Long, total: Long) {
        emitNative(
            JSONObject()
                .put("event", "progress")
                .put("packId", packId)
                .put("modelId", packId)
                .put("received", received)
                .put("total", total),
        )
    }

    private fun emitNative(event: JSONObject) {
        try {
            onNativeEvent?.invoke(event)
        } catch (e: Throwable) {
            Log.e(TAG, "onNativeEvent failed", e)
        }
    }

    private val migrationPrefs =
        context.getSharedPreferences(MIGRATION_PREFS, Context.MODE_PRIVATE)

    private fun migrateLegacyCatalogIfNeeded() {
        if (migrationPrefs.getString(MIGRATION_KEY, "") == "1") return
        migrateLegacyCatalog()
    }

    /** Purge retired Qwen 2.5 / Qwen3 catalog folders (idempotent). */
    private fun migrateLegacyCatalog(): JSONObject {
        val removed = JSONArray()
        for (legacyId in LlmModelManifest.LEGACY_CATALOG_IDS) {
            val dir = File(modelsRoot, legacyId)
            if (!dir.exists()) continue
            val hadMarker = File(dir, ".installed").exists()
            if (hadMarker || dir.isDirectory) {
                removeModel(legacyId)
                removed.put(legacyId)
            }
        }
        migrationPrefs.edit().putString(MIGRATION_KEY, "1").apply()
        return JSONObject().put("removed", removed)
    }

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(
        status: Int,
        message: String,
        code: String? = null,
        detail: String? = null,
    ): String {
        val b = OnDeviceLoadFail.putFields(JSONObject(), message, code, detail)
        return JSONObject().put("ok", false).put("status", status).put("body", b).toString()
    }

    companion object {
        private const val TAG = "LlmOnDevice"
        private const val MIGRATION_PREFS = "pocket.llm.ondevice"
        private const val MIGRATION_KEY = "pocket.llm.ondevice.migrated-qwen35.v1"
        @Volatile
        var instance: LlmOnDeviceCore? = null
            private set
    }
}
