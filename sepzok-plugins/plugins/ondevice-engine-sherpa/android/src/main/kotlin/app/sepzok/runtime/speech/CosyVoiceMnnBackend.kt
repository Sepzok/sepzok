package app.sepzok.runtime.speech

import io.legado.app.cosy.CosyVoiceFlowNative
import io.legado.app.cosy.CosyVoiceHiFTNative
import io.legado.app.cosy.CosyVoiceLlmNative
import org.json.JSONObject
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** CosyVoice3-MNN Instruct. Enrollment add-on is out of this slice. */
class CosyVoiceMnnBackend : SpeechBackend {
    private var ttsPackId: String? = null
    private var modelDir: File? = null
    private var libDir: File? = null

    override fun loadPack(packId: String, dir: File) {
        val entry = SpeechPackManifest.find(packId)
        if (entry?.nativeLayout != "cosyvoice") {
            throw IllegalStateException("不支持的语音合成包：$packId")
        }
        val resolved = CosyVoicePaths.resolve(dir, entry.nativeDirs)
        val libs = CosyVoicePaths.resolveLib(dir, entry.nativeDirs)
        CosyVoiceMnnNative.ensureLoaded(resolved, libs)
        modelDir = resolved
        libDir = libs
        ttsPackId = packId
    }

    override fun unloadPack(packId: String) {
        if (ttsPackId == packId) unload()
    }

    override fun unload() {
        CosyVoiceMnnNative.release()
        ttsPackId = null
        modelDir = null
        libDir = null
    }

    override fun loadedAsrPackId(): String? = null

    override fun loadedTtsPackId(): String? = ttsPackId

    override fun recognize(
        wav: ByteArray,
        format: String,
        sampleRate: Int,
        presenceLevel: Int,
        presenceCeil: Int,
    ): String {
        throw IllegalStateException("情感朗读不支持识别")
    }

    override fun speak(text: String, speaker: String?, emotion: String?, speed: Float): ByteArray {
        val model = modelDir ?: throw IllegalStateException("尚未加载语音合成模型")
        val lib = libDir ?: throw IllegalStateException("尚未加载语音合成模型")
        if (ttsPackId == null) throw IllegalStateException("尚未加载语音合成模型")
        val instruct = CosyVoiceInstruct.forEmotion(emotion)
        val clamped = speed.coerceIn(0.5f, 2f)
        return CosyVoiceMnnNative.synthesize(
            modelDir = model,
            libDir = lib,
            text = text,
            instruct = instruct,
            speed = clamped,
        )
    }
}

object CosyVoicePaths {
    internal fun names(role: String): List<String> {
        val id = SpeechPackManifest.uniqueLayoutId("cosyvoice")
        val entry = SpeechPackManifest.find(id) ?: throw IllegalStateException("不支持的语音合成包：$id")
        return entry.nativeFiles.firstOrNull { it.role == role }?.names
            ?: throw IllegalStateException("不支持的语音合成包：$id")
    }

    internal fun file(role: String): String {
        val found = names(role)
        if (found.size != 1) throw IllegalStateException("不支持的语音合成包")
        return found[0]
    }

    fun resolve(dir: File, relativeDirs: List<String>): File {
        val required = names("model")
        val candidates = listOf(dir) + relativeDirs.map { File(dir, it) }
        return candidates.firstOrNull { candidate ->
            candidate.isDirectory && required.all { File(candidate, it).isFile }
        } ?: throw IllegalStateException("模型文件不完整，请重新下载")
    }

    private fun libraryDirectory(dir: File, model: File, spec: String): File {
        return when {
            spec.startsWith("model:") -> File(model, spec.removePrefix("model:"))
            spec.startsWith("parent:") -> File(dir.parentFile, spec.removePrefix("parent:"))
            else -> File(dir, spec)
        }
    }

