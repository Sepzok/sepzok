package app.sepzok.runtime.speech

import android.content.Context
import android.os.StatFs
import android.os.SystemClock
import android.util.Base64
import app.sepzok.plugin.SpeechPackInstall
import app.sepzok.plugin.SpeechRuntime
import app.sepzok.runtime.ondevice.AbandonedCallException
import app.sepzok.runtime.ondevice.EngineRestartGuard
import app.sepzok.runtime.ondevice.OnDevicePackSpec
import app.sepzok.runtime.ondevice.OnDeviceRuntimeLog
import app.sepzok.runtime.ondevice.TimedCalls
import java.io.File
import java.util.UUID
import java.util.concurrent.Callable
import java.util.concurrent.ExecutionException
import java.util.concurrent.Executors
import java.util.concurrent.TimeoutException
import app.sepzok.runtime.ondevice.OnDeviceLoadFail
import app.sepzok.plugin.SpeechEngine
import app.sepzok.runtime.ondevice.OnDevicePackException
import org.json.JSONArray
import org.json.JSONObject

/**
 * On-device speech pack download + inference. The page calls pluginCall("ondevice-engine-sherpa").
 * CN builds use ModelScope (files) or Sepzok CloudBase hosting (archives) from the whitelist.
 */
class SpeechOnDeviceCore(
    appContext: Context,
    private val onNativeEvent: ((JSONObject) -> Unit)? = null,
) : SpeechRuntime {
    private val context = appContext.applicationContext
    private val executor = Executors.newCachedThreadPool()
    /** Sherpa JNI must stay on the thread that loaded the pack; otherwise ASR returns "". */
    private val inferExecutor = Executors.newSingleThreadExecutor()
    private val lock = Any()
    private val downloadLock = Any()
    private var backend: SpeechBackend = PlaceholderSpeechBackend()
    private var instructBackend: SpeechBackend? = null
    @Volatile private var sherpaActive = false
    private val runningDownloads = mutableSetOf<String>()
    @Volatile private var engineDownloadRunning = false
    @Volatile private var engineDownloadCanceled = false
    private val asrGuard = EngineRestartGuard()
    private val ttsGuard = EngineRestartGuard()
    @Volatile private var asrBusy = false
    @Volatile private var ttsBusy = false
    @Volatile private var ttsBusyGen = 0
    /** speakAsync jobs share a cached pool; serialize speak() so the second does not hit engine_busy. */
    private val speakGate = Any()
    private val playback =
        SpeechPlayback {
            emitNative(JSONObject().put("event", "playback").put("phase", "ended"))
        }

    /** Progress events use this packId while the native engine is downloading. */
    private val engineProgressPackId = SpeechEngine.PACK_ID

    private val packsRoot: File
        get() = File(context.filesDir, "speech-packs").also { it.mkdirs() }

    override fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "engine" -> ok(engineBody())
                "downloadEngine" -> {
                    startEngineDownloadAsync()
                    ok(JSONObject().put("started", true))
                }
                "cancelEngineDownload" -> ok(cancelEngineDownload())
                "removeEngine" -> ok(onInferThread { removeEngine() })
                "packs" -> ok(packsBody())
                "download" -> {
                    val packId = canonicalSpeechPackId(body.optString("packId", "").trim())
                    if (packId.isEmpty()) return err(400, "缺少 packId")
                    startDownloadAsync(packId)
                    ok(JSONObject().put("started", true).put("packId", packId))
                }
                "cancelDownload" -> ok(cancelDownload(canonicalSpeechPackId(body.optString("packId", "").trim())))
                "remove" -> ok(onInferThread { removePack(canonicalSpeechPackId(body.optString("packId", "").trim())) })
                "load" -> ok(onInferThread { loadPackRpc(canonicalSpeechPackId(body.optString("packId", "").trim())) })
                "loadAsync" -> ok(startLoadAsync(canonicalizeLoadBody(body)))
                "unload" -> ok(onInferThread { unloadPackRpc(canonicalSpeechPackId(body.optString("packId", "").trim())) })
                // recognize/speak hop via runSpeechInfer → inferExecutor. Do not wrap
                // with onInferThread: a single-thread re-submit deadlocks.
                "recognize" -> ok(recognize(body))
                "recognizeAsync" -> ok(startRecognizeAsync(body))
                "speak" -> ok(speak(body))
                "speakAsync" -> ok(startSpeakAsync(body))
                "stopPlay" -> {
                    val wasPlaying = playback.playing
                    playback.stop()
                    if (wasPlaying) {
                        emitNative(
                            JSONObject().put("event", "playback").put("phase", "stopped"),
                        )
                    }
                    ok(JSONObject().put("stopped", true))
                }
                "playStatus" -> ok(JSONObject().put("playing", playback.playing))
                else -> err(400, "未知语音推理方法：$method", "unknown_method")
            }
        } catch (e: SpeechOnDeviceException) {
            err(e.status, e.message ?: "语音推理失败", e.code, e.detail)
        } catch (e: Throwable) {
            SpeechAsrLog.error("speechInferRpc failed method=$method", e)
            err(500, "语音服务异常，请稍后再试", "speech_internal_error", e.message)
        }
    }

    override fun shutdown() {
        playback.shutdown()
        cancelDownload("")
        try {
            onInferThread {
                synchronized(lock) {
                    backend.unload()
                    instructBackend?.unload()
                    instructBackend = null
                }
            }
        } catch (_: Throwable) {
        }
        inferExecutor.shutdownNow()
        executor.shutdownNow()
    }

    private fun <T> onInferThread(block: () -> T): T {
        try {
            return inferExecutor.submit(Callable { block() }).get()
        } catch (e: ExecutionException) {
            val cause = e.cause
            if (cause is SpeechOnDeviceException) throw cause
            if (cause is RuntimeException) throw cause
            if (cause is Error) throw cause
            throw (cause ?: e)
        }
    }

    override fun memoryStatus(): JSONObject =
        synchronized(lock) {
            runtimeFields().put("engineInstalled", SpeechEngine.isInstalled(context))
        }

    /** Release ASR weights; pack files stay on disk. */
    override fun releaseAsr(): Boolean {
        if (asrGuard.stuck || asrBusy) {
            OnDeviceRuntimeLog.warn(
                "asr",
                "unload skipped reason=release stuck=${asrGuard.stuck} busy=$asrBusy",
            )
            return false
        }
        return forceUnloadAsr("release")
    }

    /** Release TTS weights; pack files stay on disk. */
    override fun releaseTts(): Boolean {
        if (ttsGuard.stuck || ttsBusy) {
            OnDeviceRuntimeLog.warn(
                "tts",
                "unload skipped reason=release stuck=${ttsGuard.stuck} busy=$ttsBusy",
            )
            return false
        }
        return forceUnloadTts("release")
    }

    /** Release ASR + TTS weights; engine native libs stay loaded. */
    override fun releaseAllModels(): Boolean {
        var released = false
        if (asrGuard.stuck || asrBusy) {
            OnDeviceRuntimeLog.warn(
                "asr",
                "unload skipped reason=release-all stuck=${asrGuard.stuck} busy=$asrBusy",
            )
        } else {
            released = forceUnloadAsr("release-all") || released
        }
        if (ttsGuard.stuck || ttsBusy) {
            OnDeviceRuntimeLog.warn(
                "tts",
                "unload skipped reason=release-all stuck=${ttsGuard.stuck} busy=$ttsBusy",
            )
        } else {
            released = forceUnloadTts("release-all") || released
        }
        return released
    }

    private fun forceUnloadAsr(reason: String = "force"): Boolean {
        val prev = synchronized(lock) { backend.loadedAsrPackId() }
        val released =
            synchronized(lock) {
                val id = backend.loadedAsrPackId()
                if (id == null) {
                    false
                } else {
                    backend.unloadPack(id)
                    true
                }
            }
        if (released) {
            OnDeviceRuntimeLog.info("asr", "unload reason=$reason id=${prev ?: "-"}")
            emitStatus()
        }
        return released
    }

    private fun loadedTtsPackIdLocked(): String? =
        instructBackend?.loadedTtsPackId() ?: backend.loadedTtsPackId()

    private fun forceUnloadTts(reason: String = "force"): Boolean {
        val prev = synchronized(lock) { loadedTtsPackIdLocked() }
        val released =
            synchronized(lock) {
                val sherpaId = backend.loadedTtsPackId()
                val instructId = instructBackend?.loadedTtsPackId()
                if (sherpaId == null && instructId == null) {
                    false
                } else {
                    if (sherpaId != null) backend.unloadPack(sherpaId)
                    if (instructId != null) instructBackend?.unloadPack(instructId)
                    true
                }
            }
        if (released) {
            OnDeviceRuntimeLog.info("tts", "unload reason=$reason id=${prev ?: "-"}")
            emitStatus()
        }
        return released
    }

    private fun engineBody(): JSONObject = SpeechEngine.statusJson(context)

    private fun ensureSherpaBackend(): Boolean {
        if (sherpaActive && backend.isNative()) return true
        if (!SpeechEngine.isInstalled(context)) return false
        synchronized(lock) {
            if (sherpaActive && backend.isNative()) return true
            if (!SpeechEngine.isInstalled(context)) return false
            try {
                SpeechEngine.ensureReady(context)
            } catch (e: SpeechOnDeviceException) {
                SpeechAsrLog.warn("ensureLoaded rejected: ${e.message}")
                OnDeviceRuntimeLog.warn("engine", "load rejected: ${e.message}")
                return false
            } catch (e: Throwable) {
                SpeechAsrLog.error("ensureLoaded failed", e)
                OnDeviceRuntimeLog.error("engine", "load failed", e)
                return false
            }
            try {
                backend.unload()
                instructBackend?.unload()
                instructBackend = null
                val next = SpeechEngine.openNative()
                if (next == null) {
                    backend = PlaceholderSpeechBackend()
                    sherpaActive = false
                    return false
                }
                backend = next
                sherpaActive = true
                OnDeviceRuntimeLog.info("engine", "ready")
            } catch (e: Throwable) {
                SpeechAsrLog.error("ensureSherpaBackend init failed", e)
                OnDeviceRuntimeLog.error("engine", "init failed", e)
                backend = PlaceholderSpeechBackend()
                sherpaActive = false
                return false
            }
        }
        return true
    }

    private fun startEngineDownloadAsync() {
        if (engineDownloadRunning) return
        engineDownloadRunning = true
        engineDownloadCanceled = false
        executor.execute {
            try {
                if (
                    SpeechEngine.importPack(context) { received, total ->
                        emitProgress(engineProgressPackId, received, total)
                    }
                ) {
                    emitNative(
                        JSONObject()
                            .put("event", "done")
                            .put("packId", engineProgressPackId),
                    )
                    return@execute
                }
                ensureFreeSpace(SpeechEngine.minAvailMb)
                SpeechEngine.downloadEngine(context, { engineDownloadCanceled }) { received, total ->
                    emitProgress(engineProgressPackId, received, total)
                }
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
                            .put("error", "已取消下载")
                            .put("code", "canceled"),
                    )
                } else {
                    SpeechAsrLog.error("engine download failed", e)
                    val message =
                        when (e) {
                            is SpeechOnDeviceException -> e.message ?: "语音引擎下载失败，请再试。"
                            else -> e.message ?: "语音引擎下载失败，请再试。"
                        }
                    emitNative(
                        JSONObject()
                            .put("event", "error")
                            .put("packId", engineProgressPackId)
                            .put("error", message),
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
        SpeechEngine.cancelEngine()
        return JSONObject().put("canceled", true)
    }

    private fun removeEngine(): JSONObject {
        speechLiveException("asr", asrBusy, asrGuard.stuck)?.let { throw it }
        speechLiveException("tts", ttsBusy, ttsGuard.stuck)?.let { throw it }
        cancelDownload("")
        synchronized(lock) {
            backend.unload()
            instructBackend?.unload()
            instructBackend = null
            backend = PlaceholderSpeechBackend()
            sherpaActive = false
            SpeechEngine.removeEngine(context)
            packsRoot.listFiles()?.forEach { dir ->
                if (dir.isDirectory) dir.deleteRecursively()
            }
        }
        return JSONObject().put("removed", true)
    }

    private fun ensureEngineInstalled() {
        if (SpeechEngine.isInstalled(context)) return
        SpeechEngine.importPack(context) { _, _ -> }
        if (SpeechEngine.isInstalled(context)) return
        throw SpeechOnDeviceException(
            404,
            "还没有语音引擎",
            "engine_not_installed",
        )
    }

    private fun findInstalledPack(kind: String): File? {
        fun match(dir: File) =
            dir.isDirectory &&
                SpeechPackManifest.find(dir.name)?.kind == kind &&
                keepCurrentInstall(dir.name, dir)
        val local = packsRoot.listFiles()?.firstOrNull(::match)
        if (local != null) return local
        packImportFirst("speech-$kind-")
        return packsRoot.listFiles()?.firstOrNull(::match)
    }

    private fun loadInstalledPackOrThrow(packId: String, dir: File) {
        if (SpeechPackManifest.find(packId)?.nativeLayout == "cosyvoice") {
            synchronized(lock) {
                try {
                    backend.loadedTtsPackId()?.let { backend.unloadPack(it) }
                    val instruct =
                        instructBackend
                            ?: SpeechEngine.openInstruct()?.also { instructBackend = it }
                            ?: throw SpeechOnDeviceException(
                                404,
                                "还没有语音引擎",
                                "engine_not_installed",
                            )
                    instruct.loadPack(packId, dir)
                } catch (e: Throwable) {
                    SpeechAsrLog.error("loadPack failed packId=$packId", e)
                    if (deletePackIfCorrupt(packId, dir)) {
                        throw SpeechOnDeviceException(
                            400,
                            "文件损坏，已删除，请重新下载。",
                            "sha256_mismatch",
                        )
                    }
                    throw SpeechOnDeviceException(
                        501,
                        e.message ?: "情感朗读还没就绪，请到设置 → 语音打开「情感朗读引擎」。",
                        "emotion_engine_missing",
                    )
                }
            }
            return
        }
        ensureEngineInstalled()
        if (!ensureSherpaBackend()) {
            throw SpeechOnDeviceException(
                501,
                "语音引擎尚未就绪，请重新下载",
                "engine_missing",
            )
        }
        synchronized(lock) {
            try {
                backend.loadPack(packId, dir)
            } catch (e: Throwable) {
                SpeechAsrLog.error("loadPack failed packId=$packId", e)
                if (deletePackIfCorrupt(packId, dir)) {
                    throw SpeechOnDeviceException(
                        400,
                        "文件损坏，已删除，请重新下载。",
                        "sha256_mismatch",
                    )
                }
                throw SpeechOnDeviceException(
                    501,
                    e.message ?: "语音模型启动失败，请再试",
                    "engine_missing",
                    OnDeviceLoadFail.causeDetail(e),
                )
            }
        }
    }

    private fun installedPackDir(packId: String): File? {
        if (packId.isBlank()) return null
        val dir = File(packsRoot, packId)
        if (keepCurrentInstall(packId, dir)) return dir
        if (
            SpeechPackManifest.find(packId)?.let { entry ->
                packTryImport(entry.shareSpec()) { _, _ -> }
            } == true &&
            keepCurrentInstall(packId, dir)
        ) {
            return dir
        }
        return null
    }

    /**
     * Keep only current-catalog installs. FunASR / retired Kokoro int8 / wrong
     * layout are deleted so settings can show Download. Unknown ids (including
     * `*.download`) are left alone. Current-layout files with a missing/old
     * marker are restamped. Int8 quality is never restamped.
     */
    private fun keepCurrentInstall(packId: String, dir: File): Boolean {
        if (!dir.isDirectory) return false
        if (packId.startsWith("user-slot-")) {
            return SpeechPackManifest.directoryHasTokenFile(dir)
        }
        val manifest = SpeechPackManifest.find(packId) ?: return false
        if (SpeechPackIntegrity.isCurrentInstall(dir, manifest)) return true
        if (SpeechPackIntegrity.isRetiredQualityInt8(dir, manifest)) {
            SpeechAsrLog.warn("retired speech pack, deleting packId=$packId")
            synchronized(lock) {
                backend.unloadPack(packId)
                instructBackend?.unloadPack(packId)
            }
            dir.deleteRecursively()
            return false
        }
        val expected = SpeechPackIntegrity.expectedMarker(manifest)
        if (expected.isNotEmpty() && !SpeechPackIntegrity.isCorrupt(dir, manifest)) {
            SpeechPackIntegrity.markerFile(dir).writeText(expected)
            return true
        }
        SpeechAsrLog.warn("stale speech pack, deleting packId=$packId")
        synchronized(lock) {
            backend.unloadPack(packId)
            instructBackend?.unloadPack(packId)
        }
        dir.deleteRecursively()
        return false
    }

    private fun ensureAsrPackLoaded(requestedPackId: String = "") {
        val packId =
            requestedPackId.trim().ifBlank {
                findInstalledPack("asr")?.name
            } ?: throw SpeechOnDeviceException(404, "还没有语音识别包", "not_installed")
        val dir =
            installedPackDir(packId)
                ?: throw SpeechOnDeviceException(404, "还没有语音识别包", "not_installed")
        synchronized(lock) {
            if (backend.loadedAsrPackId() != packId) {
                loadInstalledPackOrThrow(packId, dir)
            }
        }
    }

    private fun ensureTtsPackLoaded(requestedPackId: String = "") {
        val packId =
            requestedPackId.trim().ifBlank {
                findInstalledPack("tts")?.name
            } ?: throw SpeechOnDeviceException(404, "还没有语音合成包", "not_installed")
        val dir =
            installedPackDir(packId)
                ?: throw SpeechOnDeviceException(404, "还没有语音合成包", "not_installed")
        synchronized(lock) {
            val loaded = loadedTtsPackIdLocked()
            if (loaded != packId) {
                loadInstalledPackOrThrow(packId, dir)
            }
        }
    }

    private fun runtimeFields(): JSONObject {
        val asrId = if (asrGuard.stuck) "" else backend.loadedAsrPackId().orEmpty()
        val ttsId =
            if (ttsGuard.stuck) ""
            else instructBackend?.loadedTtsPackId().orEmpty().ifBlank { backend.loadedTtsPackId().orEmpty() }
        return JSONObject()
            .put("loadedAsrPackId", asrId)
            .put("loadedTtsPackId", ttsId)
            .put("asrStuck", asrGuard.stuck)
            .put("ttsStuck", ttsGuard.stuck)
            .put("asrBusy", asrBusy)
            .put("ttsBusy", ttsBusy)
    }

    private fun emitStatus() {
        emitNative(synchronized(lock) { runtimeFields() }.put("event", "status"))
    }

    private fun packsBody(): JSONObject {
        val arr = JSONArray()
        packsRoot.listFiles()?.forEach { dir ->
            if (dir.isDirectory && keepCurrentInstall(dir.name, dir)) {
                arr.put(dir.name)
            }
        }
        return synchronized(lock) { runtimeFields() }.put("packs", arr)
    }

    private fun loadedIdsBody(extra: JSONObject = JSONObject()): JSONObject {
        val fields = synchronized(lock) { runtimeFields() }
        val keys = fields.keys()
        while (keys.hasNext()) {
            val key = keys.next()
            extra.put(key, fields.get(key))
        }
        return extra
    }

    private fun loadPackRpc(packId: String): JSONObject {
        if (packId.isBlank()) throw SpeechOnDeviceException(400, "缺少 packId")
        val kind = speechKindForPack(packId)
        if (catalogKind(packId) == "asr") {
            speechLiveException("asr", asrBusy, asrGuard.stuck)?.let { throw it }
        }
        if (catalogKind(packId) == "tts") {
            speechLiveException("tts", ttsBusy, ttsGuard.stuck)?.let { throw it }
        }
        val dir =
            installedPackDir(packId)
                ?: throw SpeechOnDeviceException(404, "还没有这个语音包", "not_installed")
        OnDeviceRuntimeLog.info(kind, "load start pack=$packId")
        val startedAt = SystemClock.elapsedRealtime()
        try {
            loadInstalledPackOrThrow(packId, dir)
        } catch (e: Throwable) {
            OnDeviceRuntimeLog.error(
                kind,
                "load fail pack=$packId ${SystemClock.elapsedRealtime() - startedAt}ms",
                e,
            )
            throw e
        }
        OnDeviceRuntimeLog.info(
            kind,
            "load ok pack=$packId ${SystemClock.elapsedRealtime() - startedAt}ms",
        )
        if (catalogKind(packId) == "asr") asrGuard.noteSuccess()
        if (catalogKind(packId) == "tts") ttsGuard.noteSuccess()
        emitStatus()
        return loadedIdsBody(JSONObject().put("loaded", true).put("packId", packId))
    }

    private fun canonicalSpeechPackId(packId: String): String =
        if (packId == EMOTION_ENGINE_PACK_ID) SpeechPackManifest.uniqueLayoutId("cosyvoice") else packId

    private fun catalogKind(packId: String): String =
        SpeechPackManifest.find(canonicalSpeechPackId(packId))?.kind ?: "speech"

    private fun canonicalizeLoadBody(body: JSONObject): JSONObject {
        val packId = body.optString("packId", "").trim()
        val canonical = canonicalSpeechPackId(packId)
        if (canonical == packId) return body
        return JSONObject(body.toString()).put("packId", canonical)
    }

    private fun speechKindForPack(packId: String): String = catalogKind(packId)

    private fun speechLiveException(kind: String, busy: Boolean, stuck: Boolean): SpeechOnDeviceException? {
        if (!busy && !stuck) return null
        val stuckMsg =
            if (kind == "asr") "语音识别引擎无响应，请完全退出应用后再打开。"
            else "语音朗读引擎无响应，请完全退出应用后再打开。"
        if (stuck) return SpeechOnDeviceException(503, stuckMsg, "engine_stuck")
        return SpeechOnDeviceException(
            503,
            if (kind == "asr") "语音识别正在运行，请稍后再试。" else "语音朗读正在运行，请稍后再试。",
            "engine_busy",
        )
    }

    private fun unloadPackRpc(packId: String): JSONObject {
        if (packId.isBlank()) throw SpeechOnDeviceException(400, "缺少 packId")
        if (catalogKind(packId) == "asr") {
            speechLiveException("asr", asrBusy, asrGuard.stuck)?.let { throw it }
        }
        if (catalogKind(packId) == "tts") {
            speechLiveException("tts", ttsBusy, ttsGuard.stuck)?.let { throw it }
        }
        synchronized(lock) {
            backend.unloadPack(packId)
            instructBackend?.unloadPack(packId)
        }
        OnDeviceRuntimeLog.info(speechKindForPack(packId), "unload reason=manual pack=$packId")
        emitStatus()
        return loadedIdsBody(JSONObject().put("unloaded", true).put("packId", packId))
    }

    private fun startDownloadAsync(packId: String) {
        synchronized(downloadLock) { runningDownloads.add(packId) }
        executor.execute {
            try {
                downloadPack(packId)
                emitNative(
                    JSONObject()
                        .put("event", "done")
                        .put("packId", packId),
                )
            } catch (e: Throwable) {
                if (e is java.io.InterruptedIOException || e.message == "Canceled") {
                    emitNative(
                        JSONObject()
                            .put("event", "error")
                            .put("packId", packId)
                            .put("error", "已取消下载")
                            .put("code", "canceled"),
                    )
                    return@execute
                }
                SpeechAsrLog.error("download failed packId=$packId", e)
                emitNative(
                    JSONObject()
                        .put("event", "error")
                        .put("packId", packId)
                        .put(
                            "error",
                            e.message ?: "下载失败，请重试。",
                        ),
                )
            } finally {
                synchronized(downloadLock) {
                    runningDownloads.remove(packId)
                }
            }
        }
    }

    private fun cancelDownload(packId: String): JSONObject {
        synchronized(downloadLock) {
            val cancelEngine = packId.isBlank() || packId == engineProgressPackId
            if (cancelEngine && engineDownloadRunning) {
                engineDownloadCanceled = true
                SpeechEngine.cancelEngine()
            }
            if (packId.isBlank()) {
                packCancelAll()
                runningDownloads.clear()
                return JSONObject().put("canceled", true).put("packId", packId)
            }
            val running = runningDownloads.remove(packId)
            packCancel(packId)
            if (!running && !(cancelEngine && engineDownloadRunning)) {
                return JSONObject().put("canceled", false).put("packId", packId)
            }
        }
        return JSONObject().put("canceled", true).put("packId", packId)
    }

    private fun ensureFreeSpace(minAvailMb: Long) {
        if (minAvailMb <= 0) return
        val stat = StatFs(context.filesDir.path)
        val availMb = stat.availableBytes / (1024 * 1024)
        if (availMb < minAvailMb) {
            throw SpeechOnDeviceException(
                507,
                "存储空间不足，请清理后再试。",
                "low_storage",
            )
        }
    }

    private fun downloadPack(packId: String) {
        val manifest = SpeechPackManifest.find(packId)
            ?: throw SpeechOnDeviceException(400, "未知 packId", "unknown_pack")
        if (manifest.nativeLayout != "cosyvoice" && !SpeechEngine.isInstalled(context)) {
            if (
                !SpeechEngine.importPack(context) { received, total ->
                    emitProgress(engineProgressPackId, received, total)
                }
            ) {
                ensureFreeSpace(SpeechEngine.minAvailMb)
                SpeechEngine.downloadEngine(context, { engineDownloadCanceled }) { received, total ->
                    emitProgress(engineProgressPackId, received, total)
                }
            }
        }
        if (
            packTryImport(manifest.shareSpec()) { received, total ->
                emitProgress(packId, received, total)
            }
        ) {
            return
        }
        try {
            packDownload(manifest.toSpec()) { received, total ->
                emitProgress(packId, received, total)
            }
        } catch (e: OnDevicePackException) {
            throw SpeechOnDeviceException(e.status, e.message ?: "下载失败，请重试。", e.code)
        }
        val destDir = File(packsRoot, packId)
        if (SpeechPackIntegrity.isCorrupt(destDir, manifest)) {
            destDir.deleteRecursively()
            throw SpeechOnDeviceException(500, "语音包不完整，请再试。", "bad_archive")
        }
    }

    /**
     * Delete only when hashes / required files prove the pack is corrupt.
     * Load failures (engine, JNI, OOM) must not wipe a verified download.
     */
    private fun deletePackIfCorrupt(packId: String, dir: File): Boolean {
        if (packId.startsWith("user-slot-")) return false
        val manifest = SpeechPackManifest.find(packId)
        if (
            SpeechPackIntegrity.isCurrentInstall(dir, manifest) &&
                !SpeechPackIntegrity.isCorrupt(dir, manifest)
        ) {
            SpeechAsrLog.warn("load failed but pack intact, keeping packId=$packId")
            return false
        }
        SpeechAsrLog.warn("pack corrupt, deleting packId=$packId")
        backend.unloadPack(packId)
        instructBackend?.unloadPack(packId)
        dir.deleteRecursively()
        return true
    }

    private fun removePack(packId: String): JSONObject {
        if (packId.isBlank()) throw SpeechOnDeviceException(400, "缺少 packId")
        if (catalogKind(packId) == "asr") {
            speechLiveException("asr", asrBusy, asrGuard.stuck)?.let { throw it }
        }
        if (catalogKind(packId) == "tts") {
            speechLiveException("tts", ttsBusy, ttsGuard.stuck)?.let { throw it }
        }
        cancelDownload(packId)
        synchronized(lock) {
            backend.unloadPack(packId)
            instructBackend?.unloadPack(packId)
            File(packsRoot, packId).deleteRecursively()
        }
        return JSONObject().put("removed", true).put("packId", packId)
    }

    private fun recognize(body: JSONObject): JSONObject {
        val audioBase64 = body.optString("audioBase64", "").trim()
        if (audioBase64.isEmpty()) throw SpeechOnDeviceException(400, "缺少 audioBase64")
        if (asrGuard.stuck) {
            throw SpeechOnDeviceException(
                503,
                "语音识别引擎无响应，请完全退出应用后再打开。",
                "engine_stuck",
            )
        }
        SpeechAsrLog.step("speechInfer recognize b64Len=${audioBase64.length}")
        val wav =
            try {
                Base64.decode(audioBase64, Base64.DEFAULT)
            } catch (e: Throwable) {
                SpeechAsrLog.error("speechInfer base64 decode failed", e)
                throw SpeechOnDeviceException(400, "音频数据无效", "bad_audio")
            }
        SpeechAsrLog.step("speechInfer recognize wavBytes=${wav.size}")
        OnDeviceRuntimeLog.info("asr", "recognize wavBytes=${wav.size}")
        val packId = body.optString("packId", "")
        val format = body.optString("format", "wav")
        val sampleRate = body.optInt("sampleRate", SpeechPcm.TARGET_RATE)
        val presenceLevel =
            body.optInt("presenceLevel", SpeechPcm.PRESENCE_LEVEL_DEFAULT)
        val presenceCeil =
            body.optInt("presenceCeil", SpeechPcm.PRESENCE_CEIL_DEFAULT)
        val text =
            runSpeechInfer(
                kind = "asr",
                guard = asrGuard,
                setBusy = { asrBusy = it },
                timeoutMs = EngineRestartGuard.ASR_TIMEOUT_MS,
                unload = { forceUnloadAsr() },
                stuckMessage = "语音识别引擎无响应，请完全退出应用后再打开。",
                failMessage = "语音识别已停止，请到设置 → 语音手动启动。",
                failCode = "needs_manual_start",
            ) {
                ensureAsrPackLoaded(packId)
                backend.recognize(wav, format, sampleRate, presenceLevel, presenceCeil)
            }
        return JSONObject().put("text", text)
    }

    private fun speak(body: JSONObject): JSONObject {
        val text = body.optString("text", "").trim()
        if (text.isEmpty()) throw SpeechOnDeviceException(400, "缺少 text")
        if (text.length > TtsText.MAX_CHARS) {
            throw SpeechOnDeviceException(
                400,
                "合成文本过长（最多 ${TtsText.MAX_CHARS} 字）",
                "text_too_long",
            )
        }
        val packId = body.optString("packId", "")
        val speaker = body.optString("speaker", "").trim().ifBlank { null }
        val emotion = body.optString("emotion", "").trim().ifBlank { null }
        val speed =
            body.optDouble("speed", 1.0).toFloat().let { value ->
                if (value.isFinite()) value.coerceIn(0.5f, 2f) else 1f
            }
        val chunks = TtsText.split(text)
        val myGen: Int
        synchronized(lock) {
            speechLiveException("tts", ttsBusy, ttsGuard.stuck)?.let { throw it }
            ttsBusy = true
            ttsBusyGen += 1
            myGen = ttsBusyGen
        }
        emitStatus()
        val scopedSetBusy: (Boolean) -> Unit = { value ->
            synchronized(lock) {
                if (ttsBusyGen == myGen) ttsBusy = value
            }
        }
        val wavs = ArrayList<ByteArray>(chunks.size)
        try {
            for (chunk in chunks) {
                wavs.add(
                    runSpeechInfer(
                        kind = "tts",
                        guard = ttsGuard,
                        setBusy = scopedSetBusy,
                        timeoutMs = EngineRestartGuard.TTS_TIMEOUT_MS,
                        unload = { forceUnloadTts() },
                        stuckMessage = "语音朗读引擎无响应，请完全退出应用后再打开。",
                        failMessage = "本机朗读已停止，请到设置 → 语音手动启动。",
                        failCode = "needs_manual_start",
                        manageBusy = false,
                    ) {
                        ensureTtsPackLoaded(packId)
                        if (SpeechPackManifest.find(packId)?.nativeLayout == "cosyvoice" ||
                            instructBackend?.loadedTtsPackId() == packId
                        ) {
                            (instructBackend ?: throw IllegalStateException("尚未加载语音合成模型"))
                                .speak(chunk, speaker, emotion, speed)
                        } else {
                            backend.speak(chunk, speaker, emotion, speed)
                        }
                    },
                )
            }
        } finally {
            synchronized(lock) {
                if (shouldReleaseBusy(myGen, ttsBusyGen, ttsGuard.stuck)) {
                    ttsBusy = false
                }
            }
            emitStatus()
        }
        val audio = SpeechPcm.concatWavS16le(wavs)
        if (body.optBoolean("play", false)) {
            playback.playWav(audio)
            return JSONObject().put("played", true).put("mimeType", "audio/wav")
        }
        return JSONObject()
            .put("audioBase64", Base64.encodeToString(audio, Base64.NO_WRAP))
            .put("mimeType", "audio/wav")
    }

    private fun startRecognizeAsync(body: JSONObject): JSONObject {
        val requestId = UUID.randomUUID().toString()
        executor.execute {
            try {
                val result = recognize(body)
                emitNative(
                    JSONObject()
                        .put("event", "recognize")
                        .put("phase", "done")
                        .put("requestId", requestId)
                        .put("text", result.optString("text", "")),
                )
            } catch (e: SpeechOnDeviceException) {
                emitSpeechJobError("recognize", requestId, e.message, e.code, e.detail)
            } catch (e: Throwable) {
                SpeechAsrLog.error("recognizeAsync failed", e)
                emitSpeechJobError(
                    "recognize",
                    requestId,
                    e.message,
                    "speech_internal_error",
                    OnDeviceLoadFail.causeDetail(e),
                )
            }
        }
        return JSONObject().put("started", true).put("requestId", requestId)
    }

    private fun startLoadAsync(body: JSONObject): JSONObject {
        val requestId = UUID.randomUUID().toString()
        val packId = body.optString("packId", "").trim()
        inferExecutor.execute {
            try {
                val result = loadPackRpc(packId)
                emitNative(
                    result
                        .put("event", "load")
                        .put("phase", "done")
                        .put("requestId", requestId),
                )
            } catch (e: SpeechOnDeviceException) {
                emitSpeechJobError("load", requestId, e.message, e.code, e.detail)
            } catch (e: Throwable) {
                SpeechAsrLog.error("loadAsync failed", e)
                emitSpeechJobError(
                    "load",
                    requestId,
                    e.message,
                    "speech_internal_error",
                    OnDeviceLoadFail.causeDetail(e),
                )
            }
        }
        return JSONObject().put("started", true).put("requestId", requestId)
    }

    private fun emitSpeechJobError(
        event: String,
        requestId: String,
        message: String?,
        code: String?,
        detail: String? = null,
    ) {
        emitNative(
            OnDeviceLoadFail.putFields(
                JSONObject()
                    .put("event", event)
                    .put("phase", "error")
                    .put("requestId", requestId),
                message ?: "语音失败，请再试",
                code ?: "ondevice_speech",
                detail,
            ),
        )
    }

    private fun startSpeakAsync(body: JSONObject): JSONObject {
        val requestId = UUID.randomUUID().toString()
        executor.execute {
            try {
                val result = synchronized(speakGate) { speak(body) }
                if (result.optBoolean("played", false)) {
                    emitNative(
                        JSONObject()
                            .put("event", "speak")
                            .put("phase", "done")
                            .put("requestId", requestId)
                            .put("played", true)
                            .put("mimeType", result.optString("mimeType", "audio/wav")),
                    )
                } else {
                    emitSpeakAudio(
                        requestId,
                        result.optString("audioBase64", ""),
                        result.optString("mimeType", "audio/wav"),
                    )
                }
            } catch (e: SpeechOnDeviceException) {
                emitSpeechJobError("speak", requestId, e.message, e.code, e.detail)
            } catch (e: Throwable) {
                SpeechAsrLog.error("speakAsync failed", e)
                emitSpeechJobError(
                    "speak",
                    requestId,
                    e.message ?: "语音合成失败，请再试",
                    "speech_internal_error",
                    OnDeviceLoadFail.causeDetail(e),
                )
            }
        }
        return JSONObject().put("started", true).put("requestId", requestId)
    }

    private fun emitSpeakAudio(requestId: String, audioBase64: String, mimeType: String) {
        var i = 0
        var index = 0
        while (i < audioBase64.length) {
            val end = (i + AUDIO_EVENT_CHUNK).coerceAtMost(audioBase64.length)
            emitNative(
                JSONObject()
                    .put("event", "speak")
                    .put("phase", "chunk")
                    .put("requestId", requestId)
                    .put("audioChunk", audioBase64.substring(i, end))
                    .put("index", index),
            )
            i = end
            index += 1
        }
        emitNative(
            JSONObject()
                .put("event", "speak")
                .put("phase", "done")
                .put("requestId", requestId)
                .put("mimeType", mimeType.ifBlank { "audio/wav" }),
        )
    }

    private fun <T> runSpeechInfer(
        kind: String,
        guard: EngineRestartGuard,
        setBusy: (Boolean) -> Unit,
        timeoutMs: Long,
        unload: () -> Boolean,
        stuckMessage: String,
        failMessage: String,
        failCode: String,
        manageBusy: Boolean = true,
        block: () -> T,
    ): T {
        if (manageBusy) {
            setBusy(true)
            emitStatus()
        }
        val startedAt = SystemClock.elapsedRealtime()
        OnDeviceRuntimeLog.info(kind, "run start")
        try {
            return try {
                val result = TimedCalls.run(inferExecutor, timeoutMs, block)
                guard.noteSuccess()
                OnDeviceRuntimeLog.info(
                    kind,
                    "run ok ${SystemClock.elapsedRealtime() - startedAt}ms",
                )
                result
            } catch (e: TimeoutException) {
                OnDeviceRuntimeLog.error(
                    kind,
                    "run timeout ${SystemClock.elapsedRealtime() - startedAt}ms limit=${timeoutMs}ms",
                )
                SpeechAsrLog.error("speechInfer $kind timed out")
                guard.markStuck()
                reapAbandoned(kind, guard, e, unload, setBusy)
                throw SpeechOnDeviceException(503, stuckMessage, "engine_stuck")
            } catch (e: SpeechOnDeviceException) {
                if (!isRecoverableSpeechError(e)) {
                    OnDeviceRuntimeLog.error(
                        kind,
                        "run fail ${SystemClock.elapsedRealtime() - startedAt}ms code=${e.code} ${e.message}",
                    )
                    throw e
                }
                recoverSpeechInfer(kind, guard, timeoutMs, unload, setBusy, stuckMessage, failMessage, failCode, block)
            } catch (e: IllegalStateException) {
                if (!isRecoverableSpeechMessage(e.message)) {
                    OnDeviceRuntimeLog.error(
                        kind,
                        "run fail ${SystemClock.elapsedRealtime() - startedAt}ms engine_missing ${e.message}",
                    )
                    throw SpeechOnDeviceException(501, e.message ?: "本机语音引擎尚未就绪", "engine_missing", OnDeviceLoadFail.causeDetail(e))
                }
                recoverSpeechInfer(kind, guard, timeoutMs, unload, setBusy, stuckMessage, failMessage, failCode, block)
            } catch (e: Throwable) {
                SpeechAsrLog.error("speechInfer $kind crashed", e)
                OnDeviceRuntimeLog.error(kind, "run crash", e)
                recoverSpeechInfer(kind, guard, timeoutMs, unload, setBusy, stuckMessage, failMessage, failCode, block)
            }
        } finally {
            if (manageBusy) {
                if (!guard.stuck) {
                    setBusy(false)
                }
                emitStatus()
            }
        }
    }

    private fun reapAbandoned(
        kind: String,
        guard: EngineRestartGuard,
        timeout: TimeoutException,
        forceUnload: () -> Boolean,
        setBusy: (Boolean) -> Unit,
    ) {
        val future = (timeout as? AbandonedCallException)?.future ?: return
        executor.execute {
            try {
                future.get()
            } catch (e: Throwable) {
                SpeechAsrLog.warn("speechInfer $kind abandoned call ended: ${e.message}")
            }
            try {
                onInferThread { forceUnload() }
                guard.noteSuccess()
            } catch (e: Throwable) {
                SpeechAsrLog.error("speechInfer $kind reap unload failed", e)
            } finally {
                setBusy(false)
                emitStatus()
            }
        }
    }

    private fun <T> recoverSpeechInfer(
        kind: String,
        guard: EngineRestartGuard,
        timeoutMs: Long,
        unload: () -> Boolean,
        setBusy: (Boolean) -> Unit,
        stuckMessage: String,
        failMessage: String,
        failCode: String,
        block: () -> T,
    ): T {
        SpeechAsrLog.warn("speechInfer $kind recovering")
        OnDeviceRuntimeLog.warn(kind, "run recover")
        onInferThread { unload() }
        emitStatus()
        if (!guard.canRestart()) {
            OnDeviceRuntimeLog.error(kind, "run recover skipped $failCode")
            throw SpeechOnDeviceException(503, failMessage, failCode)
        }
        guard.noteRestart()
        return try {
            val result = TimedCalls.run(inferExecutor, timeoutMs, block)
            guard.noteSuccess()
            OnDeviceRuntimeLog.info(kind, "run recover ok")
            result
        } catch (e: TimeoutException) {
            SpeechAsrLog.error("speechInfer $kind recover timed out")
            OnDeviceRuntimeLog.error(kind, "run recover timeout")
            guard.markStuck()
            reapAbandoned(kind, guard, e, unload, setBusy)
            throw SpeechOnDeviceException(503, stuckMessage, "engine_stuck")
        } catch (e: Throwable) {
            SpeechAsrLog.error("speechInfer $kind recover failed", e)
            OnDeviceRuntimeLog.error(kind, "run recover fail", e)
            unload()
            throw SpeechOnDeviceException(503, failMessage, failCode, OnDeviceLoadFail.causeDetail(e))
        }
    }

    private fun isRecoverableSpeechError(e: SpeechOnDeviceException): Boolean {
        if (e.status == 400 || e.status == 404) return false
        val code = e.code.orEmpty()
        if (code == "engine_stuck" || code == "needs_manual_start" || code == "not_installed" ||
            code == "engine_not_installed" || code == "engine_missing" || code == "bad_audio" ||
            code == "engine_busy"
        ) {
            return false
        }
        return e.status >= 500 || code == "tts_failed" || code == "asr_failed"
    }

    private fun isRecoverableSpeechMessage(message: String?): Boolean {
        val raw = message.orEmpty()
        if (raw.contains("尚未加载") || raw.contains("尚未就绪") || raw.contains("还没有")) return false
        return raw.contains("失败") || raw.contains("异常")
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
            SpeechAsrLog.error("onNativeEvent failed", e)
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
        return JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", b)
            .toString()
    }

    private fun packMissing(): SpeechOnDeviceException =
        SpeechOnDeviceException(501, "语音包安装未接入", "pack_install_missing")

    private fun packTryImport(
        spec: OnDevicePackSpec,
        onProgress: (Long, Long) -> Unit,
    ): Boolean {
        val fn = SpeechPackInstall.tryImport ?: throw packMissing()
        return fn(context, spec, onProgress)
    }

    private fun packDownload(spec: OnDevicePackSpec, onProgress: (Long, Long) -> Unit) {
        val fn = SpeechPackInstall.download ?: throw packMissing()
        fn(context.filesDir, spec, { false }, onProgress)
    }

    private fun packCancel(packId: String) {
        val fn = SpeechPackInstall.cancel ?: throw packMissing()
        fn(packId)
    }

    private fun packCancelAll() {
        val fn = SpeechPackInstall.cancelAll ?: throw packMissing()
        fn()
    }

    private fun packImportFirst(prefix: String) {
        val fn = SpeechPackInstall.tryImportFirst ?: throw packMissing()
        fn(context, prefix)
    }

    companion object {
        private const val TAG = "SpeechOnDevice"
        private const val AUDIO_EVENT_CHUNK = 24_576
        private const val EMOTION_ENGINE_PACK_ID = "speech-emotion-engine-ondevice"

        fun shouldReleaseBusy(ownerGen: Int, currentGen: Int, stuck: Boolean): Boolean =
            ownerGen == currentGen && !stuck
    }
}
