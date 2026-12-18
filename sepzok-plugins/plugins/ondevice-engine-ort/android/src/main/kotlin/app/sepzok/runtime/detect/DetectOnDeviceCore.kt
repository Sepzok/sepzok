package app.sepzok.runtime.detect

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.util.Base64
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
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min

class DetectOnDeviceCore(
    appContext: Context,
    private val onNativeEvent: ((JSONObject) -> Unit)? = null,
) {
    private val context = appContext.applicationContext
    private val executor = Executors.newCachedThreadPool()
    private val lock = Any()
    private val downloadLock = Any()
    private var activeDownloadPackId: String? = null
    private var env: OrtEnvironment? = null
    private val sessions = mutableMapOf<String, OrtSession>()
    @Volatile var onNeedPick: ((source: String, requestId: String) -> Unit)? = null
    private var pendingRequestId: String? = null
    private var pendingKinds: List<String> = emptyList()
    private val stillBusy = AtomicBoolean(false)
    private val frameBusy = AtomicBoolean(false)

    private val packsRoot: File
        get() = File(context.filesDir, "ondevice-detect-packs").also { it.mkdirs() }

    fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body = if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "available" -> ok(availableBody())
                "downloadAndReady" -> {
                    val packId = body.optString("packId", "").trim()
                    if (packId.isEmpty()) return err(400, "没有这个识别模型。", "unknown_pack")
                    startDownloadAsync(packId)
                    ok(JSONObject().put("started", true).put("packId", packId))
                }
                "cancelDownload" -> ok(cancelDownload(body.optString("packId", "").trim()))
                "remove" -> ok(removePack(body.optString("packId", "").trim()))
                "detectAsync" -> ok(startDetectAsync(body))
                "detectFrame" -> ok(detectFrame(body))
                else -> err(400, "未知方法：$method")
            }
        } catch (e: DetectOnDeviceException) {
            err(e.status, e.message ?: "本机识别失败", e.code, e.detail)
        } catch (e: Throwable) {
            Log.e(TAG, "detectRpc failed", e)
            err(500, "本机识别异常，请稍后再试", "detect_internal", OnDeviceLoadFail.causeDetail(e))
        }
    }

    fun shutdown() {
        cancelDownload("")
        pendingRequestId = null
        stillBusy.set(false)
        frameBusy.set(false)
        synchronized(lock) { unloadSessions() }
        executor.shutdownNow()
    }

    fun onPickedImage(uri: Uri?) {
        val requestId = pendingRequestId
        val kinds = pendingKinds
        pendingRequestId = null
        pendingKinds = emptyList()
        if (requestId.isNullOrBlank()) return
        if (uri == null) {
            stillBusy.set(false)
            emitNative(
                JSONObject()
                    .put("event", "cancelled")
                    .put("phase", "cancelled")
                    .put("requestId", requestId)
                    .put("boxes", JSONArray()),
            )
            return
        }
        executor.execute {
            try {
                val boxes = detectUri(uri, kinds)
                emitNative(
                    JSONObject()
                        .put("event", "done")
                        .put("phase", "done")
                        .put("requestId", requestId)
                        .put("boxes", boxes),
                )
            } catch (e: Throwable) {
                Log.e(TAG, "detect still failed", e)
                emitNative(
                    JSONObject()
                        .put("event", "error")
                        .put("phase", "error")
                        .put("requestId", requestId)
                        .put("error", e.message ?: "这张图识别失败，请再试一次。")
                        .put("code", (e as? DetectOnDeviceException)?.code ?: "ondevice_detect")
                        .put("detail", (e as? DetectOnDeviceException)?.detail ?: OnDeviceLoadFail.causeDetail(e)),
                )
            } finally {
                stillBusy.set(false)
            }
        }
    }

    private fun startDetectAsync(body: JSONObject): JSONObject {
        if (!(ToolModelBridge.capOn?.invoke("ondevice.detect") == true)) {
            throw DetectOnDeviceException(403, "当前安装包不能本机识别", "shipping_cap")
        }
        val source = body.optString("source", "").trim()
        if (source != "album" && source != "camera") {
            throw DetectOnDeviceException(400, "请从相册或相机选一张图。", "source_unsupported")
        }
        if (DetectPackManifest.stillRejectsPixels(body)) {
            throw DetectOnDeviceException(400, "请从相册或相机选一张图。", "source_unsupported")
        }
        val kinds = readKinds(body)
        ensureKindsInstalled(kinds)
        if (!OrtEngine.isInstalled(context)) {
            throw DetectOnDeviceException(404, "还没有识字引擎", "need_engine")
        }
        val picker = onNeedPick
            ?: throw DetectOnDeviceException(501, "请在已安装的随造里打开。", "need_installed")
        if (!stillBusy.compareAndSet(false, true)) {
            throw DetectOnDeviceException(409, "正在识别，请稍后再试。", "detect_busy")
        }
        val requestId = UUID.randomUUID().toString()
        pendingRequestId = requestId
        pendingKinds = kinds
        try {
            picker.invoke(source, requestId)
        } catch (e: Throwable) {
            pendingRequestId = null
            pendingKinds = emptyList()
            stillBusy.set(false)
            throw e
        }
        return JSONObject().put("started", true).put("requestId", requestId)
    }

    private fun detectFrame(body: JSONObject): JSONObject {
        if (!(ToolModelBridge.capOn?.invoke("ondevice.detect") == true)) {
            throw DetectOnDeviceException(403, "当前安装包不能本机识别", "shipping_cap")
        }
        if (DetectPackManifest.frameRejectsEncoded(body)) {
            throw DetectOnDeviceException(400, "实时识别只接受缩放后的像素。", "source_unsupported")
        }
        val width = body.optInt("width", 0)
        val height = body.optInt("height", 0)
        if (DetectPackManifest.frameOversize(width, height)) {
            return JSONObject().put("dropped", true).put("boxes", JSONArray())
        }
        val rgbaB64 = body.optString("rgba", "")
        if (rgbaB64.isBlank()) {
            throw DetectOnDeviceException(400, "缺少像素。", "source_unsupported")
        }
        if (!frameBusy.compareAndSet(false, true)) {
            throw DetectOnDeviceException(409, "正在识别，请稍后再试。", "detect_busy")
        }
        return try {
            val kinds = readKinds(body)
            ensureKindsInstalled(kinds)
            val bytes = Base64.decode(rgbaB64, Base64.DEFAULT)
            val bitmap = rgbaToBitmap(bytes, width, height)
            try {
                JSONObject().put("boxes", detectBitmap(bitmap, kinds)).put("dropped", false)
            } finally {
                if (!bitmap.isRecycled) bitmap.recycle()
            }
        } finally {
            frameBusy.set(false)
        }
    }

    private fun detectUri(uri: Uri, kinds: List<String>): JSONArray {
        val bitmap = decodeBounded(uri)
        return try {
            detectBitmap(bitmap, kinds)
        } finally {
            if (!bitmap.isRecycled) bitmap.recycle()
        }
    }

    private fun detectBitmap(src: Bitmap, kinds: List<String>): JSONArray {
        ensureEngineReady()
        val scaled = scaleMaxEdge(src, DetectPackManifest.MAX_LONG_EDGE)
        val out = JSONArray()
        try {
            if (kinds.contains("face")) {
                for (box in runYunet(scaled)) out.put(box)
            }
            if (kinds.contains("object")) {
                for (box in runNanodet(scaled)) out.put(box)
            }
        } finally {
            if (scaled !== src && !scaled.isRecycled) scaled.recycle()
        }
        return out
    }

    private fun runYunet(src: Bitmap): List<JSONObject> {
        val session = sessionFor(DetectPackManifest.FACE_ID)
        val size = pad32(src.width, src.height)
        val chw = bitmapToChw(src, size.first, size.second, mean = null, std = null, scale255 = true)
        val inputName = session.inputNames.first()
        val tensor = OnnxTensor.createTensor(requireEnv(), FloatBuffer.wrap(chw), longArrayOf(1, 3, size.second.toLong(), size.first.toLong()))
        tensor.use {
            session.run(mapOf(inputName to it)).use { result ->
                val byName = result.associate { out -> out.key to (out.value as OnnxTensor) }
                return decodeYunet(byName, src.width, src.height, size.first, size.second)
            }
        }
    }

    private fun decodeYunet(
        outs: Map<String, OnnxTensor>,
        srcW: Int,
        srcH: Int,
        inferW: Int,
        inferH: Int,
    ): List<JSONObject> {
        val found = mutableListOf<JSONObject>()
        for (stride in intArrayOf(8, 16, 32)) {
            val cls = floatCHW(outs["cls_$stride"] ?: continue)
            val obj = floatCHW(outs["obj_$stride"] ?: continue)
            val bbox = floatCHW(outs["bbox_$stride"] ?: continue)
            val h = cls.h
            val w = cls.w
            for (y in 0 until h) {
                for (x in 0 until w) {
                    val score = sigmoid(cls.at(0, y, x)) * sigmoid(obj.at(0, y, x))
                    if (score < 0.6f) continue
                    val x1 = (x - bbox.at(0, y, x)) * stride
                    val y1 = (y - bbox.at(1, y, x)) * stride
                    val x2 = (x + bbox.at(2, y, x)) * stride
                    val y2 = (y + bbox.at(3, y, x)) * stride
                    val nx1 = (x1 / inferW.toFloat()).coerceIn(0f, 1f)
                    val ny1 = (y1 / inferH.toFloat()).coerceIn(0f, 1f)
                    val nx2 = (x2 / inferW.toFloat()).coerceIn(0f, 1f)
                    val ny2 = (y2 / inferH.toFloat()).coerceIn(0f, 1f)
                    found.add(
                        JSONObject()
                            .put("kind", "face")
                            .put("label", "face")
                            .put("score", score.toDouble())
                            .put("x", nx1.toDouble())
                            .put("y", ny1.toDouble())
                            .put("w", (nx2 - nx1).coerceAtLeast(0f).toDouble())
                            .put("h", (ny2 - ny1).coerceAtLeast(0f).toDouble()),
                    )
                }
            }
        }
        return nms(found, 0.4f)
    }

    private fun runNanodet(src: Bitmap): List<JSONObject> {
        val session = sessionFor(DetectPackManifest.OBJECT_ID)
        val infer = 320
        val chw = bitmapToChw(src, infer, infer, mean = floatArrayOf(103.53f, 116.28f, 123.675f), std = floatArrayOf(57.375f, 57.12f, 58.395f), scale255 = true)
        val inputName = session.inputNames.first()
        val tensor = OnnxTensor.createTensor(requireEnv(), FloatBuffer.wrap(chw), longArrayOf(1, 3, infer.toLong(), infer.toLong()))
        tensor.use {
            session.run(mapOf(inputName to it)).use { result ->
                val tensors = result.map { out -> out.key to (out.value as OnnxTensor) }
                return decodeNanodet(tensors, src.width, src.height, infer)
            }
        }
    }

    private fun decodeNanodet(
        outs: List<Pair<String, OnnxTensor>>,
        srcW: Int,
        srcH: Int,
        infer: Int,
    ): List<JSONObject> {
        val maps = outs.map { floatCHW(it.second) }.sortedByDescending { it.h * it.w }
        val strides = intArrayOf(8, 16, 32)
        val found = mutableListOf<JSONObject>()
        maps.forEachIndexed { index, map ->
            val stride = strides.getOrElse(index) { 32 }
            val classes = 80
            val bins = 8
            val channels = map.c
            if (channels < classes) return@forEachIndexed
            val hasDfl = channels >= classes + 4 * bins
            for (y in 0 until map.h) {
                for (x in 0 until map.w) {
                    var best = 0
                    var bestScore = map.at(0, y, x)
                    for (c in 1 until classes) {
                        val s = map.at(c, y, x)
                        if (s > bestScore) {
                            bestScore = s
                            best = c
                        }
                    }
                    val score = sigmoid(bestScore)
                    if (score < 0.4f) continue
                    val cx = (x + 0.5f) * stride
                    val cy = (y + 0.5f) * stride
                    val l: Float
                    val t: Float
                    val r: Float
                    val b: Float
                    if (hasDfl) {
                        l = dfl(map, classes, y, x, bins) * stride
                        t = dfl(map, classes + bins, y, x, bins) * stride
                        r = dfl(map, classes + bins * 2, y, x, bins) * stride
                        b = dfl(map, classes + bins * 3, y, x, bins) * stride
                    } else {
                        l = exp(map.at(classes, y, x)) * stride
                        t = exp(map.at(classes + 1, y, x)) * stride
                        r = exp(map.at(classes + 2, y, x)) * stride
                        b = exp(map.at(classes + 3, y, x)) * stride
                    }
                    val x1 = ((cx - l) / infer).coerceIn(0f, 1f)
                    val y1 = ((cy - t) / infer).coerceIn(0f, 1f)
                    val x2 = ((cx + r) / infer).coerceIn(0f, 1f)
                    val y2 = ((cy + b) / infer).coerceIn(0f, 1f)
                    found.add(
                        JSONObject()
                            .put("kind", "object")
                            .put("label", DetectCocoLabels.NAMES.getOrElse(best) { "object" })
                            .put("score", score.toDouble())
                            .put("x", x1.toDouble())
                            .put("y", y1.toDouble())
                            .put("w", (x2 - x1).toDouble())
                            .put("h", (y2 - y1).toDouble()),
                    )
                }
            }
        }
        return nms(found, 0.5f)
    }

    private fun dfl(map: Chw, start: Int, y: Int, x: Int, bins: Int): Float {
        var maxv = map.at(start, y, x)
        for (i in 1 until bins) maxv = max(maxv, map.at(start + i, y, x))
        var sum = 0f
        var acc = 0f
        for (i in 0 until bins) {
            val e = exp((map.at(start + i, y, x) - maxv).toDouble()).toFloat()
            sum += e
            acc += e * i
        }
        return if (sum <= 0f) 0f else acc / sum
    }

    private fun nms(boxes: List<JSONObject>, iouThresh: Float): List<JSONObject> {
        val sorted = boxes.sortedByDescending { it.optDouble("score") }
        val keep = mutableListOf<JSONObject>()
        for (box in sorted) {
            if (keep.none { iou(it, box) > iouThresh }) keep.add(box)
            if (keep.size >= 32) break
        }
        return keep
    }

    private fun iou(a: JSONObject, b: JSONObject): Float {
        val ax1 = a.optDouble("x")
        val ay1 = a.optDouble("y")
        val ax2 = ax1 + a.optDouble("w")
        val ay2 = ay1 + a.optDouble("h")
        val bx1 = b.optDouble("x")
        val by1 = b.optDouble("y")
        val bx2 = bx1 + b.optDouble("w")
        val by2 = by1 + b.optDouble("h")
        val ix1 = max(ax1, bx1)
        val iy1 = max(ay1, by1)
        val ix2 = min(ax2, bx2)
        val iy2 = min(ay2, by2)
        val inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
        val union = max(0.0, ax2 - ax1) * max(0.0, ay2 - ay1) + max(0.0, bx2 - bx1) * max(0.0, by2 - by1) - inter
        return if (union <= 0) 0f else (inter / union).toFloat()
    }

    private fun sessionFor(packId: String): OrtSession {
        synchronized(lock) {
            sessions[packId]?.let { return it }
            val manifest =
                DetectPackManifest.find(packId)
                    ?: throw DetectOnDeviceException(400, "没有这个识别模型。", "unknown_pack")
            if (!ModelPackBridge.isInstalled(context.filesDir, manifest.toSpec())) {
                throw DetectOnDeviceException(404, "识别模型还没装到这台手机。", "need_engine")
            }
            val onnx = File(packsRoot, "$packId/${manifest.files.first().path}")
            if (!onnx.isFile) throw DetectOnDeviceException(404, "识别模型还没装到这台手机。", "need_engine")
            val session = requireEnv().createSession(onnx.absolutePath, OrtSession.SessionOptions())
            sessions[packId] = session
            return session
        }
    }

    private fun requireEnv(): OrtEnvironment {
        env?.let { return it }
        OrtEngine.ensureReady(context)
        val created = OrtEnvironment.getEnvironment()
        env = created
        return created
    }

    private fun ensureEngineReady() {
        if (!(ToolModelBridge.capOn?.invoke("ondevice.detect") == true)) {
            throw DetectOnDeviceException(403, "当前安装包不能本机识别", "shipping_cap")
        }
        OrtEngine.ensureReady(context)
    }

    private fun ensureKindsInstalled(kinds: List<String>) {
        for (kind in kinds) {
            val id = if (kind == "face") DetectPackManifest.FACE_ID else DetectPackManifest.OBJECT_ID
            val manifest =
                DetectPackManifest.find(id)
                    ?: throw DetectOnDeviceException(400, "没有这个识别模型。", "unknown_pack")
            if (!ModelPackBridge.isInstalled(context.filesDir, manifest.toSpec())) {
                throw DetectOnDeviceException(404, "识别模型还没装到这台手机。", "need_engine")
            }
        }
    }

    private fun readKinds(body: JSONObject): List<String> {
        val arr = body.optJSONArray("kinds")
        val out = mutableListOf<String>()
        if (arr != null) {
            for (i in 0 until arr.length()) {
                val kind = arr.optString(i)
                if (kind == "face" || kind == "object") out.add(kind)
            }
        }
        if (out.isEmpty()) {
            if (installedIds().contains(DetectPackManifest.FACE_ID)) out.add("face")
            if (installedIds().contains(DetectPackManifest.OBJECT_ID)) out.add("object")
        }
        if (out.isEmpty()) {
            throw DetectOnDeviceException(404, "识别模型还没装到这台手机。", "need_engine")
        }
        return out.distinct()
    }

    private fun availableBody(): JSONObject {
        val arr = JSONArray()
        installedIds().forEach { arr.put(it) }
        val abi = Build.SUPPORTED_ABIS.firstOrNull().orEmpty()
        val arm64 = abi.contains("arm64", ignoreCase = true)
        return JSONObject()
            .put("available", (ToolModelBridge.capOn?.invoke("ondevice.detect") == true) && arm64)
            .put("packs", arr)
            .put("abi", abi)
            .put("engineInstalled", OrtEngine.isInstalled(context))
    }

    private fun installedIds(): List<String> {
        val out = mutableListOf<String>()
        packsRoot.listFiles()?.forEach { dir ->
            if (dir.isDirectory && File(dir, ".installed").exists()) out.add(dir.name)
        }
        return out
    }

    private fun startDownloadAsync(packId: String) {
        executor.execute {
            try {
                downloadAndInstall(packId)
                emitNative(JSONObject().put("event", "done").put("packId", packId))
            } catch (e: Throwable) {
                Log.e(TAG, "download failed packId=$packId", e)
                emitNative(
                    JSONObject()
                        .put("event", "error")
                        .put("packId", packId)
                        .put("error", e.message ?: "文件不完整，请再试一次。")
                        .put("code", (e as? DetectOnDeviceException)?.code ?: "ondevice_detect"),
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
            DetectPackManifest.find(packId)
                ?: throw DetectOnDeviceException(400, "没有这个识别模型。", "unknown_pack")
        if (!Build.SUPPORTED_ABIS.any { it.contains("arm64", ignoreCase = true) }) {
            throw DetectOnDeviceException(501, "这台手机目前不适合本机识别。", "abi")
        }
        ensureEngineReady()
        synchronized(downloadLock) { activeDownloadPackId = packId }
        try {
            ModelPackBridge.downloadAndInstall(
                context.filesDir,
                manifest.toSpec(),
                { false },
            ) { received, total ->
                emitNative(
                    JSONObject()
                        .put("event", "progress")
                        .put("packId", packId)
                        .put("received", received)
                        .put("total", total),
                )
            }
        } catch (e: OnDevicePackException) {
            throw DetectOnDeviceException(e.status, e.message ?: "准备失败，请重试。", e.code)
        }
    }

    private fun cancelDownload(packId: String): JSONObject {
        synchronized(downloadLock) {
            if (packId.isBlank() || activeDownloadPackId == packId) {
                ModelPackBridge.cancel(packId.ifBlank { activeDownloadPackId.orEmpty() })
            }
        }
        return JSONObject().put("canceled", true)
    }

    private fun removePack(packId: String): JSONObject {
        if (packId.isBlank()) throw DetectOnDeviceException(400, "没有这个识别模型。", "unknown_pack")
        cancelDownload(packId)
        synchronized(lock) {
            sessions.remove(packId)?.close()
            File(packsRoot, packId).deleteRecursively()
        }
        return JSONObject().put("removed", true).put("packId", packId)
    }

    private fun unloadSessions() {
        sessions.values.forEach { it.close() }
        sessions.clear()
    }

    private fun decodeBounded(uri: Uri): Bitmap {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        val longEdge = max(bounds.outWidth, bounds.outHeight).coerceAtLeast(1)
        val sample = if (longEdge > 1280) longEdge / 1280 else 1
        val opts = BitmapFactory.Options().apply { inSampleSize = sample.coerceAtLeast(1) }
        val decoded =
            context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, opts) }
                ?: throw DetectOnDeviceException(400, "打不开这张图。", "bad_image")
        return scaleMaxEdge(decoded, DetectPackManifest.MAX_LONG_EDGE).also {
            if (it !== decoded && !decoded.isRecycled) decoded.recycle()
        }
    }

    private fun scaleMaxEdge(src: Bitmap, maxEdge: Int): Bitmap {
        val long = max(src.width, src.height)
        if (long <= maxEdge) return src
        val scale = maxEdge / long.toFloat()
        return Bitmap.createScaledBitmap(
            src,
            max(1, (src.width * scale).toInt()),
            max(1, (src.height * scale).toInt()),
            true,
        )
    }

    private fun rgbaToBitmap(bytes: ByteArray, width: Int, height: Int): Bitmap {
        if (bytes.size < width * height * 4) {
            throw DetectOnDeviceException(400, "像素长度不对。", "source_unsupported")
        }
        val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val pixels = IntArray(width * height)
        var i = 0
        for (p in pixels.indices) {
            val r = bytes[i].toInt() and 0xff
            val g = bytes[i + 1].toInt() and 0xff
            val b = bytes[i + 2].toInt() and 0xff
            val a = bytes[i + 3].toInt() and 0xff
            pixels[p] = (a shl 24) or (r shl 16) or (g shl 8) or b
            i += 4
        }
        bmp.setPixels(pixels, 0, width, 0, 0, width, height)
        return bmp
    }

    private fun bitmapToChw(
        src: Bitmap,
        destW: Int,
        destH: Int,
        mean: FloatArray?,
        std: FloatArray?,
        scale255: Boolean,
    ): FloatArray {
        val scaled = if (src.width == destW && src.height == destH) src else Bitmap.createScaledBitmap(src, destW, destH, true)
        val pixels = IntArray(destW * destH)
        scaled.getPixels(pixels, 0, destW, 0, 0, destW, destH)
        if (scaled !== src && !scaled.isRecycled) scaled.recycle()
        val plane = destW * destH
        val out = FloatArray(plane * 3)
        for (i in pixels.indices) {
            val p = pixels[i]
            var r = ((p shr 16) and 0xff).toFloat()
            var g = ((p shr 8) and 0xff).toFloat()
            var b = (p and 0xff).toFloat()
            if (!scale255) {
                r /= 255f
                g /= 255f
                b /= 255f
            }
            if (mean != null && std != null) {
                // OpenCV DNN often feeds BGR.
                val bb = (b - mean[0]) / std[0]
                val gg = (g - mean[1]) / std[1]
                val rr = (r - mean[2]) / std[2]
                out[i] = bb
                out[plane + i] = gg
                out[plane * 2 + i] = rr
            } else {
                out[i] = r
                out[plane + i] = g
                out[plane * 2 + i] = b
            }
        }
        return out
    }

    private fun pad32(w: Int, h: Int): Pair<Int, Int> {
        fun up(v: Int): Int = if (v % 32 == 0) v else v + (32 - v % 32)
        return up(w) to up(h)
    }

    private fun sigmoid(v: Float): Float = (1.0 / (1.0 + exp(-v.toDouble()))).toFloat()

    private data class Chw(val data: FloatArray, val c: Int, val h: Int, val w: Int) {
        fun at(ci: Int, y: Int, x: Int): Float = data[(ci * h + y) * w + x]
    }

    private fun floatCHW(tensor: OnnxTensor): Chw {
        val shape = tensor.info.shape
        val raw = tensor.floatBuffer
        val arr = FloatArray(raw.remaining())
        raw.get(arr)
        return when (shape.size) {
            4 -> Chw(arr, shape[1].toInt(), shape[2].toInt(), shape[3].toInt())
            3 -> Chw(arr, shape[0].toInt(), shape[1].toInt(), shape[2].toInt())
            else -> throw DetectOnDeviceException(500, "模型输出形状不对", "detect_internal")
        }
    }

    private fun emitNative(obj: JSONObject) {
        onNativeEvent?.invoke(obj)
    }

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(status: Int, message: String, code: String? = null, detail: String? = null): String {
        val body = JSONObject().put("error", message)
        if (code != null) body.put("code", code)
        if (!detail.isNullOrBlank()) body.put("detail", detail)
        return JSONObject().put("ok", false).put("status", status).put("body", body).toString()
    }

    companion object {
        private const val TAG = "DetectOnDevice"
    }
}
