package app.sepzok.runtime.speech

import com.k2fsa.sherpa.onnx.FeatureConfig
import com.k2fsa.sherpa.onnx.OfflineModelConfig
import com.k2fsa.sherpa.onnx.OfflineParaformerModelConfig
import com.k2fsa.sherpa.onnx.OfflineRecognizer
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig
import com.k2fsa.sherpa.onnx.OfflineSenseVoiceModelConfig
import com.k2fsa.sherpa.onnx.GenerationConfig
import com.k2fsa.sherpa.onnx.OfflineTts
import com.k2fsa.sherpa.onnx.OfflineTtsConfig
import com.k2fsa.sherpa.onnx.OfflineTtsKokoroModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsVitsModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsZipVoiceModelConfig
import com.k2fsa.sherpa.onnx.OfflineWhisperModelConfig
import com.k2fsa.sherpa.onnx.WaveReader
import app.sepzok.runtime.ondevice.OnDeviceRuntimeLog
import java.io.File

class SherpaOnnxBackend : SpeechBackend {
    override fun isNative(): Boolean = true

    private val stateLock = Any()
    private var recognizer: OfflineRecognizer? = null
    private var tts: OfflineTts? = null
    private var asrPackId: String? = null
    private var ttsPackId: String? = null
    private var ttsKind: SherpaPackPaths.TtsKind? = null
    private var zipvoiceRefs: List<SherpaPackPaths.ZipVoiceRef> = emptyList()

    override fun loadPack(packId: String, dir: File) {
        synchronized(stateLock) {
            when {
                packId.startsWith("speech-asr-") -> loadAsrLocked(packId, dir)
                packId.startsWith("speech-tts-") -> loadTtsLocked(packId, dir)
            }
        }
    }

    override fun unloadPack(packId: String) {
        synchronized(stateLock) {
            if (asrPackId == packId) unloadAsrLocked()
            if (ttsPackId == packId) unloadTtsLocked()
        }
    }

    override fun unload() {
        synchronized(stateLock) {
            unloadAsrLocked()
            unloadTtsLocked()
        }
    }

    override fun loadedAsrPackId(): String? =
        synchronized(stateLock) {
            if (recognizer == null) null else asrPackId
        }

    override fun loadedTtsPackId(): String? =
        synchronized(stateLock) {
            if (tts == null) null else ttsPackId
        }

    override fun recognize(
        wav: ByteArray,
        format: String,
        sampleRate: Int,
        presenceLevel: Int,
        presenceCeil: Int,
    ): String {
        val rec =
            synchronized(stateLock) {
                if (asrPackId == null) throw IllegalStateException("尚未加载语音识别模型")
                recognizer
                    ?: throw IllegalStateException("本机语音引擎尚未就绪，请先下载语音引擎")
            }
        if (format != "wav" && format.isNotBlank()) {
            throw IllegalStateException("仅支持 WAV 音频")
        }
        if (wav.size < 48) {
            throw IllegalStateException("音频太短，请再录一段")
        }
        SpeechAsrLog.step(
            "recognize start pack=$asrPackId wavBytes=${wav.size} hintRate=$sampleRate " +
                "thread=${Thread.currentThread().name}",
        )
        val tmp = File.createTempFile("pocket-asr-", ".wav")
        try {
            tmp.writeBytes(wav)
            SpeechAsrLog.step("recognize tempWav=${tmp.absolutePath} size=${tmp.length()}")
            val wave =
                try {
                    WaveReader.readWave(tmp.absolutePath)
                } catch (e: Throwable) {
                    SpeechAsrLog.error("recognize readWave failed path=${tmp.absolutePath}", e)
                    throw IllegalStateException("无法读取录音文件")
                }
            SpeechAsrLog.step(
                "recognize wave samples=${wave.samples.size} rate=${wave.sampleRate}",
            )
            if (wave.samples.isEmpty()) {
                throw IllegalStateException("没有听到有效声音")
            }
            val band = SpeechPcm.clampPresenceBand(presenceLevel, presenceCeil)
            SpeechPcm.gatePeaksInPlace(
                wave.samples,
                wave.sampleRate,
                SpeechPcm.speechRmsForCeilingLevel(band.second),
            )
            val presence =
                SpeechPcm.measureSpeechPresence(wave.samples, wave.sampleRate, band.first)
            if (!presence.accepted) {
                val skip = "${presence.skipMessage()} wavBytes=${wav.size}"
                SpeechAsrLog.step("recognize $skip")
                OnDeviceRuntimeLog.info("asr", "recognize $skip")
                return ""
            }
            var transcript = ""
            val stream =
                try {
                    rec.createStream()
                } catch (e: Throwable) {
                    SpeechAsrLog.error("recognize createStream failed", e)
                    throw IllegalStateException("语音识别引擎异常")
                }
            try {
                SpeechAsrLog.step("recognize acceptWaveform")
                stream.acceptWaveform(wave.samples, wave.sampleRate)
                SpeechAsrLog.step("recognize decode")
                rec.decode(stream)
                SpeechAsrLog.step("recognize getResult")
                transcript = SpeechAsrText.sanitize(rec.getResult(stream).text.trim())
            } catch (e: Throwable) {
                SpeechAsrLog.error("recognize decode pipeline failed", e)
                throw IllegalStateException("语音识别失败，请再试", e)
            } finally {
                try {
                    stream.release()
                } catch (e: Throwable) {
                    SpeechAsrLog.warn("recognize stream.release failed", e)
                }
            }
            SpeechAsrLog.step("recognize done chars=${transcript.length}")
            OnDeviceRuntimeLog.info("asr", "recognize done chars=${transcript.length}")
            return transcript
        } catch (e: IllegalStateException) {
            throw e
        } catch (e: Throwable) {
            SpeechAsrLog.error("recognize failed", e)
            throw IllegalStateException("语音识别失败，请再试", e)
        } finally {
            tmp.delete()
        }
    }

