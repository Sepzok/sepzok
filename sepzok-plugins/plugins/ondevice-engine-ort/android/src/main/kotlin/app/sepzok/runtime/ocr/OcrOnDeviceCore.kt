package app.sepzok.runtime.ocr

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import android.app.ActivityManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import android.os.Build
import android.os.StatFs
import android.util.Log
import app.sepzok.plugin.ModelPackBridge
import app.sepzok.plugin.OrtEngine
import app.sepzok.plugin.ToolModelBridge
import app.sepzok.runtime.ondevice.OnDeviceLoadFail
import app.sepzok.runtime.ondevice.OnDevicePackException
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.nio.FloatBuffer
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.max
import kotlin.math.roundToInt

class OcrOnDeviceCore(
    appContext: Context,
    private val onNativeEvent: ((JSONObject) -> Unit)? = null,
) {
    private val context = appContext.applicationContext
    private val executor = Executors.newCachedThreadPool()
    private val lock = Any()
    private val downloadLock = Any()
    private val engineReadyLock = Any()
    private val engineProgressPackId = OrtEngine.PACK_ID
    private var activeDownloadPackId: String? = null
    @Volatile private var engineDownloadRunning = false
    @Volatile private var engineDownloadCanceled = false

    @Volatile var onNeedPick: ((source: String, requestId: String) -> Unit)? = null

    private var env: OrtEnvironment? = null
    private var det: OrtSession? = null
    private var cls: OrtSession? = null
    private var rec: OrtSession? = null
    private var keys: List<String> = emptyList()
    private var loadedPackId: String? = null
    private var pendingRequestId: String? = null
    private var pendingPackId: String? = null
    private val recognizeBusy = AtomicBoolean(false)

    private val packsRoot: File
        get() = File(context.filesDir, "ondevice-ocr-packs").also { it.mkdirs() }

    init {
        instance = this
    }

    fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body = if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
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
                    if (packId.isEmpty()) return err(400, "缺少识字模型", "unknown_pack")
                    startDownloadAsync(packId)
                    ok(JSONObject().put("started", true).put("packId", packId))
                }
                "cancelDownload" -> ok(cancelDownload(body.optString("packId", "").trim()))
                "remove" -> ok(removePack(body.optString("packId", "").trim()))
                "recognizeAsync" -> ok(startRecognizeAsync(body))
                else -> err(400, "未知方法：$method")
            }
        } catch (e: OcrOnDeviceException) {
            err(e.status, e.message ?: "本机识字失败", e.code, e.detail)
        } catch (e: Throwable) {
            Log.e(TAG, "ocrRpc failed", e)
            err(500, "本机识字异常，请稍后再试", "ocr_internal", OnDeviceLoadFail.causeDetail(e))
        }
    }

    fun shutdown() {
        cancelDownload("")
        pendingRequestId = null
        pendingPackId = null
        recognizeBusy.set(false)
        synchronized(lock) { unloadSessions() }
        executor.shutdownNow()
        if (instance === this) instance = null
    }

    fun onPickedImage(uri: Uri?) {
        val requestId = pendingRequestId
        val packId = pendingPackId
        pendingRequestId = null
        pendingPackId = null
        if (requestId.isNullOrBlank()) return
        if (uri == null) {
            recognizeBusy.set(false)
            emitNative(
                JSONObject()
                    .put("event", "cancelled")
                    .put("phase", "cancelled")
                    .put("requestId", requestId)
                    .put("text", "")
                    .put("blocks", JSONArray()),
            )
            return
        }
        executor.execute {
            try {
                val result = recognizeUri(uri, packId.orEmpty())
                emitNative(
                    JSONObject()
                        .put("event", "done")
                        .put("phase", "done")
                        .put("requestId", requestId)
                        .put("text", result.first)
                        .put("blocks", result.second),
                )
            } catch (e: Throwable) {
                Log.e(TAG, "recognize failed", e)
                emitNative(
                    JSONObject()
                        .put("event", "error")
                        .put("phase", "error")
                        .put("requestId", requestId)
                        .put("error", e.message ?: "文字识别失败，请重试。")
                        .put("code", (e as? OcrOnDeviceException)?.code ?: "ondevice_ocr")
                        .put("detail", (e as? OcrOnDeviceException)?.detail ?: OnDeviceLoadFail.causeDetail(e)),
                )
            } finally {
                recognizeBusy.set(false)
            }
        }
    }

    private fun startRecognizeAsync(body: JSONObject): JSONObject {
        if (!(ToolModelBridge.modelDownload?.invoke() == true)) {
            throw OcrOnDeviceException(403, "当前安装包不能本机识字", "play_store")
        }
        val source = body.optString("source", "").trim()
        if (source != "album" && source != "camera") {
            throw OcrOnDeviceException(400, "请从相册或相机选一张图。", "source_unsupported")
        }
        if (body.has("dataUrl") || body.has("base64") || body.has("image") || body.has("pngBase64")) {
            throw OcrOnDeviceException(400, "请从相册或相机选一张图。", "source_unsupported")
        }
        val packId = body.optString("packId", "").trim()
        val manifest =
            OcrPackManifest.find(packId)
                ?: throw OcrOnDeviceException(400, "没有这个识别模型。", "unknown_pack")
        if (!ModelPackBridge.isInstalled(context.filesDir, manifest.toSpec())) {
            throw OcrOnDeviceException(404, "尚未安装文字识别模型。", "need_engine")
        }
        if (!OrtEngine.isInstalled(context)) {
            throw OcrOnDeviceException(404, "还没有识字引擎", "need_engine")
        }
        val picker = onNeedPick
            ?: throw OcrOnDeviceException(501, "请在已安装的随造里打开。", "need_installed")
        if (!recognizeBusy.compareAndSet(false, true)) {
            throw OcrOnDeviceException(409, "正在识别，请稍后再试。", "ocr_busy")
        }
        val requestId = UUID.randomUUID().toString()
        pendingRequestId = requestId
        pendingPackId = packId
        try {
            picker.invoke(source, requestId)
        } catch (e: Throwable) {
            pendingRequestId = null
            pendingPackId = null
            recognizeBusy.set(false)
            throw e
        }
        return JSONObject().put("started", true).put("requestId", requestId)
    }

    private fun recognizeUri(uri: Uri, packId: String): Pair<String, JSONArray> {
        ensureEngineReady()
        ensurePackLoaded(packId)
        val bitmap = decodeBounded(uri)
        return try {
            runPipeline(bitmap)
        } finally {
            if (!bitmap.isRecycled) bitmap.recycle()
        }
    }

    private fun decodeBounded(uri: Uri): Bitmap {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        val longEdge = max(bounds.outWidth, bounds.outHeight).coerceAtLeast(1)
        var sample = 1
        while (longEdge / sample > OcrPackManifest.MAX_LONG_EDGE * 2) {
            sample *= 2
        }
        val opts = BitmapFactory.Options().apply { inSampleSize = sample }
        val raw =
            context.contentResolver.openInputStream(uri)?.use {
                BitmapFactory.decodeStream(it, null, opts)
            } ?: throw OcrOnDeviceException(400, "读不了这张图。", "bad_image")
        val scaled = scaleLongEdge(raw, OcrPackManifest.MAX_LONG_EDGE)
        if (scaled !== raw && !raw.isRecycled) raw.recycle()
        return scaled
    }

    private fun scaleLongEdge(src: Bitmap, maxLong: Int): Bitmap {
        val longEdge = max(src.width, src.height)
        if (longEdge <= maxLong) return src
        val scale = maxLong.toFloat() / longEdge
        val w = (src.width * scale).roundToInt().coerceAtLeast(1)
        val h = (src.height * scale).roundToInt().coerceAtLeast(1)
        return Bitmap.createScaledBitmap(src, w, h, true)
    }

    private fun runPipeline(src: Bitmap): Pair<String, JSONArray> {
        val detSession = synchronized(lock) { det }
        val clsSession = synchronized(lock) { cls }
        val recSession = synchronized(lock) { rec }
        val dict = synchronized(lock) { keys }
        val environment = synchronized(lock) { env }
        if (detSession == null || clsSession == null || recSession == null || environment == null || dict.isEmpty()) {
            throw OcrOnDeviceException(500, "识字模型没准备好", "ocr_internal")
        }
        val detMap = runDet(environment, detSession, src)
        val boxes =
            OcrDbPostprocess.boxes(
                detMap.first,
                detMap.second,
                detMap.third,
                src.width,
                src.height,
            )
        val blocks = JSONArray()
        val lines = mutableListOf<String>()
        for (box in boxes) {
            var crop = crop(src, box)
            try {
                if (shouldRotate(environment, clsSession, crop)) {
                    val rotated = rotate180(crop)
                    if (rotated !== crop && !crop.isRecycled) crop.recycle()
                    crop = rotated
                }
                val decoded = runRec(environment, recSession, crop, dict)
                val text = decoded.first.trim()
                if (text.isEmpty()) continue
                lines.add(text)
                blocks.put(
                    JSONObject()
                        .put("text", text)
                        .put("score", decoded.second.toDouble())
                        .put(
                            "box",
                            JSONArray()
                                .put(box.x1)
                                .put(box.y1)
                                .put(box.x2)
                                .put(box.y1)
                                .put(box.x2)
                                .put(box.y2)
                                .put(box.x1)
                                .put(box.y2),
                        ),
                )
            } finally {
                if (!crop.isRecycled) crop.recycle()
            }
        }
        return lines.joinToString("\n") to blocks
    }

    private fun runDet(
        environment: OrtEnvironment,
        session: OrtSession,
        src: Bitmap,
    ): Triple<FloatArray, Int, Int> {
        val padded = pad32(src.width, src.height)
        val chw = bitmapToChw(src, padded.first, padded.second, DET_MEAN, DET_STD)
        return tensor(environment, session, chw, 1, 3, padded.second.toLong(), padded.first.toLong()) { result ->
            val value = result[0].value
            val arr = flatten(value)
            val spatial = (arr.size).coerceAtLeast(1)
            val h = padded.second
            val w = padded.first
            if (spatial == h * w) Triple(arr, w, h) else Triple(arr, w, spatial / w.coerceAtLeast(1))
        }
    }

    private fun shouldRotate(
        environment: OrtEnvironment,
        session: OrtSession,
        crop: Bitmap,
    ): Boolean {
        val resized = Bitmap.createScaledBitmap(crop, 192, 48, true)
        return try {
            val chw = bitmapToChw(resized, 192, 48, CLS_MEAN, CLS_STD)
            tensor(environment, session, chw, 1, 3, 48, 192) { result ->
                val arr = flatten(result[0].value)
                if (arr.size < 2) false
                else arr[1] > arr[0] && arr[1] > 0.9f
            }
        } finally {
            if (resized !== crop && !resized.isRecycled) resized.recycle()
        }
    }

    private fun runRec(
        environment: OrtEnvironment,
        session: OrtSession,
        crop: Bitmap,
        dict: List<String>,
    ): Pair<String, Float> {
        val targetH = 48
        val scale = targetH.toFloat() / crop.height.coerceAtLeast(1)
        val w = (crop.width * scale).roundToInt().coerceIn(16, 320)
        val resized = Bitmap.createScaledBitmap(crop, w, targetH, true)
        return try {
            val chw = bitmapToChw(resized, w, targetH, REC_MEAN, REC_STD)
            tensor(environment, session, chw, 1, 3, targetH.toLong(), w.toLong()) { result ->
                val raw = result[0].value
                val shape = inferTimeClasses(raw)
                OcrCtcDecode.decode(flatten(raw), shape.first, shape.second, dict)
            }
        } finally {
            if (resized !== crop && !resized.isRecycled) resized.recycle()
        }
    }

    private fun inferTimeClasses(value: Any): Pair<Int, Int> {
        if (value is Array<*>) {
            val first = value.firstOrNull()
            if (first is Array<*>) {
                val row = first.firstOrNull()
                if (row is FloatArray) return first.size to row.size
            }
            if (first is FloatArray) return value.size to first.size
        }
        return 1 to 1
    }

    private fun flatten(value: Any): FloatArray {
        return when (value) {
            is FloatArray -> value
            is Array<*> -> {
                val parts = value.map { flatten(it!!) }
                val out = FloatArray(parts.sumOf { it.size })
                var o = 0
                for (part in parts) {
                    part.copyInto(out, o)
                    o += part.size
                }
                out
            }
            else -> floatArrayOf()
        }
    }

    private fun <T> tensor(
        environment: OrtEnvironment,
        session: OrtSession,
        chw: FloatArray,
        n: Long,
        c: Long,
        h: Long,
        w: Long,
        read: (OrtSession.Result) -> T,
    ): T {
        val inputName = session.inputNames.first()
        val shape = longArrayOf(n, c, h, w)
        val tensor = OnnxTensor.createTensor(environment, FloatBuffer.wrap(chw), shape)
        tensor.use {
            session.run(mapOf(inputName to it)).use { result ->
                return read(result)
            }
        }
    }

    private fun bitmapToChw(
        src: Bitmap,
        destW: Int,
        destH: Int,
        mean: FloatArray,
        std: FloatArray,
    ): FloatArray {
        val pixels = IntArray(src.width * src.height)
        src.getPixels(pixels, 0, src.width, 0, 0, src.width, src.height)
        val out = FloatArray(3 * destW * destH)
        val plane = destW * destH
        for (y in 0 until destH) {
            val sy = if (y < src.height) y else src.height - 1
            for (x in 0 until destW) {
                val sx = if (x < src.width) x else src.width - 1
                val p = pixels[sy * src.width + sx]
                val r = ((p shr 16) and 0xff) / 255f
                val g = ((p shr 8) and 0xff) / 255f
                val b = (p and 0xff) / 255f
                val i = y * destW + x
                out[i] = (r - mean[0]) / std[0]
                out[plane + i] = (g - mean[1]) / std[1]
                out[plane * 2 + i] = (b - mean[2]) / std[2]
            }
        }
        return out
    }

    private fun pad32(w: Int, h: Int): Pair<Int, Int> {
        fun up(v: Int): Int = if (v % 32 == 0) v else v + (32 - v % 32)
        return up(w) to up(h)
    }

    private fun crop(src: Bitmap, box: OcrDbPostprocess.Box): Bitmap {
        val x = box.x1.coerceIn(0, src.width - 1)
        val y = box.y1.coerceIn(0, src.height - 1)
        val w = (box.x2 - box.x1).coerceIn(1, src.width - x)
        val h = (box.y2 - box.y1).coerceIn(1, src.height - y)
        return Bitmap.createBitmap(src, x, y, w, h)
    }

    private fun rotate180(src: Bitmap): Bitmap {
        val m = Matrix().apply { postRotate(180f) }
        return Bitmap.createBitmap(src, 0, 0, src.width, src.height, m, true)
    }

    private fun availableBody(): JSONObject {
        val arr = JSONArray()
        installedIds().forEach { arr.put(it) }
        val mem = memoryInfo()
        val abi = Build.SUPPORTED_ABIS.firstOrNull().orEmpty()
        val arm64 = abi.contains("arm64", ignoreCase = true)
        return JSONObject()
            .put("available", (ToolModelBridge.capOn?.invoke("ondevice.ocr") == true) && arm64)
            .put("packs", arr)
            .put("abi", abi)
            .put("totalRamMb", mem.first)
            .put("availMb", mem.second)
            .put("engineLinked", OrtEngine.isLinked(context))
            .put("engineInstalled", OrtEngine.isInstalled(context))
    }

    private fun engineBody(): JSONObject = OrtEngine.statusJson(context)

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
                emitNative(
                    JSONObject()
                        .put("event", "error")
                        .put("packId", packId)
                        .put("error", e.message ?: "文件不完整，请再试一次。")
                        .put("code", (e as? OcrOnDeviceException)?.code ?: "ondevice_ocr"),
                )
            } finally {
                synchronized(downloadLock) {
                    if (activeDownloadPackId == packId) activeDownloadPackId = null
                }
            }
        }
    }

    fun downloadAndInstall(packId: String) {
        val manifest =
            OcrPackManifest.find(packId)
                ?: throw OcrOnDeviceException(400, "没有这个识别模型。", "unknown_pack")
        val abi = Build.SUPPORTED_ABIS.firstOrNull().orEmpty()
        if (!abi.contains("arm64", ignoreCase = true)) {
            throw OcrOnDeviceException(501, "这台手机目前不适合本机识字。", "abi")
        }
        ensureEngineReady()
        synchronized(downloadLock) { activeDownloadPackId = packId }
        try {
            ModelPackBridge.downloadAndInstall(
                context.filesDir,
                manifest.toSpec(),
                { false },
            ) { received, total ->
                emitProgress(packId, received, total)
            }
        } catch (e: OnDevicePackException) {
            throw OcrOnDeviceException(e.status, e.message ?: "准备失败，请重试。", e.code)
        }
    }

    private fun removePack(packId: String): JSONObject {
        if (packId.isBlank()) throw OcrOnDeviceException(400, "缺少识字模型", "unknown_pack")
        cancelDownload(packId)
        synchronized(lock) {
            if (loadedPackId == packId) unloadSessions()
            File(packsRoot, packId).deleteRecursively()
        }
        emitStatus()
        return JSONObject().put("removed", true).put("packId", packId)
    }

    private fun startEngineDownloadAsync() {
        if (engineDownloadRunning) return
        engineDownloadRunning = true
        engineDownloadCanceled = false
        executor.execute {
            try {
                ensureEngineReady()
                emitNative(JSONObject().put("event", "done").put("packId", engineProgressPackId))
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
                    emitNative(
                        JSONObject()
                            .put("event", "error")
                            .put("packId", engineProgressPackId)
                            .put("error", e.message ?: "识字引擎下载失败，请再试。")
                            .put("code", (e as? OcrOnDeviceException)?.code ?: "ondevice_ocr"),
                    )
                }
            } finally {
                engineDownloadRunning = false
                engineDownloadCanceled = false
            }
        }
    }

    private fun cancelEngineDownload(): JSONObject {
        if (!engineDownloadRunning) return JSONObject().put("canceled", false)
        engineDownloadCanceled = true
        OrtEngine.cancelEngine()
        return JSONObject().put("canceled", true)
    }

    private fun removeEngine(): JSONObject {
        cancelDownload(engineProgressPackId)
        synchronized(lock) {
            unloadSessions()
            OrtEngine.removeEngine(context)
        }
        emitStatus()
        return JSONObject().put("removed", true).put("packId", engineProgressPackId)
    }

    private fun ensureEngineReady() {
        synchronized(engineReadyLock) {
            if (OrtEngine.isInstalled(context)) {
                OrtEngine.ensureReady(context)
                return
            }
            ensureFreeSpace(OrtEngine.minAvailMb)
            engineDownloadRunning = true
            try {
                OrtEngine.downloadEngine(context, { engineDownloadCanceled }) { received, total ->
                    emitProgress(engineProgressPackId, received, total)
                }
            } finally {
                engineDownloadRunning = false
            }
        }
    }

    private fun ensurePackLoaded(packId: String) {
        synchronized(lock) {
            if (loadedPackId == packId && det != null && rec != null && cls != null) return
            unloadSessions()
            OrtEngine.ensureReady(context)
            val pack =
                OcrPackManifest.find(packId)
                    ?: throw OcrOnDeviceException(404, "尚未安装文字识别模型。", "need_engine")
            val root = File(packsRoot, packId)
            val detFile = File(root, OcrPackManifest.filePath(pack, "det"))
            val recFile = File(root, OcrPackManifest.filePath(pack, "rec"))
            val clsFile = File(root, OcrPackManifest.filePath(pack, "cls"))
            val keyFile = File(root, OcrPackManifest.filePath(pack, "keys"))
            if (!detFile.isFile || !recFile.isFile || !clsFile.isFile) {
                throw OcrOnDeviceException(404, "尚未安装文字识别模型。", "need_engine")
            }
            val environment =
                try {
                    OrtEnvironment.getEnvironment()
                } catch (e: Throwable) {
                    Log.e(TAG, "OrtEnvironment.getEnvironment failed", e)
                    throw OcrOnDeviceException(501, "识字引擎没准备好，请重新下载", "ocr_ort_init_failed")
                }
            val opts = OrtSession.SessionOptions()
            try {
                env = environment
                det = environment.createSession(detFile.absolutePath, opts)
                cls = environment.createSession(clsFile.absolutePath, opts)
                rec = environment.createSession(recFile.absolutePath, opts)
                keys = OcrCtcDecode.loadKeys(keyFile)
                loadedPackId = packId
            } catch (e: Throwable) {
                unloadSessions()
                throw e
            } finally {
                opts.close()
            }
        }
    }

    private fun unloadSessions() {
        det?.close()
        cls?.close()
        rec?.close()
        det = null
        cls = null
        rec = null
        keys = emptyList()
        loadedPackId = null
        env = null
    }

    private fun cancelDownload(packId: String): JSONObject {
        synchronized(downloadLock) {
            val cancelEngine = packId.isBlank() || packId == engineProgressPackId
            if (cancelEngine && engineDownloadRunning) {
                engineDownloadCanceled = true
                OrtEngine.cancelEngine()
            }
            if (packId.isBlank()) {
                ModelPackBridge.cancelAll()
                activeDownloadPackId = null
                return JSONObject().put("canceled", true).put("packId", packId)
            }
            if (packId != engineProgressPackId && activeDownloadPackId != packId) {
                return JSONObject().put("canceled", cancelEngine && engineDownloadRunning).put("packId", packId)
            }
            if (packId != engineProgressPackId) {
                ModelPackBridge.cancel(packId)
                activeDownloadPackId = null
            }
        }
        return JSONObject().put("canceled", true).put("packId", packId)
    }

    private fun ensureFreeSpace(minAvailMb: Long) {
        if (minAvailMb <= 0) return
        val stat = StatFs(context.filesDir.path)
        val availMb = stat.availableBytes / (1024 * 1024)
        if (availMb < minAvailMb) {
            throw OcrOnDeviceException(507, "存储空间不足，请清理后再试。", "low_storage")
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

    private fun err(status: Int, message: String, code: String? = null, detail: String? = null): String {
        val b = JSONObject().put("error", message)
        if (!code.isNullOrBlank()) b.put("code", code)
        if (!detail.isNullOrBlank()) b.put("detail", detail)
        return JSONObject().put("ok", false).put("status", status).put("body", b).toString()
    }

    companion object {
        private const val TAG = "OcrOnDevice"
        private val DET_MEAN = floatArrayOf(0.485f, 0.456f, 0.406f)
        private val DET_STD = floatArrayOf(0.229f, 0.224f, 0.225f)
        private val CLS_MEAN = floatArrayOf(0.5f, 0.5f, 0.5f)
        private val CLS_STD = floatArrayOf(0.5f, 0.5f, 0.5f)
        private val REC_MEAN = floatArrayOf(0.5f, 0.5f, 0.5f)
        private val REC_STD = floatArrayOf(0.5f, 0.5f, 0.5f)

        @Volatile
        var instance: OcrOnDeviceCore? = null
            private set
    }
}