    fun resolveLib(dir: File, relativeDirs: List<String>): File {
        val model = resolve(dir, relativeDirs)
        val candidates = names("libDirs").map { spec -> libraryDirectory(dir, model, spec) }
        val requiredLibs = names("libs")
        val found =
            candidates.firstOrNull { candidate ->
                candidate.isDirectory && requiredLibs.all { File(candidate, it).isFile }
            }
        if (found != null) return found
        val missing =
            candidates
                .filter { it.isDirectory }
                .joinToString("; ") { candidate ->
                    val absent = requiredLibs.filterNot { File(candidate, it).isFile }
                    "${candidate.absolutePath} missing=${absent.joinToString(",")}"
                }
                .ifBlank { "no lib directory under ${dir.absolutePath}" }
        SpeechAsrLog.warn("cosy resolveLib failed $missing")
        throw IllegalStateException("情感朗读引擎尚未就绪，请重新下载")
    }
}

object CosyVoiceInstruct {
    fun forEmotion(emotion: String?): String {
        return when (emotion?.trim().orEmpty()) {
            "", "neutral" -> ""
            "happy" -> "用高兴的语气说"
            "sad" -> "用难过的语气说"
            "angry" -> "用生气的语气说"
            "surprised" -> "用惊讶的语气说"
            "fearful" -> "用害怕的语气说"
            "disgusted" -> "用厌恶的语气说"
            "excited" -> "用兴奋的语气说"
            "coldness" -> "用冷淡的语气说"
            else -> throw IllegalStateException("没有这个情感")
        }
    }
}

/**
 * Loads pack-local CosyVoice3-MNN libs and runs LLM → Conditioner → Flow → HiFT.
 */
object CosyVoiceMnnNative {
    private const val DEFAULT_PROMPT_PREFIX = "You are a helpful assistant.<|endofprompt|>希望你以后能够做的比我还好呀。"
    private const val DEFAULT_PROMPT_TOKENS = 87
    private const val DEFAULT_PROMPT_FRAMES = 174
    private const val CPU_THREADS = 6
    private const val LLM_MAX_TOKENS = 500

    @Volatile private var loaded = false
    @Volatile private var loadedLibDir: File? = null

    fun ensureLoaded(modelDir: File, libDir: File) {
        if (!File(modelDir, CosyVoicePaths.file("llmWeight")).isFile) {
            throw IllegalStateException("模型文件不完整，请重新下载")
        }
        if (loaded && loadedLibDir == libDir) return
        val optional = CosyVoicePaths.names("loadOptional").toSet()
        for (name in CosyVoicePaths.names("load")) {
            val file = File(libDir, name)
            if (!file.isFile) {
                if (name in optional) continue
                SpeechAsrLog.warn("cosy lib missing ${file.absolutePath}")
                throw IllegalStateException("情感朗读引擎尚未就绪，请重新下载")
            }
            try {
                System.load(file.absolutePath)
            } catch (e: UnsatisfiedLinkError) {
                val msg = e.message.orEmpty()
                if (!msg.contains("already loaded", ignoreCase = true) &&
                    !msg.contains("already opened", ignoreCase = true)
                ) {
                    SpeechAsrLog.error("cosy System.load failed ${file.name}", e)
                    throw IllegalStateException("情感朗读引擎尚未就绪，请重新下载")
                }
            }
        }
        loaded = true
        loadedLibDir = libDir
    }

    fun release() {
        try {
            CosyVoiceLlmNative.reset()
            CosyVoiceFlowNative.reset()
            CosyVoiceHiFTNative.reset()
        } catch (_: Throwable) {
        }
        loaded = false
        loadedLibDir = null
    }