    override fun speak(text: String, speaker: String?, emotion: String?, speed: Float): ByteArray {
        val engine =
            synchronized(stateLock) {
                if (ttsPackId == null) throw IllegalStateException("尚未加载语音合成模型")
                tts ?: throw IllegalStateException("本机语音引擎尚未就绪，请先下载语音引擎")
            }
        if (!emotion?.trim().isNullOrEmpty()) {
            throw IllegalStateException("当前朗读方式不支持情感")
        }
        val clampedSpeed = speed.coerceIn(0.5f, 2f)
        try {
            val audio =
                if (ttsKind == SherpaPackPaths.TtsKind.ZIPVOICE) {
                    val ref = pickZipVoiceRef(speaker)
                    val wave = WaveReader.readWave(ref.wav.absolutePath)
                    engine.generateWithConfig(
                        text = text,
                        config =
                            GenerationConfig(
                                speed = clampedSpeed,
                                referenceAudio = wave.samples,
                                referenceSampleRate = wave.sampleRate,
                                referenceText = ref.transcript,
                            ),
                    )
                } else {
                    engine.generate(text = text, sid = parseSpeakerSid(speaker), speed = clampedSpeed)
                }
            if (audio.samples.isEmpty()) {
                throw IllegalStateException("语音合成失败，请再试")
            }
            val pcm = floatSamplesToPcmS16le(audio.samples)
            return SpeechPcm.encodeWavPcmS16le(pcm, audio.sampleRate)
        } catch (e: IllegalStateException) {
            throw e
        } catch (e: Throwable) {
            SpeechAsrLog.error("speak failed", e)
            throw IllegalStateException("语音合成失败，请再试", e)
        }
    }

    private fun pickZipVoiceRef(speaker: String?): SherpaPackPaths.ZipVoiceRef {
        val id = speaker?.trim().orEmpty()
        if (id.isEmpty()) {
            return zipvoiceRefs.firstOrNull()
                ?: throw IllegalStateException("缺少参考音频，请重新下载")
        }
        return zipvoiceRefs.find { it.id == id }
            ?: throw IllegalStateException("没有这个音色")
    }

    private fun loadAsrLocked(packId: String, dir: File) {
        unloadAsrLocked()
        SpeechAsrLog.packDir("loadAsr", dir)
        val paths = SherpaPackPaths.resolveAsr(packId, dir)
        val modelConfig =
            when (paths.kind) {
                SherpaPackPaths.AsrKind.PARAFORMER -> {
                    SpeechAsrLog.step(
                        "loadAsr paraformer pack=$packId model=${paths.modelOnnx?.absolutePath} " +
                            "tokens=${paths.tokens.absolutePath}",
                    )
                    OfflineModelConfig(
                        paraformer =
                            OfflineParaformerModelConfig(
                                model = paths.modelOnnx!!.absolutePath,
                            ),
                        tokens = paths.tokens.absolutePath,
                        modelType = "paraformer",
                        numThreads = 2,
                        debug = true,
                        provider = "cpu",
                    )
                }
                SherpaPackPaths.AsrKind.WHISPER -> {
                    SpeechAsrLog.step(
                        "loadAsr whisper pack=$packId encoder=${paths.encoderOnnx?.absolutePath} " +
                            "decoder=${paths.decoderOnnx?.absolutePath}",
                    )
                    OfflineModelConfig(
                        whisper =
                            OfflineWhisperModelConfig(
                                encoder = paths.encoderOnnx!!.absolutePath,
                                decoder = paths.decoderOnnx!!.absolutePath,
                                language = "",
                                task = "transcribe",
                            ),
                        tokens = paths.tokens.absolutePath,
                        modelType = "whisper",
                        numThreads = 2,
                        debug = true,
                        provider = "cpu",
                    )
                }
                SherpaPackPaths.AsrKind.SENSE_VOICE -> {
                    SpeechAsrLog.step(
                        "loadAsr senseVoice pack=$packId model=${paths.modelOnnx?.absolutePath}",
                    )
                    OfflineModelConfig(
                        senseVoice =
                            OfflineSenseVoiceModelConfig(
                                model = paths.modelOnnx!!.absolutePath,
                                language = "auto",
                                useInverseTextNormalization = true,
                            ),
                        tokens = paths.tokens.absolutePath,
                        numThreads = 2,
                        debug = true,
                        provider = "cpu",
                    )
                }
            }
        val config =
            OfflineRecognizerConfig(
                featConfig = FeatureConfig(sampleRate = SpeechPcm.TARGET_RATE),
                modelConfig = modelConfig,
            )
        try {
            SpeechAsrLog.step(
                "loadAsr creating OfflineRecognizer kind=${paths.kind} " +
                    "thread=${Thread.currentThread().name}",
            )
            recognizer = OfflineRecognizer(config = config)
            asrPackId = packId
            SpeechAsrLog.step("loadAsr ready pack=$packId")
        } catch (e: Throwable) {
            SpeechAsrLog.error("loadAsr failed packId=$packId", e)
            unloadAsrLocked()
            throw IllegalStateException("语音识别模型加载失败，请重新下载", e)
        }
    }

