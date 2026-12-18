package app.sepzok.runtime.speech

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.NoiseSuppressor
import android.util.Base64
import android.util.Log
import androidx.core.content.ContextCompat
import app.sepzok.plugin.SpeechCapture
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.UUID

/**
 * Host-side PCM capture for Studio / library voice input.
 *
 * OEM WebViews (vivo / Xiaomi / …) often throw `NotReadableError` /
 * "Could not start audio source" from `getUserMedia` even after
 * [Manifest.permission.RECORD_AUDIO] is granted. [AudioRecord] in the
 * app process is the capture truth for the installed Android app.
 *
 * After start, attach system NS/AEC when the device provides them (no AGC:
 * it raises the noise floor between words). stop/snapshot also run
 * [SpeechPcm.denoiseS16le] (100 Hz high-pass + pause gate).
 */
class SpeechRecordCore(
    appContext: Context,
    private val onChunk: ((JSONObject) -> Unit)? = null,
) : SpeechCapture {
    private val context = appContext.applicationContext
    private val lock = Any()
    private var session: MicSession? = null

    override fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "available" ->
                    ok(
                        JSONObject()
                            .put("available", true)
                            .put("sampleRate", TARGET_RATE)
                            .put("maxSeconds", MAX_SECONDS),
                    )
                "start" -> ok(start())
                "stop" -> ok(stop(body.optString("sessionId", "").trim()))
                "cancel" -> ok(cancel(body.optString("sessionId", "").trim()))
                "snapshot" ->
                    ok(
                        snapshot(
                            body.optString("sessionId", "").trim(),
                            if (body.has("sinceByte")) body.optInt("sinceByte", -1) else -1,
                            body.optInt("maxBytes", 16_000),
                        ),
                    )
                // Peer host-mesh: short capture after consent (ignore foreign sessionId).
                "oneshot" -> ok(oneshot(body.optLong("ms", 800L)))
                "level" -> ok(level(body.optString("sessionId", "").trim()))
                "probe" -> ok(probe(body))
                "subscribe" -> ok(subscribe(body))
                "unsubscribe" -> ok(unsubscribe(body.optString("sessionId", "").trim()))
                else -> err(400, "未知语音采集方法：$method", CODE_UNKNOWN_METHOD)
            }
        } catch (e: SpeechRecordException) {
            err(e.status, e.message ?: "语音采集失败", e.code)
        } catch (e: IllegalArgumentException) {
            err(400, e.message ?: "参数无效", "bad_request")
        } catch (e: Throwable) {
            SpeechAsrLog.error("speechRpc failed method=$method", e)
            err(500, "麦克风服务异常，请稍后再试", "speech_record_internal_error")
        }
    }

    override fun shutdown() {
        synchronized(lock) {
            session?.release()
            session = null
        }
    }

    @SuppressLint("MissingPermission")
    private fun start(): JSONObject {
        if (
            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) !=
                PackageManager.PERMISSION_GRANTED
        ) {
            throw SpeechRecordException(403, "需允许使用麦克风", CODE_MIC_PERMISSION)
        }
        synchronized(lock) {
            session?.release()
            session = null
            val opened =
                openRecorder()
                    ?: throw SpeechRecordException(500, "无法打开麦克风", CODE_MIC_BUSY)
            val sess =
                MicSession(
                    id = UUID.randomUUID().toString(),
                    recorder = opened.recorder,
                    sampleRate = opened.sampleRate,
                    readBuf = opened.readBuf,
                )
            try {
                opened.recorder.startRecording()
            } catch (e: IllegalStateException) {
                opened.recorder.release()
                throw SpeechRecordException(500, "无法打开麦克风", CODE_MIC_BUSY, e)
            }
            if (opened.recorder.recordingState != AudioRecord.RECORDSTATE_RECORDING) {
                opened.recorder.release()
                throw SpeechRecordException(500, "无法打开麦克风", CODE_MIC_BUSY)
            }
            sess.effects = attachCaptureEffects(opened.recorder.audioSessionId)
            session = sess
            sess.thread.start()
            return JSONObject()
                .put("sessionId", sess.id)
                .put("sampleRate", TARGET_RATE)
                .put("maxSeconds", MAX_SECONDS)
        }
    }

    private fun stop(sessionId: String): JSONObject {
        val sess =
            synchronized(lock) {
                val current = session
                if (current == null || (sessionId.isNotEmpty() && current.id != sessionId)) {
                    throw SpeechRecordException(400, "没有进行中的录音")
                }
                session = null
                current
            }
        sess.stopCapture()
        val pcm = synchronized(sess.pcm) { sess.pcm.toByteArray() }
        sess.release()
        if (pcm.isEmpty()) {
            throw SpeechRecordException(400, "没有录到声音")
        }
        val wav = finishCaptureWav(pcm, sess.sampleRate)
        SpeechAsrLog.step(
            "mic stop session=${sess.id} pcmBytes=${pcm.size} rate=${sess.sampleRate} " +
                "wavBytes=${wav.bytes.size} denoise=1",
        )
        return JSONObject()
            .put("audioBase64", Base64.encodeToString(wav.bytes, Base64.NO_WRAP))
            .put("format", "wav")
            .put("sampleRate", TARGET_RATE)
            .put("pcmBytes", wav.pcmBytes)
    }

    /** Start → brief capture → stop WAV (for mine peer host-rpc after consent). */
    private fun oneshot(msRaw: Long): JSONObject {
        val ms = msRaw.coerceIn(200L, 3_000L)
        val started = start()
        val sid = started.optString("sessionId", "")
        try {
            Thread.sleep(ms)
        } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
        }
        return stop(sid)
    }

    private fun snapshot(
        sessionId: String,
        sinceByte: Int = -1,
        maxBytes: Int = 16_000,
    ): JSONObject {
        val sess =
            synchronized(lock) {
                val current = session
                if (current == null || (sessionId.isNotEmpty() && current.id != sessionId)) {
                    throw SpeechRecordException(400, "没有进行中的录音")
                }
                current
            }
        val pcm = synchronized(sess.pcm) { sess.pcm.toByteArray() }
        if (sinceByte >= 0) {
            val start = sinceByte.coerceIn(0, pcm.size)
            val take = maxBytes.coerceIn(1, 16_000)
            val end = (start + take).coerceAtMost(pcm.size)
            val slice = pcm.copyOfRange(start, end)
            return JSONObject()
                .put("chunk", true)
                .put("format", "pcm_s16le")
                .put(
                    "pcmBase64",
                    if (slice.isEmpty()) "" else Base64.encodeToString(slice, Base64.NO_WRAP),
                )
                .put("nextByte", end)
                .put("sampleRate", TARGET_RATE)
                .put("pcmBytes", slice.size)
        }
        if (pcm.isEmpty()) {
            return JSONObject()
                .put("audioBase64", "")
                .put("format", "wav")
                .put("sampleRate", TARGET_RATE)
                .put("pcmBytes", 0)
        }
        val wav = finishCaptureWav(pcm, sess.sampleRate)
        return JSONObject()
            .put("audioBase64", Base64.encodeToString(wav.bytes, Base64.NO_WRAP))
            .put("format", "wav")
            .put("sampleRate", TARGET_RATE)
            .put("pcmBytes", wav.pcmBytes)
    }

    private fun level(sessionId: String): JSONObject {
        val sess =
            synchronized(lock) {
                val current = session
                if (current == null || (sessionId.isNotEmpty() && current.id != sessionId)) {
                    throw SpeechRecordException(400, "没有进行中的录音")
                }
                current
            }
        val pcm = synchronized(sess.pcm) { sess.pcm.toByteArray() }
        return JSONObject().put("rms", SpeechRecordProbe.recentRms(pcm, sess.sampleRate))
    }

    private fun probe(body: JSONObject): JSONObject {
        val sessionId = body.optString("sessionId", "").trim()
        val detail = body.optString("detail", "rms").trim().ifEmpty { "rms" }
        if (detail != "rms" && detail != "bars" && detail != "samples") {
            throw SpeechRecordException(400, "未知 probe detail：$detail", "bad_request")
        }
        val length =
            SpeechRecordProbe.clampToAllowlist(
                body.optInt("length", SpeechRecordProbe.DEFAULT_LENGTH),
                SpeechRecordProbe.LENGTHS,
                SpeechRecordProbe.DEFAULT_LENGTH,
            )
        val barCount =
            SpeechRecordProbe.clampToAllowlist(
                body.optInt("barCount", SpeechRecordProbe.DEFAULT_BAR_COUNT),
                SpeechRecordProbe.BAR_COUNTS,
                SpeechRecordProbe.DEFAULT_BAR_COUNT,
            )
        val sess =
            synchronized(lock) {
                val current = session
                if (current == null || (sessionId.isNotEmpty() && current.id != sessionId)) {
                    throw SpeechRecordException(400, "没有进行中的录音")
                }
                current
            }
        val pcm = synchronized(sess.pcm) { sess.pcm.toByteArray() }
        return SpeechRecordProbe.probe(pcm, sess.sampleRate, detail, length, barCount)
    }

    private fun subscribe(body: JSONObject): JSONObject {
        val sessionId = body.optString("sessionId", "").trim()
        val hopMs =
            SpeechRecordProbe.clampToAllowlist(
                body.optInt("hopMs", SpeechRecordProbe.DEFAULT_HOP_MS),
                SpeechRecordProbe.HOP_MS,
                SpeechRecordProbe.DEFAULT_HOP_MS,
            )
        val formatRaw = body.optString("format", "pcm_s16le_b64").trim()
        val format =
            when (formatRaw) {
                "", "pcm_s16le_b64" -> "pcm_s16le_b64"
                "f32" -> "f32"
                else -> throw SpeechRecordException(400, "未知 stream format：$formatRaw", "bad_request")
            }
        synchronized(lock) {
            val current = session
            if (current == null || (sessionId.isNotEmpty() && current.id != sessionId)) {
                throw SpeechRecordException(400, "没有进行中的录音")
            }
            if (current.streamActive) {
                throw SpeechRecordException(400, "录音流已有订阅，请先退订", "stream_busy")
            }
            current.startStream(hopMs, format, onChunk)
        }
        return JSONObject()
            .put("subscribed", true)
            .put("hopMs", hopMs)
            .put("format", format)
    }

    private fun unsubscribe(sessionId: String): JSONObject {
        synchronized(lock) {
            val current = session ?: return JSONObject().put("unsubscribed", false)
            if (sessionId.isNotEmpty() && current.id != sessionId) {
                return JSONObject().put("unsubscribed", false)
            }
            val had = current.streamActive
            current.stopStream()
            return JSONObject().put("unsubscribed", had)
        }
    }

    private fun cancel(sessionId: String): JSONObject {
        synchronized(lock) {
            val current = session ?: return JSONObject().put("cancelled", true)
            if (sessionId.isNotEmpty() && current.id != sessionId) {
                return JSONObject().put("cancelled", false)
            }
            session = null
            current.release()
        }
        return JSONObject().put("cancelled", true)
    }

    @SuppressLint("MissingPermission")
    private fun openRecorder(): OpenedRecorder? {
        val sources =
            intArrayOf(
                MediaRecorder.AudioSource.VOICE_RECOGNITION,
                MediaRecorder.AudioSource.MIC,
                MediaRecorder.AudioSource.VOICE_COMMUNICATION,
                MediaRecorder.AudioSource.CAMCORDER,
            )
        val rates = intArrayOf(TARGET_RATE, 44_100, 48_000, 8_000)
        for (source in sources) {
            for (rate in rates) {
                val minBuf = AudioRecord.getMinBufferSize(rate, CHANNEL, ENCODING)
                if (minBuf <= 0) continue
                val buf = minBuf * 2
                try {
                    val rec = AudioRecord(source, rate, CHANNEL, ENCODING, buf)
                    if (rec.state == AudioRecord.STATE_INITIALIZED) {
                        return OpenedRecorder(rec, rate, buf)
                    }
                    rec.release()
                } catch (e: Throwable) {
                    Log.w(TAG, "AudioRecord init failed source=$source rate=$rate", e)
                }
            }
        }
        return null
    }

    private fun attachCaptureEffects(sessionId: Int): CaptureEffects {
        var ns: NoiseSuppressor? = null
        var aec: AcousticEchoCanceler? = null
        try {
            if (NoiseSuppressor.isAvailable()) {
                ns = NoiseSuppressor.create(sessionId)
                ns?.enabled = true
            }
        } catch (e: Throwable) {
            SpeechAsrLog.warn("NoiseSuppressor attach failed", e)
            try {
                ns?.release()
            } catch (_: Exception) {
                /* ignore */
            }
            ns = null
        }
        try {
            if (AcousticEchoCanceler.isAvailable()) {
                aec = AcousticEchoCanceler.create(sessionId)
                aec?.enabled = true
            }
        } catch (e: Throwable) {
            SpeechAsrLog.warn("AcousticEchoCanceler attach failed", e)
            try {
                aec?.release()
            } catch (_: Exception) {
                /* ignore */
            }
            aec = null
        }
        SpeechAsrLog.step(
            "mic effects session=$sessionId ns=${ns?.enabled == true} " +
                "aec=${aec?.enabled == true}",
        )
        return CaptureEffects(ns, aec)
    }

    private fun finishCaptureWav(pcm: ByteArray, fromRate: Int): FinishedWav {
        val down = SpeechPcm.downsampleS16le(pcm, fromRate, TARGET_RATE)
        val clean = SpeechPcm.denoiseS16le(down, TARGET_RATE)
        return FinishedWav(SpeechPcm.encodeWavPcmS16le(clean, TARGET_RATE), clean.size)
    }

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(status: Int, message: String, code: String? = null): String {
        val body = JSONObject().put("error", message)
        if (!code.isNullOrBlank()) body.put("code", code)
        return JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", body)
            .toString()
    }

    private class SpeechRecordException(
        val status: Int,
        message: String,
        val code: String? = null,
        cause: Throwable? = null,
    ) : Exception(message, cause)

    private class OpenedRecorder(
        val recorder: AudioRecord,
        val sampleRate: Int,
        val readBuf: Int,
    )

    private class CaptureEffects(
        val ns: NoiseSuppressor?,
        val aec: AcousticEchoCanceler?,
    ) {
        fun release() {
            try {
                ns?.enabled = false
                ns?.release()
            } catch (_: Exception) {
                /* ignore */
            }
            try {
                aec?.enabled = false
                aec?.release()
            } catch (_: Exception) {
                /* ignore */
            }
        }
    }

    private class FinishedWav(
        val bytes: ByteArray,
        val pcmBytes: Int,
    )

    private class MicSession(
        val id: String,
        val recorder: AudioRecord,
        val sampleRate: Int,
        readBuf: Int,
    ) {
        val pcm = ByteArrayOutputStream()
        var effects: CaptureEffects? = null
        @Volatile var running = true
        @Volatile var streamActive = false
        private var streamHopMs = SpeechRecordProbe.DEFAULT_HOP_MS
        private var streamFormat = "pcm_s16le_b64"
        private var streamSink: ((JSONObject) -> Unit)? = null
        private var streamSeq = 0
        private var streamDropped = 0
        private var streamPending = ByteArrayOutputStream()
        val thread =
            Thread(
                {
                    try {
                        val buf = ByteArray(readBuf.coerceAtLeast(2_048))
                        val maxBytes = MAX_SECONDS * sampleRate * 2
                        while (running) {
                            val n = recorder.read(buf, 0, buf.size)
                            if (n > 0) {
                                synchronized(pcm) {
                                    if (pcm.size() + n > maxBytes) {
                                        val room = maxBytes - pcm.size()
                                        if (room > 0) pcm.write(buf, 0, room)
                                        running = false
                                        return@Thread
                                    }
                                    pcm.write(buf, 0, n)
                                }
                                maybeEmitStream(buf, n)
                            } else if (
                                n == AudioRecord.ERROR_DEAD_OBJECT ||
                                    n == AudioRecord.ERROR_INVALID_OPERATION
                            ) {
                                break
                            }
                        }
                    } catch (e: Throwable) {
                        SpeechAsrLog.error("mic capture thread failed", e)
                        running = false
                    }
                },
                "pocket-mic",
            )

        fun startStream(hopMs: Int, format: String, sink: ((JSONObject) -> Unit)?) {
            streamHopMs = hopMs
            streamFormat = format
            streamSink = sink
            streamSeq = 0
            streamDropped = 0
            streamPending.reset()
            streamActive = true
        }

        fun stopStream() {
            streamActive = false
            streamSink = null
            streamPending.reset()
        }

        private fun maybeEmitStream(buf: ByteArray, n: Int) {
            if (!streamActive) return
            val sink = streamSink ?: return
            val need = SpeechRecordProbe.samplesPerHop(sampleRate, streamHopMs) * 2
            synchronized(streamPending) {
                streamPending.write(buf, 0, n)
                while (streamPending.size() >= need) {
                    val all = streamPending.toByteArray()
                    val chunk = all.copyOfRange(0, need)
                    streamPending.reset()
                    if (all.size > need) {
                        streamPending.write(all, need, all.size - need)
                    }
                    streamSeq += 1
                    // Backpressure: more hops already buffered → drop this one, keep latest.
                    if (streamPending.size() >= need) {
                        streamDropped += 1
                        continue
                    }
                    val event =
                        JSONObject()
                            .put("sessionId", id)
                            .put("sampleRate", sampleRate)
                            .put("hopMs", streamHopMs)
                            .put("format", streamFormat)
                            .put("seq", streamSeq)
                            .put("dropped", streamDropped)
                    if (streamFormat == "f32") {
                        val floats = SpeechRecordProbe.floatWindow(chunk, chunk.size / 2)
                        val arr = org.json.JSONArray()
                        for (v in floats) arr.put(v)
                        event.put("samples", arr)
                    } else {
                        event.put(
                            "pcmBase64",
                            Base64.encodeToString(chunk, Base64.NO_WRAP),
                        )
                    }
                    try {
                        sink(event)
                    } catch (e: Throwable) {
                        SpeechAsrLog.warn("mic stream chunk emit failed", e)
                    }
                }
            }
        }

        fun stopCapture() {
            running = false
            stopStream()
            try {
                recorder.stop()
            } catch (_: Exception) {
                /* already stopped */
            }
            try {
                thread.join(2_000)
            } catch (_: Exception) {
                /* ignore */
            }
        }

        fun release() {
            stopCapture()
            try {
                effects?.release()
            } catch (_: Exception) {
                /* ignore */
            }
            effects = null
            try {
                recorder.release()
            } catch (_: Exception) {
                /* ignore */
            }
        }
    }

    companion object {
        private const val TAG = "SpeechRecord"
        const val TARGET_RATE = SpeechPcm.TARGET_RATE
        const val MAX_SECONDS = 30
        const val CODE_MIC_PERMISSION = "mic_permission"
        const val CODE_MIC_BUSY = "mic_busy"
        const val CODE_UNKNOWN_METHOD = "unknown_method"
        private const val CHANNEL = AudioFormat.CHANNEL_IN_MONO
        private const val ENCODING = AudioFormat.ENCODING_PCM_16BIT

        internal fun downsampleS16le(pcm: ByteArray, fromRate: Int, toRate: Int): ByteArray =
            SpeechPcm.downsampleS16le(pcm, fromRate, toRate)

        internal fun encodeWavPcmS16le(pcm: ByteArray, sampleRate: Int): ByteArray =
            SpeechPcm.encodeWavPcmS16le(pcm, sampleRate)
    }
}