    fun synthesize(
        modelDir: File,
        libDir: File,
        text: String,
        instruct: String,
        speed: Float,
    ): ByteArray {
        if (!loaded) throw IllegalStateException("情感朗读引擎尚未就绪，请重新下载")
        val clean = text.replace(Regex("[\\r\\n]+"), " ").trim()
        if (clean.isEmpty()) throw IllegalStateException("需要合成文本")
        val runDir = File(modelDir, "run-${System.currentTimeMillis()}")
        try {
            val llmOutput = File(runDir, "llm-output").apply { mkdirs() }
            val flowInput = File(runDir, "flow-input").apply { mkdirs() }
            val flowOutput = File(runDir, "flow-output").apply { mkdirs() }
            val hiftInput = File(runDir, "hift-input").apply { mkdirs() }
            val hiftOutput = File(runDir, "hift-output").apply { mkdirs() }
            val instruct2 = instruct.isNotBlank()
            val prompts =
                File(runDir, "prompts.txt").apply {
                    val prefix =
                        if (instruct2) {
                            val cleanInstruct = instruct.replace("<|endofprompt|>", "").replace(Regex("[\\r\\n]+"), " ").trim()
                            "You are a helpful assistant. $cleanInstruct<|endofprompt|>"
                        } else {
                            DEFAULT_PROMPT_PREFIX
                        }
                    writeText(prefix + clean, Charsets.UTF_8)
                }
            val tokensPath = File(modelDir, CosyVoicePaths.file("promptTokens")).absolutePath
            val llmCode =
                CosyVoiceLlmNative.run(
                    configPath = llmRuntimeConfig(modelDir).absolutePath,
                    promptsPath = prompts.absolutePath,
                    maxTokens = LLM_MAX_TOKENS,
                    promptSpeechTokensPath = tokensPath,
                    outputDirectory = llmOutput.absolutePath,
                    appendPromptSpeechTokens = !instruct2,
                )
            if (llmCode != 0) throw IllegalStateException("语音合成失败，请再试", RuntimeException("llmCode=$llmCode"))
            val tokenFile = File(llmOutput, "speech-tokens-0.csv")
            val targetTokens = tokenFile.readText().split(',').count { it.trim().isNotEmpty() }
            if (targetTokens <= 0) throw IllegalStateException("语音合成失败，请再试", RuntimeException("targetTokens=0"))
            val sequenceLength = 2 * (DEFAULT_PROMPT_TOKENS + targetTokens)
            val targetFrames = 2 * targetTokens
            val flowBucket =
                listOf(512, 768, 1024, 1280, 1536, 2048).firstOrNull { sequenceLength <= it }
                    ?: throw IllegalStateException("这段文字太长，请缩短后再朗读。")

            runConditioner(libDir, modelDir, tokenFile, flowInput, runDir)

            val flowManifest =
                File(runDir, "flow-manifest.txt").apply {
                    writeText(
                        "${flowInput.absolutePath} ${flowOutput.absolutePath} $sequenceLength $DEFAULT_PROMPT_FRAMES $flowBucket\n",
                        Charsets.US_ASCII,
                    )
                }
            val flowCode =
                CosyVoiceFlowNative.run(
                    modelPath = File(modelDir, CosyVoicePaths.file("flow")).absolutePath,
                    manifestPath = flowManifest.absolutePath,
                    backend = "cpu",
                    precision = "normal",
                    threads = CPU_THREADS,
                    reportPath = File(runDir, "flow-report.jsonl").absolutePath,
                    cachePath = File(runDir, "flow.cache").absolutePath,
                )
            if (flowCode != 0) throw IllegalStateException("语音合成失败，请再试", RuntimeException("flowCode=$flowCode"))

            val mel = File(flowOutput, "student_target_mel_android.bin")
            if (!mel.isFile) throw IllegalStateException("语音合成失败，请再试", RuntimeException("missing_mel"))
            mel.copyTo(File(hiftInput, "mel.bin"), overwrite = true)
            listOf(CosyVoicePaths.file("sourceWeight"), CosyVoicePaths.file("sourceBias")).forEach { name ->
                File(modelDir, name).copyTo(File(hiftInput, name), overwrite = true)
            }
            val hiftManifest =
                File(runDir, "hift-manifest.txt").apply {
                    writeText("${hiftInput.absolutePath} ${hiftOutput.absolutePath} $targetFrames\n", Charsets.US_ASCII)
                }
            val hiftCode =
                CosyVoiceHiFTNative.run(
                    f0ModelPath = File(modelDir, CosyVoicePaths.file("hiftF0")).absolutePath,
                    coreModelPath = File(modelDir, CosyVoicePaths.file("hiftCore")).absolutePath,
                    manifestPath = hiftManifest.absolutePath,
                    threads = CPU_THREADS,
                    reportPath = File(runDir, "hift-report.jsonl").absolutePath,
                    coreBackend = "cpu",
                    corePrecision = "high",
                    coreCachePath = File(runDir, "hift.cache").absolutePath,
                    coreGpuMode = CPU_THREADS,
                )
            if (hiftCode != 0) throw IllegalStateException("语音合成失败，请再试", RuntimeException("hiftCode=$hiftCode"))
            val wav = File(hiftOutput, "hift-android.wav")
            if (wav.length() <= 44L) throw IllegalStateException("语音合成失败，请再试", RuntimeException("wavBytes=${wav.length()}"))
            return applySpeed(wav.readBytes(), speed)
        } finally {
            runDir.deleteRecursively()
        }
    }

