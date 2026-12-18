package app.sepzok.runtime.laya

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import android.app.ActivityManager
import android.content.Context
import android.os.Build
import android.util.Log
import app.sepzok.plugin.ModelPackBridge
import app.sepzok.plugin.OrtEngine
import app.sepzok.plugin.ToolModelBridge
import app.sepzok.runtime.ondevice.OnDeviceLoadFail
import app.sepzok.runtime.ondevice.OnDevicePackException
import java.io.File
import java.nio.LongBuffer
import java.util.concurrent.Executors
import org.json.JSONArray
import org.json.JSONObject
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Multilingual Laya on-device decisions via OrtSession + DJL tokenizer.
 * methods: available | downloadAndReady | cancelDownload | remove | systemOne
 */
class LayaOnDeviceCore(
    appContext: Context,
    private val onNativeEvent: ((JSONObject) -> Unit)? = null,
) {
    private val context = appContext.applicationContext
    private val executor = Executors.newCachedThreadPool()
    private val downloadLock = Any()
    private val lock = Any()
    private var activeDownloadPackId: String? = null
    private var env: OrtEnvironment? = null
    private var session: OrtSession? = null
    private var tokenizer: LayaTokenizer? = null
    private var agentCfg: JSONObject = JSONObject()
    private var loadedPackId: String? = null

    private val packsRoot: File
        get() = File(context.filesDir, "ondevice-laya-packs").also { it.mkdirs() }

    fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body = if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "available" -> ok(availableBody())
                "downloadAndReady" -> {
                    val packId = body.optString("packId", LayaPackManifest.MULTILINGUAL_ID).trim()
                    if (packId.isEmpty()) return err(400, "缺少决策模型", "unknown_pack")
                    startDownloadAsync(packId)
                    ok(JSONObject().put("started", true).put("packId", packId))
                }
                "cancelDownload" -> ok(cancelDownload(body.optString("packId", "").trim()))
                "remove" -> ok(removePack(body.optString("packId", "").trim()))
                "systemOne" -> ok(systemOne(body))
                else -> err(400, "未知方法：$method")
            }
        } catch (e: LayaOnDeviceException) {
            err(e.status, e.message ?: "本机决策失败", e.code, e.detail)
        } catch (e: Throwable) {
            Log.e(TAG, "decisionRpc failed", e)
            err(500, "本机决策异常，请稍后再试", "laya_internal", OnDeviceLoadFail.causeDetail(e))
        }
    }

    fun shutdown() {
        cancelDownload("")
        synchronized(lock) { unloadSessions() }
        executor.shutdownNow()
    }

    private fun availableBody(): JSONObject {
        val abi = Build.SUPPORTED_ABIS.firstOrNull().orEmpty()
        val arm64 = abi.contains("arm64", ignoreCase = true)
        val mem = memoryInfo()
        val packs = JSONArray()
        for (entry in LayaPackManifest.ENTRIES) {
            val installed =
                ModelPackBridge.isInstalled(context.filesDir, entry.toSpec())
            packs.put(
                JSONObject()
                    .put("id", entry.id)
                    .put("bytes", entry.bytes)
                    .put("installed", installed)
                    .put("minTotalRamMb", entry.minTotalRamMb)
                    .put("minAvailMb", entry.minAvailMb),
            )
        }
        return JSONObject()
            .put("available", (ToolModelBridge.capOn?.invoke("ondevice.decision") == true) && arm64)
            .put("abi", abi)
            .put("ortInstalled", OrtEngine.isInstalled(context))
            .put("tokenizerInstalled", LayaTokenizerEngineLoader.isInstalled(context))
            .put("totalRamMb", mem.first)
            .put("availRamMb", mem.second)
            .put("packs", packs)
            .put("loadedPackId", loadedPackId)
    }

    private fun systemOne(body: JSONObject): JSONObject {
        ensureReady(body.optString("packId", LayaPackManifest.MULTILINGUAL_ID).trim().ifEmpty {
            LayaPackManifest.MULTILINGUAL_ID
        })
        val state =
            when {
                body.has("state") && body.get("state") is JSONObject -> body.getJSONObject("state")
                body.has("state") -> body.get("state")
                else -> throw LayaOnDeviceException(400, "缺少 state", "missing_state")
            }
        val questions =
            body.optJSONObject("questions")
                ?: throw LayaOnDeviceException(400, "缺少 questions", "missing_questions")
        if (questions.length() == 0) {
            throw LayaOnDeviceException(400, "questions 不能为空", "empty_questions")
        }
        val entry =
            LayaPackManifest.find(loadedPackId ?: LayaPackManifest.MULTILINGUAL_ID)
                ?: throw LayaOnDeviceException(400, "没有这个决策模型", "unknown_pack")
        val tok =
            tokenizer ?: throw LayaOnDeviceException(501, "决策分词没准备好", "laya_tokenizer_not_ready")
        val sess =
            session ?: throw LayaOnDeviceException(501, "决策模型没准备好", "laya_session_not_ready")
        val environment =
            env ?: throw LayaOnDeviceException(501, "决策引擎没准备好", "laya_ort_not_ready")

        val qKeys = questions.keys().asSequence().toList()
        val builtList = mutableListOf<Triple<String, LayaSequence.InternalQ, LayaSequence.Built>>()
        for (key in qKeys) {
            val qObj = questions.getJSONObject(key)
            val type = qObj.optString("type", "").trim()
            if (type !in LayaSequence.QTYPES.keys) {
                throw LayaOnDeviceException(400, "不支持的问题类型：$type", "bad_qtype")
            }
            val ins = qObj.optString("instructions", "").ifBlank {
                throw LayaOnDeviceException(400, "缺少 instructions", "missing_instructions")
            }
            val crit =
                when {
                    qObj.has("criteria") && qObj.get("criteria") is JSONObject ->
                        jsonObjectToMap(qObj.getJSONObject("criteria"))
                    qObj.has("criteria") && qObj.get("criteria") is JSONArray ->
                        jsonArrayToList(qObj.getJSONArray("criteria"))
                    else -> null
                }
            val internal = LayaSequence.toInternal(type, ins, crit)
            val built =
                LayaSequence.buildSequence(
                    encode = { text -> tok.encodeNoSpecial(text) },
                    ids = tok.special,
                    state = state,
                    q = internal,
                    maxLen = entry.maxLen,
                    headMaxLen = entry.headMaxLen,
                )
            if (built.markers.size != LayaSequence.renderOptions(internal).size) {
                throw LayaOnDeviceException(400, "选项放不下，请减少选项或缩短说明", "options_overflow")
            }
            builtList.add(Triple(key, internal, built))
        }

        val n = builtList.size
        val maxL = builtList.maxOf { it.third.ids.size }
        val maxK = builtList.maxOf { it.third.markers.size }
        val inputIds = longMatrix(n, maxL) { i, t ->
            val built = builtList[i].third
            if (t < built.ids.size) built.ids[t].toLong() else tok.special.pad.toLong()
        }
        val attention = longMatrix(n, maxL) { i, t ->
            if (t < builtList[i].third.ids.size) 1L else 0L
        }
        val markerPos = longMatrix(n, maxK) { i, m ->
            val built = builtList[i].third
            if (m < built.markers.size) built.markers[m].toLong() else 0L
        }
        val markerMask = boolMatrix(n, maxK) { i, m -> m < builtList[i].third.markers.size }
        val qtypes = LongArray(n) { i -> LayaSequence.QTYPES.getValue(builtList[i].second.t).toLong() }

        val answers = JSONObject()
        longTensor(environment, inputIds, n, maxL).use { idsT ->
            longTensor(environment, attention, n, maxL).use { attT ->
                longTensor(environment, markerPos, n, maxK).use { posT ->
                    boolTensor(environment, markerMask, n, maxK).use { maskT ->
                        longTensor1d(environment, qtypes).use { qtT ->
                            val feeds =
                                mapOf(
                                    "input_ids" to idsT,
                                    "attention_mask" to attT,
                                    "marker_pos" to posT,
                                    "marker_mask" to maskT,
                                    "qtype" to qtT,
                                )
                            sess.run(feeds).use { result ->
                                val logitsT =
                                    (result.get("logits").get() as? OnnxTensor)
                                        ?: (result[0].value as OnnxTensor)
                                val logitsArr = logitsT.floatBuffer.duplicate()
                                logitsArr.rewind()
                                val flat = FloatArray(n * maxK)
                                logitsArr.get(flat)
                                for (i in 0 until n) {
                                    val (_, internal, built) = builtList[i]
                                    val k = built.markers.size
                                    val raw = DoubleArray(k) { j -> flat[i * maxK + j].toDouble() }
                                    val qtype = LayaSequence.QTYPES.getValue(internal.t)
                                    val temp = LayaCalibrate.temperatureFor(agentCfg, qtype, k)
                                    val probs =
                                        LayaCalibrate.softmax(LayaCalibrate.applyTemperature(raw, temp))
                                    val conf = LayaCalibrate.confidenceFromProbs(probs)
                                    val opts = LayaSequence.renderOptions(internal)
                                    answers.put(
                                        builtList[i].first,
                                        formatAnswer(internal.t, opts, probs, conf),
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
        return JSONObject()
            .put("answers", answers)
            .put("model", loadedPackId)
            .put("usage", JSONObject().put("questions", n).put("max_len", maxL))
    }

    private fun formatAnswer(
        type: String,
        optionTexts: List<String>,
        probs: DoubleArray,
        confidence: Double,
    ): JSONObject {
        val out = JSONObject().put("confidence", confidence)
        when (type) {
            "choice" -> {
                var best = 0
                for (i in 1 until probs.size) if (probs[i] > probs[best]) best = i
                val labels =
                    optionTexts.map { text ->
                        val colon = text.indexOf(':')
                        if (colon > 0) text.substring(0, colon).trim() else text.trim()
                    }
                val probsObj = JSONObject()
                for (i in labels.indices) probsObj.put(labels[i], probs[i])
                out.put("choice", labels.getOrElse(best) { "" })
                    .put("probabilities", probsObj)
            }
            "score" -> {
                var expected = 0.0
                for (i in probs.indices) expected += i * probs[i]
                val dist = JSONArray()
                for (p in probs) dist.put(p)
                out.put("score", expected).put("distribution", dist)
            }
            else -> {
                // noul: p[1] == P(true)
                out.put("noul", if (probs.size > 1) probs[1] else probs.firstOrNull() ?: 0.0)
            }
        }
        return out
    }

    private fun ensureReady(packId: String) {
        if (!(ToolModelBridge.modelDownload?.invoke() == true)) {
            throw LayaOnDeviceException(403, "当前安装包不能本机决策", "play_store")
        }
        val entry =
            LayaPackManifest.find(packId)
                ?: throw LayaOnDeviceException(400, "没有这个决策模型", "unknown_pack")
        val mem = memoryInfo()
        val gate = LayaPackManifest.loadGateReason(mem.first, mem.second, packId)
        if (gate != null) {
            throw LayaOnDeviceException(
                507,
                when (gate) {
                    "low_ram" -> "这台手机内存不够，装不了决策模型"
                    "low_avail" -> "可用内存不足，请先关掉本机对话模型再试"
                    else -> "当前不能加载决策模型"
                },
                gate,
            )
        }
        if (!OrtEngine.isInstalled(context)) {
            throw LayaOnDeviceException(404, "还没有识字引擎（决策共用推理库）", "need_engine")
        }
        if (!LayaTokenizerEngineLoader.isInstalled(context)) {
            throw LayaOnDeviceException(404, "还没有决策分词引擎", "need_tokenizer_engine")
        }
        if (!ModelPackBridge.isInstalled(context.filesDir, entry.toSpec())) {
            throw LayaOnDeviceException(404, "尚未安装决策模型。", "need_pack")
        }
        ensurePackLoaded(entry)
    }

    private fun ensurePackLoaded(entry: LayaPackManifest.Entry) {
        val packId = entry.id
        synchronized(lock) {
            if (loadedPackId == packId && session != null && tokenizer != null) return
            unloadSessions()
            OrtEngine.ensureReady(context)
            LayaTokenizerEngineLoader.ensureLoaded(context)
            val root = File(packsRoot, packId)
            val onnx = File(root, entry.path("model"))
            val tokJson = File(root, entry.path("tokenizer"))
            val tokCfg = File(root, entry.path("tokenizerConfig"))
            val cfgFile = File(root, entry.path("agent"))
            if (!onnx.isFile) {
                throw LayaOnDeviceException(404, "尚未安装决策模型。", "need_pack")
            }
            val environment =
                try {
                    OrtEnvironment.getEnvironment()
                } catch (e: Throwable) {
                    Log.e(TAG, "OrtEnvironment.getEnvironment failed", e)
                    throw LayaOnDeviceException(501, "决策引擎没准备好，请重新下载识字引擎", "laya_ort_init_failed")
                }
            val opts = OrtSession.SessionOptions()
            try {
                try {
                    opts.addXnnpack(mapOf("intra_op_num_threads" to "4"))
                } catch (e: Throwable) {
                    Log.w(TAG, "XNNPACK unavailable, using CPU", e)
                }
                env = environment
                session = environment.createSession(onnx.absolutePath, opts)
                tokenizer = LayaTokenizer.open(tokJson, tokCfg)
                agentCfg =
                    if (cfgFile.isFile) JSONObject(cfgFile.readText()) else JSONObject()
                loadedPackId = packId
            } catch (e: LayaOnDeviceException) {
                unloadSessions()
                throw e
            } catch (e: Throwable) {
                unloadSessions()
                throw LayaOnDeviceException(501, "决策模型加载失败", "laya_load_failed", e.message)
            } finally {
                opts.close()
            }
        }
    }

    private fun unloadSessions() {
        try {
            session?.close()
        } catch (_: Throwable) {
        }
        try {
            tokenizer?.close()
        } catch (_: Throwable) {
        }
        session = null
        tokenizer = null
        env = null
        loadedPackId = null
        agentCfg = JSONObject()
    }

    private fun startDownloadAsync(packId: String) {
        val entry =
            LayaPackManifest.find(packId)
                ?: throw LayaOnDeviceException(400, "没有这个决策模型", "unknown_pack")
        if (!(ToolModelBridge.modelDownload?.invoke() == true)) {
            throw LayaOnDeviceException(403, "当前安装包不能下载决策模型", "play_store")
        }
        synchronized(downloadLock) {
            if (activeDownloadPackId != null) {
                throw LayaOnDeviceException(409, "已有下载在进行", "download_busy")
            }
            activeDownloadPackId = packId
        }
        executor.execute {
            try {
                if (!OrtEngine.isInstalled(context)) {
                    emitProgress(packId, 0, 0, phase = "engine")
                    OrtEngine.downloadEngine(context, { activeDownloadPackId == null }) { r, t ->
                        emitProgress(packId, r, t, phase = "engine")
                    }
                }
                if (!LayaTokenizerEngineLoader.isInstalled(context)) {
                    emitProgress(packId, 0, 0, phase = "tokenizer")
                    LayaTokenizerEngineLoader.downloadAndInstall(context, { activeDownloadPackId == null }) { r, t ->
                        emitProgress(packId, r, t, phase = "tokenizer")
                    }
                }
                ModelPackBridge.downloadAndInstall(
                    context.filesDir,
                    entry.toSpec(),
                    { activeDownloadPackId == null },
                ) { r, t -> emitProgress(packId, r, t, phase = "pack") }
                emit(
                    JSONObject()
                        .put("event", "done")
                        .put("phase", "done")
                        .put("packId", packId),
                )
            } catch (e: Throwable) {
                if (activeDownloadPackId == null) {
                    emit(
                        JSONObject()
                            .put("event", "cancelled")
                            .put("phase", "cancelled")
                            .put("packId", packId),
                    )
                } else {
                    val msg =
                        when (e) {
                            is LayaOnDeviceException -> e.message
                            is OnDevicePackException -> e.message
                            else -> "决策模型下载失败，请再试。"
                        }
                    emit(
                        JSONObject()
                            .put("event", "error")
                            .put("phase", "error")
                            .put("packId", packId)
                            .put("error", msg)
                            .put("code", (e as? LayaOnDeviceException)?.code ?: (e as? OnDevicePackException)?.code),
                    )
                }
            } finally {
                synchronized(downloadLock) {
                    if (activeDownloadPackId == packId) activeDownloadPackId = null
                }
            }
        }
    }

    private fun cancelDownload(packId: String): JSONObject {
        val active = synchronized(downloadLock) { activeDownloadPackId }
        if (active != null && (packId.isEmpty() || packId == active)) {
            activeDownloadPackId = null
            ModelPackBridge.cancel(active)
            LayaTokenizerEngineLoader.cancelActiveDownload()
            OrtEngine.cancelEngine()
        }
        return JSONObject().put("cancelled", true)
    }

    private fun removePack(packId: String): JSONObject {
        val id = packId.ifBlank { LayaPackManifest.MULTILINGUAL_ID }
        val entry = LayaPackManifest.find(id) ?: return JSONObject().put("removed", false)
        synchronized(lock) {
            if (loadedPackId == id) unloadSessions()
        }
        ModelPackBridge.remove(context.filesDir, entry.toSpec())
        return JSONObject().put("removed", true).put("packId", id)
    }

    private fun emitProgress(packId: String, received: Long, total: Long, phase: String) {
        emit(
            JSONObject()
                .put("event", "progress")
                .put("phase", phase)
                .put("packId", packId)
                .put("received", received)
                .put("total", total),
        )
    }

    private fun emit(event: JSONObject) {
        onNativeEvent?.invoke(event)
    }

    private fun memoryInfo(): Pair<Long, Long> {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val info = ActivityManager.MemoryInfo()
        am.getMemoryInfo(info)
        return (info.totalMem / (1024 * 1024)) to (info.availMem / (1024 * 1024))
    }

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(status: Int, error: String, code: String? = null, detail: String? = null): String {
        val body = JSONObject().put("error", error)
        if (code != null) body.put("code", code)
        if (detail != null) body.put("detail", detail)
        return JSONObject().put("ok", false).put("status", status).put("body", body).toString()
    }

    private fun jsonObjectToMap(obj: JSONObject): Map<String, String?> {
        val out = linkedMapOf<String, String?>()
        val keys = obj.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            val v = obj.opt(k)
            out[k] = if (v == null || v == JSONObject.NULL) null else v.toString()
        }
        return out
    }

    private fun jsonArrayToList(arr: JSONArray): List<String> {
        val out = ArrayList<String>(arr.length())
        for (i in 0 until arr.length()) out.add(arr.optString(i, ""))
        return out
    }

    private fun longMatrix(rows: Int, cols: Int, fill: (Int, Int) -> Long): Array<LongArray> =
        Array(rows) { r -> LongArray(cols) { c -> fill(r, c) } }

    private fun boolMatrix(rows: Int, cols: Int, fill: (Int, Int) -> Boolean): Array<BooleanArray> =
        Array(rows) { r -> BooleanArray(cols) { c -> fill(r, c) } }

    private fun longTensor(
        environment: OrtEnvironment,
        data: Array<LongArray>,
        rows: Int,
        cols: Int,
    ): OnnxTensor {
        val buf =
            ByteBuffer.allocateDirect(rows * cols * java.lang.Long.BYTES)
                .order(ByteOrder.nativeOrder())
                .asLongBuffer()
        for (r in 0 until rows) for (c in 0 until cols) buf.put(data[r][c])
        buf.rewind()
        return OnnxTensor.createTensor(environment, buf, longArrayOf(rows.toLong(), cols.toLong()))
    }

    private fun longTensor1d(environment: OrtEnvironment, data: LongArray): OnnxTensor {
        val buf =
            ByteBuffer.allocateDirect(data.size * java.lang.Long.BYTES)
                .order(ByteOrder.nativeOrder())
                .asLongBuffer()
        buf.put(data)
        buf.rewind()
        return OnnxTensor.createTensor(environment, buf, longArrayOf(data.size.toLong()))
    }

    private fun boolTensor(
        environment: OrtEnvironment,
        data: Array<BooleanArray>,
        rows: Int,
        cols: Int,
    ): OnnxTensor {
        // ORT Java maps boolean tensors from boolean[][] cleanly.
        return OnnxTensor.createTensor(environment, data)
    }

    companion object {
        private const val TAG = "LayaOnDevice"
    }
}