    private fun loadTtsLocked(packId: String, dir: File) {
        unloadTtsLocked()
        val paths = SherpaPackPaths.resolveTts(packId, dir)
        val modelConfig =
            when (paths.kind) {
                SherpaPackPaths.TtsKind.VITS_PIPER ->
                    OfflineTtsModelConfig(
                        vits =
                            OfflineTtsVitsModelConfig(
                                model = paths.modelOnnx.absolutePath,
                                tokens = paths.tokens.absolutePath,
                                lexicon = paths.lexicon.orEmpty(),
                                dataDir = paths.espeakDataDir?.absolutePath.orEmpty(),
                            ),
                        numThreads = 2,
                        debug = false,
                        provider = "cpu",
                    )
                SherpaPackPaths.TtsKind.KOKORO ->
                    OfflineTtsModelConfig(
                        kokoro =
                            OfflineTtsKokoroModelConfig(
                                model = paths.modelOnnx.absolutePath,
                                voices = paths.voicesBin!!.absolutePath,
                                tokens = paths.tokens.absolutePath,
                                dataDir = paths.espeakDataDir?.absolutePath.orEmpty(),
                                lexicon = paths.lexicon.orEmpty(),
                            ),
                        numThreads = 4,
                        debug = false,
                        provider = "cpu",
                    )
                SherpaPackPaths.TtsKind.ZIPVOICE ->
                    OfflineTtsModelConfig(
                        zipvoice =
                            OfflineTtsZipVoiceModelConfig(
                                tokens = paths.tokens.absolutePath,
                                encoder = paths.encoderOnnx!!.absolutePath,
                                decoder = paths.decoderOnnx!!.absolutePath,
                                vocoder = paths.vocoderOnnx!!.absolutePath,
                                dataDir = paths.espeakDataDir?.absolutePath.orEmpty(),
                                lexicon = paths.lexicon.orEmpty(),
                            ),
                        numThreads = 2,
                        debug = false,
                        provider = "cpu",
                    )
            }
        val config = OfflineTtsConfig(
            model = modelConfig,
            ruleFsts = paths.ruleFsts.orEmpty(),
        )
        try {
            SpeechAsrLog.step("loadTts creating OfflineTts kind=${paths.kind} model=${paths.modelOnnx.absolutePath}")
            tts = OfflineTts(config = config)
            ttsPackId = packId
            ttsKind = paths.kind
            zipvoiceRefs = paths.zipvoiceRefs
            SpeechAsrLog.step("loadTts ready pack=$packId")
        } catch (e: Throwable) {
            SpeechAsrLog.error("loadTts failed packId=$packId", e)
            unloadTtsLocked()
            throw IllegalStateException("语音合成模型加载失败，请重新下载", e)
        }
    }

    private fun parseSpeakerSid(speaker: String?): Int {
        val raw = speaker?.trim().orEmpty()
        if (raw.isEmpty()) return 0
        raw.toIntOrNull()?.let { return it.coerceAtLeast(0) }
        return 0
    }

    private fun unloadAsrLocked() {
        try {
            recognizer?.release()
        } catch (e: Throwable) {
            SpeechAsrLog.warn("unloadAsr release failed", e)
        }
        recognizer = null
        asrPackId = null
    }

    private fun unloadTtsLocked() {
        try {
            tts?.release()
        } catch (e: Throwable) {
            SpeechAsrLog.warn("unloadTts release failed", e)
        }
        tts = null
        ttsPackId = null
        ttsKind = null
        zipvoiceRefs = emptyList()
    }

    private fun floatSamplesToPcmS16le(samples: FloatArray): ByteArray {
        val pcm = ByteArray(samples.size * 2)
        for (i in samples.indices) {
            val clamped = (samples[i] * 32767f).toInt().coerceIn(-32768, 32767)
            pcm[i * 2] = (clamped and 0xff).toByte()
            pcm[i * 2 + 1] = ((clamped shr 8) and 0xff).toByte()
        }
        return pcm
    }

    companion object {
        private const val TAG = "SherpaOnnxBackend"
    }
}