    private fun llmRuntimeConfig(modelDir: File): File {
        val source = File(modelDir, CosyVoicePaths.file("llmConfig"))
        if (!source.isFile) throw IllegalStateException("模型文件不完整，请重新下载")
        val target = File(modelDir, source.nameWithoutExtension + "-runtime.json")
        val content =
            JSONObject(source.readText(Charsets.UTF_8))
                .put("backend_type", "cpu")
                .put("thread_num", 4)
                .put("power", "high")
                .toString(2)
        if (!target.isFile || target.readText(Charsets.UTF_8) != content) {
            target.writeText(content, Charsets.UTF_8)
        }
        return target
    }

    private fun runConditioner(
        libDir: File,
        modelDir: File,
        tokenFile: File,
        flowInput: File,
        runDir: File,
    ) {
        val exec = File(libDir, CosyVoicePaths.file("conditionerLib"))
        if (!exec.isFile) throw IllegalStateException("情感朗读引擎尚未就绪，请重新下载")
        exec.setExecutable(true, true)
        val command =
            listOf(
                exec.absolutePath,
                File(modelDir, CosyVoicePaths.file("conditioner")).absolutePath,
                modelDir.absolutePath,
                tokenFile.absolutePath,
                flowInput.absolutePath,
                DEFAULT_PROMPT_TOKENS.toString(),
                DEFAULT_PROMPT_FRAMES.toString(),
            )
        val process =
            ProcessBuilder(command)
                .directory(runDir)
                .redirectErrorStream(true)
                .also { builder ->
                    builder.environment()["LD_LIBRARY_PATH"] = libDir.absolutePath
                }
                .start()
        val console = process.inputStream.bufferedReader().use { it.readText() }
        val code = process.waitFor()
        if (code != 0) {
            SpeechAsrLog.warn("cosy conditioner failed exit=$code ${console.takeLast(400)}")
            throw IllegalStateException("语音合成失败，请再试", RuntimeException("conditioner exit=$code"))
        }
    }

    private fun applySpeed(wav: ByteArray, speed: Float): ByteArray {
        if (wav.size < 28 || speed == 1f) return wav
        if (!wav.copyOfRange(0, 4).contentEquals("RIFF".toByteArray()) ||
            !wav.copyOfRange(8, 12).contentEquals("WAVE".toByteArray())
        ) {
            return wav
        }
        val rate = ByteBuffer.wrap(wav, 24, 4).order(ByteOrder.LITTLE_ENDIAN).int
        if (rate <= 0) return wav
        val next = (rate * speed).toInt().coerceIn(8_000, 48_000)
        if (next == rate) return wav
        val out = wav.copyOf()
        ByteBuffer.wrap(out, 24, 4).order(ByteOrder.LITTLE_ENDIAN).putInt(next)
        val byteRate = ByteBuffer.wrap(out, 28, 4).order(ByteOrder.LITTLE_ENDIAN).int
        if (byteRate > 0) {
            val scaled = (byteRate * speed).toInt().coerceAtLeast(1)
            ByteBuffer.wrap(out, 28, 4).order(ByteOrder.LITTLE_ENDIAN).putInt(scaled)
        }
        return out
    }
}
