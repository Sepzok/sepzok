package app.sepzok.runtime.image

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import android.os.StatFs
import android.util.Log
import app.sepzok.plugin.ImageEngine
import app.sepzok.plugin.ImageHost
import app.sepzok.plugin.ImagePackInstall
import app.sepzok.plugin.ImageRuntime
import app.sepzok.runtime.ondevice.OnDeviceLoadFail
import app.sepzok.runtime.ondevice.OnDeviceRuntimeLog
import app.sepzok.runtime.ondevice.UserModelSlots
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class ImageOnDeviceCore(
    appContext: Context,
    private val onNativeEvent: ((JSONObject) -> Unit)? = null,
) : ImageRuntime {
    private val context = appContext.applicationContext
    private val executor = Executors.newCachedThreadPool()
    private val lock = Any()
    private val downloadLock = Any()
    private var activeDownloadPackId: String? = null
    @Volatile private var engineDownloadRunning = false
    @Volatile private var engineDownloadCanceled = false
    private var loadedPackId: String? = null
    private val imageBusy = AtomicBoolean(false)
    private val engineReadyLock = Any()
    private val engineProgressPackId = ImageEngine.PACK_ID

    private val packsRoot: File
        get() = File(context.filesDir, "ondevice-image-packs").also { it.mkdirs() }

    init {
        instance = this
    }

    override fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "available" -> ok(availableBody())
                "engine" -> ok(engineBody())
                "downloadEngine" -> {
                    startEngineDownloadAsync()
                    ok(JSONObject().put("started", true).put("packId", engineProgressPackId))
                }
                "cancelEngineDownload" -> ok(cancelEngineDownload())
                "removeEngine" -> ok(removeEngine())
                "downloadAndReady" -> {
                    val packId = body.optString("packId", "").trim()
                    if (packId.isEmpty()) return err(400, "缺少出图模型", "unknown_pack")
                    startDownloadAsync(packId)
                    ok(JSONObject().put("started", true).put("packId", packId))
                }
                "cancelDownload" -> ok(cancelDownload(body.optString("packId", "").trim()))
                "remove" -> ok(removePack(body.optString("packId", "").trim()))
                "load" -> ok(loadPackRpc(body.optString("packId", "").trim()))
                "loadAsync" -> ok(startLoadAsync(body))
                "unload" -> ok(unloadPackRpc(body.optString("packId", "").trim()))
                "generate" -> ok(generate(body))
                "generateAsync" -> ok(startGenerateAsync(body))
                else -> err(400, "未知方法：$method")
            }
        } catch (e: ImageOnDeviceException) {
            err(e.status, e.message ?: "本机出图失败", e.code, e.detail)
        } catch (e: Throwable) {
            Log.e(TAG, "imageRpc failed", e)
            err(500, "本机出图异常，请稍后再试", "image_internal", e.message)
        }
    }

    override fun shutdown() {
        cancelDownload("")
        synchronized(lock) { ImageEngine.unloadModel() }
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
            .put("available", ImageHost.requireCap() && arm64)
            .put("packs", arr)
            .put("abi", abi)
            .put("totalRamMb", mem.first)
            .put("availMb", mem.second)
            .put("engineLinked", ImageEngine.isLinked(context))
            .put("engineInstalled", ImageEngine.isInstalled(context))
            .put("loadedPackId", synchronized(lock) { loadedPackId.orEmpty() })
            .put("imageBusy", imageBusy.get())
    }

    private fun engineBody(): JSONObject = ImageEngine.statusJson(context)

    private fun installedIds(): List<String> {
        val out = mutableListOf<String>()
        packsRoot.listFiles()?.forEach { dir ->
            if (dir.isDirectory && File(dir, ".installed").exists()) {
                out.add(dir.name)
            }
        }
        return out
    }

    private fun startDownloadAsync(packId: String) {
        ImagePackInstall.requireNoteStart()(context, packId)
        executor.execute {
            try {
                downloadAndInstall(packId)
                emitNative(JSONObject().put("event", "done").put("packId", packId))
            } catch (e: Throwable) {
                if (e is java.io.InterruptedIOException || e.message == "Canceled") {
                    emitNative(
                        JSONObject()
                            .put("event", "error")
                            .put("packId", packId)
                            .put("error", "已取消")
                            .put("code", "canceled"),
                    )
                    return@execute
                }
                Log.e(TAG, "download failed packId=$packId", e)
                val code = (e as? ImageOnDeviceException)?.code ?: "ondevice_image"
                emitNative(
                    JSONObject()
                        .put("event", "error")
                        .put("packId", packId)
                        .put("error", e.message ?: "文件不完整，请再试一次。")
                        .put("code", code),
                )
            } finally {
                synchronized(downloadLock) {
                    if (activeDownloadPackId == packId) {
                        activeDownloadPackId = null
                    }
                }
                ImagePackInstall.requireNoteStop()(context)
            }
        }
    }

    fun downloadAndInstall(packId: String) {
        val manifest =
            ImageModelManifest.find(packId)
                ?: throw ImageOnDeviceException(400, "没有这个出图模型。", "unknown_pack")
        val abi = Build.SUPPORTED_ABIS.firstOrNull().orEmpty()
        if (!abi.contains("arm64", ignoreCase = true)) {
            throw ImageOnDeviceException(501, "这台手机目前不适合本机出图。", "abi")
        }
        ensureEngineReady()
        val mem = memoryInfo()
        if (mem.first > 0 && mem.first < manifest.minTotalRamMb) {
            throw ImageOnDeviceException(507, "这台手机内存不够，装不了这个出图模型。", "low_ram")
        }
        synchronized(downloadLock) { activeDownloadPackId = packId }
        val download = ImagePackInstall.requireDownload()
        download(
            context.filesDir,
            manifest.toSpec(),
            { false },
        ) { received, total ->
            emitProgress(packId, received, total)
        }
    }

    private fun removePack(packId: String): JSONObject {
        if (packId.isBlank()) throw ImageOnDeviceException(400, "缺少出图模型", "unknown_pack")
        beginBusy()
        try {
            cancelDownload(packId)
            synchronized(lock) {
                if (loadedPackId == packId) {
                    ImageEngine.unloadModel()
                    loadedPackId = null
                }
                File(packsRoot, packId).deleteRecursively()
            }
            emitStatus()
            return JSONObject().put("removed", true).put("packId", packId)
        } finally {
            imageBusy.set(false)
        }
    }

    override fun getLoadedPackId(): String = synchronized(lock) { loadedPackId.orEmpty() }

    override fun releaseLoaded(): Boolean {
        if (!imageBusy.compareAndSet(false, true)) {
            OnDeviceRuntimeLog.info("image", "unload skipped reason=release busy=true")
            return false
        }
        try {
            val released =
                synchronized(lock) {
                    if (loadedPackId == null) {
                        false
                    } else {
                        ImageEngine.unloadModel()
                        loadedPackId = null
                        true
                    }
                }
            if (released) {
                OnDeviceRuntimeLog.info("image", "unload reason=release")
                emitStatus()
            }
            return released
        } finally {
            imageBusy.set(false)
        }
    }

    private fun loadPackRpc(packId: String): JSONObject {
        if (packId.isBlank()) throw ImageOnDeviceException(400, "缺少出图模型", "unknown_pack")
        beginBusy()
        emitStatus()
        try {
            loadPack(packId)
        } finally {
            imageBusy.set(false)
        }
        emitStatus()
        return availableBody().put("loaded", true).put("packId", packId)
    }

    private fun unloadPackRpc(packId: String): JSONObject {
        if (packId.isBlank()) throw ImageOnDeviceException(400, "缺少出图模型", "unknown_pack")
        beginBusy()
        try {
            synchronized(lock) {
                if (loadedPackId == packId) {
                    ImageEngine.unloadModel()
                    loadedPackId = null
                }
            }
            OnDeviceRuntimeLog.info("image", "unload reason=manual pack=$packId")
            emitStatus()
            return availableBody().put("unloaded", true).put("packId", packId)
        } finally {
            imageBusy.set(false)
        }
    }

    private fun startLoadAsync(body: JSONObject): JSONObject {
        val requestId = UUID.randomUUID().toString()
        val packId = body.optString("packId", "").trim()
        executor.execute {
            try {
                val result = loadPackRpc(packId)
                emitNative(
                    result
                        .put("event", "load")
                        .put("phase", "done")
                        .put("requestId", requestId),
                )
            } catch (e: ImageOnDeviceException) {
                emitNative(
                    OnDeviceLoadFail.putFields(
                        JSONObject()
                            .put("event", "load")
                            .put("phase", "error")
                            .put("requestId", requestId)
                            .put("packId", packId),
                        e.message ?: OnDeviceLoadFail.HEADLINE_IMAGE,
                        e.code ?: "ondevice_image",
                        e.detail,
                    ),
                )
            } catch (e: Throwable) {
                Log.e(TAG, "image loadAsync failed", e)
                emitNative(
                    OnDeviceLoadFail.putFields(
                        JSONObject()
                            .put("event", "load")
                            .put("phase", "error")
                            .put("requestId", requestId)
                            .put("packId", packId),
                        OnDeviceLoadFail.HEADLINE_IMAGE,
                        "image_internal",
                        OnDeviceLoadFail.causeDetail(e),
                    ),
                )
            }
        }
        return JSONObject().put("started", true).put("requestId", requestId).put("packId", packId)
    }

    private fun loadUserImageSlot(packId: String) {
        val meta =
            UserModelSlots.readMeta(context, packId)
                ?: throw ImageOnDeviceException(404, "还没有这个槽位", "missing_slot")
        if (meta.optString("type") != "text-to-image") {
            throw ImageOnDeviceException(400, "这个槽位不是出图权重", "bad_type")
        }
        val file = UserModelSlots.imageWeight(UserModelSlots.slotRoot(context, packId))
        if (!file.isFile) throw ImageOnDeviceException(404, "还没有这个槽位", "missing_slot")
        val mem = memoryInfo()
        val needMb = file.length() / (1024L * 1024L) + 600L
        if (mem.second > 0 && mem.second < needMb) {
            throw ImageOnDeviceException(507, "当前可用内存不够，请关掉其他应用再试。", "low_avail")
        }
        ensureEngineReady()
        val threads = Runtime.getRuntime().availableProcessors().coerceIn(1, 8)
        synchronized(lock) {
            ImageEngine.loadModel(file.absolutePath, threads)
            loadedPackId = packId
        }
        emitStatus()
    }

    private fun loadPack(packId: String) {
        if (packId.startsWith("user-slot-")) {
            loadUserImageSlot(packId)
            return
        }
        ensureEngineReady()
        val dir = File(packsRoot, packId)
        if (!File(dir, ".installed").exists()) {
            throw ImageOnDeviceException(404, "还没有这个出图模型。", "not_installed")
        }
        val manifest =
            ImageModelManifest.find(packId)
                ?: throw ImageOnDeviceException(404, "还没有这个出图模型。", "not_installed")
        val file =
            File(dir, manifest.fileName).takeIf { it.isFile }
                ?: throw ImageOnDeviceException(404, "还没有这个出图模型。", "not_installed")
        val mem = memoryInfo()
        val sizeStage = OnDeviceLoadFail.fileSizeStage(file.length(), manifest.sizeBytes)
        if (sizeStage != null) {
            throw ImageOnDeviceException(
                500,
                OnDeviceLoadFail.HEADLINE_IMAGE,
                "load_failed",
                OnDeviceLoadFail.format(
                    stage = sizeStage,
                    id = packId,
                    fileName = file.name,
                    fileBytes = file.length(),
                    expectedBytes = manifest.sizeBytes,
                    availRamMb = mem.second,
                    totalRamMb = mem.first,
                ),
            )
        }
        val threads = Runtime.getRuntime().availableProcessors().coerceIn(1, 8)
        OnDeviceRuntimeLog.info("image", "load start id=$packId threads=$threads file=${file.name}")
        try {
            synchronized(lock) {
                ImageEngine.loadModel(file.absolutePath, threads)
                loadedPackId = packId
            }
        } catch (e: ImageOnDeviceException) {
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
            throw ImageOnDeviceException(
                e.status,
                e.message ?: OnDeviceLoadFail.HEADLINE_IMAGE,
                e.code,
                OnDeviceLoadFail.format(
                    stage = stage,
                    id = packId,
                    fileName = file.name,
                    fileBytes = file.length(),
                    expectedBytes = manifest.sizeBytes,
                    threads = threads,
                    availRamMb = mem.second,
                    totalRamMb = mem.first,
                    native = native,
                ),
            )
        }
        OnDeviceRuntimeLog.info("image", "load ok id=$packId")
    }

    private fun startGenerateAsync(body: JSONObject): JSONObject {
        val requestId = UUID.randomUUID().toString()
        val parsed = ImageGenParams.parse(body)
        beginBusy()
        emitStatus()
        executor.execute {
            try {
                val result = generateParsed(parsed, requestId)
                emitNative(
                    result
                        .put("event", "generate")
                        .put("phase", "done")
                        .put("requestId", requestId),
                )
            } catch (e: ImageOnDeviceException) {
                emitNative(
                    OnDeviceLoadFail.putFields(
                        JSONObject()
                            .put("event", "generate")
                            .put("phase", "error")
                            .put("requestId", requestId),
                        e.message ?: "本机出图失败",
                        e.code ?: "ondevice_image",
                        e.detail,
                    ),
                )
            } catch (e: Throwable) {
                Log.e(TAG, "image generateAsync failed", e)
                emitNative(
                    OnDeviceLoadFail.putFields(
                        JSONObject()
                            .put("event", "generate")
                            .put("phase", "error")
                            .put("requestId", requestId),
                        "本机出图失败，请再试一次。",
                        "image_internal",
                        OnDeviceLoadFail.causeDetail(e),
                    ),
                )
            } finally {
                imageBusy.set(false)
                emitStatus()
            }
        }
        return JSONObject()
            .put("started", true)
            .put("requestId", requestId)
            .put("packId", parsed.packId)
    }

    private fun generate(body: JSONObject): JSONObject {
        return generateParsed(ImageGenParams.parse(body), requestId = "")
    }

    private fun generateParsed(req: ImageGenRequest, requestId: String): JSONObject {
        ImageEngine.ensureReady(context)
        val currentPackId = synchronized(lock) { loadedPackId }
        if (currentPackId != req.packId || !ImageEngine.isAvailable()) {
            throw ImageOnDeviceException(409, "出图模型还没准备好。", "not_loaded")
        }
        if (requestId.isEmpty()) {
            beginBusy()
            emitStatus()
        }
        try {
            val (png, usedSeed) =
                ImageEngine.generate(
                    req.prompt,
                    req.negativePrompt,
                    req.size,
                    req.size,
                    req.steps,
                    req.cfg,
                    req.seed,
                ) { step, steps, previewPng ->
                    if (requestId.isEmpty()) return@generate
                    emitNative(
                        JSONObject()
                            .put("event", "generate")
                            .put("phase", "step")
                            .put("requestId", requestId)
                            .put("step", step)
                            .put("steps", steps)
                            .put("pngBase64", previewPng),
                    )
                }
            return JSONObject()
                .put("pngBase64", png)
                .put("packId", req.packId)
                .put("seed", usedSeed)
                .put("steps", req.steps)
                .put("cfg", req.cfg.toDouble())
        } finally {
            if (requestId.isEmpty()) {
                imageBusy.set(false)
                emitStatus()
            }
        }
    }

    private fun beginBusy() {
        if (!imageBusy.compareAndSet(false, true)) {
            throw ImageOnDeviceException(503, "本机出图正在运行，请稍后再试。", "engine_busy")
        }
    }

    private fun cancelDownload(packId: String): JSONObject {
        synchronized(downloadLock) {
            val cancelEngine = packId.isBlank() || packId == engineProgressPackId
            if (cancelEngine && engineDownloadRunning) {
                engineDownloadCanceled = true
                ImageEngine.cancelEngine()
            }
            if (packId.isBlank()) {
                ImagePackInstall.requireCancelAll()()
                activeDownloadPackId = null
                return JSONObject().put("canceled", true).put("packId", packId)
            }
            if (packId != engineProgressPackId && activeDownloadPackId != packId) {
                if (!(cancelEngine && engineDownloadRunning)) {
                    return JSONObject().put("canceled", false).put("packId", packId)
                }
                return JSONObject().put("canceled", true).put("packId", packId)
            }
            if (packId != engineProgressPackId) {
                ImagePackInstall.requireCancel()(packId)
                activeDownloadPackId = null
            }
        }
        return JSONObject().put("canceled", true).put("packId", packId)
    }

    private fun startEngineDownloadAsync() {
        if (engineDownloadRunning) return
        engineDownloadRunning = true
        engineDownloadCanceled = false
        executor.execute {
            try {
                ensureEngineReady()
                emitNative(
                    JSONObject()
                        .put("event", "done")
                        .put("packId", engineProgressPackId),
                )
            } catch (e: Throwable) {
                if (engineDownloadCanceled || e is java.io.InterruptedIOException || e.message == "Canceled") {
                    emitNative(
                        JSONObject()
                            .put("event", "error")
                            .put("packId", engineProgressPackId)
                            .put("error", "已取消")
                            .put("code", "canceled"),
                    )
                } else {
                    Log.e(TAG, "engine download failed", e)
                    val message =
                        (e as? ImageOnDeviceException)?.message ?: e.message ?: "出图引擎下载失败，请再试。"
                    emitNative(
                        JSONObject()
                            .put("event", "error")
                            .put("packId", engineProgressPackId)
                            .put("error", message)
                            .put("code", (e as? ImageOnDeviceException)?.code ?: "ondevice_image"),
                    )
                }
            } finally {
                engineDownloadRunning = false
                engineDownloadCanceled = false
            }
        }
    }

    private fun cancelEngineDownload(): JSONObject {
        if (!engineDownloadRunning) {
            return JSONObject().put("canceled", false)
        }
        engineDownloadCanceled = true
        ImageEngine.cancelEngine()
        return JSONObject().put("canceled", true)
    }

    private fun removeEngine(): JSONObject {
        cancelDownload(engineProgressPackId)
        synchronized(lock) {
            ImageEngine.unloadModel()
            loadedPackId = null
            ImageEngine.removeEngine(context)
        }
        emitStatus()
        return JSONObject().put("removed", true).put("packId", engineProgressPackId)
    }

    private fun ensureEngineReady() {
        synchronized(engineReadyLock) {
            if (ImageEngine.isInstalled(context)) {
                ImageEngine.ensureReady(context)
                return
            }
            if (
                ImageEngine.importPack(context) { received, total ->
                    emitProgress(engineProgressPackId, received, total)
                }
            ) {
                ImageEngine.ensureReady(context)
                return
            }
            ensureFreeSpace(ImageEngine.minAvailMb)
            engineDownloadRunning = true
            try {
                ImageEngine.downloadEngine(context, { engineDownloadCanceled }) { received, total ->
                    emitProgress(engineProgressPackId, received, total)
                }
            } finally {
                engineDownloadRunning = false
            }
        }
    }

    private fun ensureFreeSpace(minAvailMb: Long) {
        if (minAvailMb <= 0) return
        val stat = StatFs(context.filesDir.path)
        val availMb = stat.availableBytes / (1024 * 1024)
        if (availMb < minAvailMb) {
            throw ImageOnDeviceException(507, "存储空间不足，请清理后再试。", "low_storage")
        }
    }

    private fun memoryInfo(): Pair<Long, Long> {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val info = ActivityManager.MemoryInfo()
        am.getMemoryInfo(info)
        return (info.totalMem / (1024 * 1024)) to (info.availMem / (1024 * 1024))
    }

    private fun emitStatus() {
        emitNative(availableBody().put("event", "status"))
    }

    private fun emitProgress(packId: String, received: Long, total: Long) {
        emitNative(
            JSONObject()
                .put("event", "progress")
                .put("packId", packId)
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
        private const val TAG = "ImageOnDevice"
        @Volatile
        var instance: ImageOnDeviceCore? = null
            private set
    }
}
