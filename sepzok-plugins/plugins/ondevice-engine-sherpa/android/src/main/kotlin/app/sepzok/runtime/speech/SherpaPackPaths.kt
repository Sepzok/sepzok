package app.sepzok.runtime.speech

import android.util.Log
import java.io.File

/** Deterministic model file layout for on-device speech packs. */
object SherpaPackPaths {
    private const val TAG = "SherpaPackPaths"

    enum class AsrKind {
        PARAFORMER,
        WHISPER,
        SENSE_VOICE,
    }

    enum class TtsKind {
        VITS_PIPER,
        KOKORO,
        ZIPVOICE,
    }

    data class ZipVoiceRef(
        val id: String,
        val wav: File,
        val transcript: String,
    )

    data class AsrPaths(
        val kind: AsrKind,
        val modelOnnx: File? = null,
        val encoderOnnx: File? = null,
        val decoderOnnx: File? = null,
        val tokens: File,
        val amMvn: File? = null,
    )

    data class TtsPaths(
        val kind: TtsKind,
        val modelOnnx: File,
        val tokens: File,
        val espeakDataDir: File? = null,
        val voicesBin: File? = null,
        val lexicon: String? = null,
        val ruleFsts: String? = null,
        val encoderOnnx: File? = null,
        val decoderOnnx: File? = null,
        val vocoderOnnx: File? = null,
        val zipvoiceRefs: List<ZipVoiceRef> = emptyList(),
    )

    fun resolveAsr(packId: String, dir: File): AsrPaths {
        val entry =
            SpeechPackManifest.find(packId)
                ?: throw IllegalStateException("不支持的语音识别包：$packId")
        val resolved = resolveTree(packId, dir, entry)
        return when (entry.nativeLayout) {
            "paraformer" -> {
                val stats = fileFor(resolved, "am")
                if (stats == null) {
                    val name = entry.nativeFiles.firstOrNull { it.role == "am" }?.names?.firstOrNull().orEmpty()
                    if (name.isNotEmpty()) {
                        SpeechAsrLog.warn("ASR pack missing $name (may still work if stats are in ONNX)")
                    }
                }
                AsrPaths(
                    kind = AsrKind.PARAFORMER,
                    modelOnnx = requiredFile(resolved, "model"),
                    tokens = requiredFile(resolved, "tokens"),
                    amMvn = stats,
                )
            }
            "whisper" ->
                AsrPaths(
                    kind = AsrKind.WHISPER,
                    encoderOnnx = requiredFile(resolved, "encoder"),
                    decoderOnnx = requiredFile(resolved, "decoder"),
                    tokens = requiredFile(resolved, "tokens"),
                )
            "sense-voice" ->
                AsrPaths(
                    kind = AsrKind.SENSE_VOICE,
                    modelOnnx = requiredFile(resolved, "model"),
                    tokens = requiredFile(resolved, "tokens"),
                )
            else -> throw IllegalStateException("不支持的语音识别包：$packId")
        }
    }

    fun resolveTts(packId: String, dir: File): TtsPaths {
        val entry =
            SpeechPackManifest.find(packId)
                ?: throw IllegalStateException("不支持的语音合成包：$packId")
        val resolved = resolveTree(packId, dir, entry)
        return when (entry.nativeLayout) {
            "piper" ->
                TtsPaths(
                    kind = TtsKind.VITS_PIPER,
                    modelOnnx = requiredFile(resolved, "model"),
                    tokens = requiredFile(resolved, "tokens"),
                    lexicon = joined(resolved, "lexicon"),
                    ruleFsts = joined(resolved, "rules"),
                )
            "kokoro" ->
                TtsPaths(
                    kind = TtsKind.KOKORO,
                    modelOnnx = requiredFile(resolved, "model"),
                    tokens = requiredFile(resolved, "tokens"),
                    espeakDataDir = resolved["espeak"]?.dir,
                    voicesBin = fileFor(resolved, "voices"),
                    lexicon = joined(resolved, "lexicon"),
                )
            "zipvoice" -> {
                val encoder = requiredFile(resolved, "encoder")
                val refs =
                    resolveZipVoiceRefs(
                        resolved["refs"]?.dir,
                        fileFor(resolved, "prompt"),
                        entry.voiceRefs,
                    )
                if (refs.isEmpty()) fail(packId, dir, "缺少参考音频")
                TtsPaths(
                    kind = TtsKind.ZIPVOICE,
                    modelOnnx = encoder,
                    tokens = requiredFile(resolved, "tokens"),
                    espeakDataDir = resolved["espeak"]?.dir,
                    lexicon = joined(resolved, "lexicon"),
                    encoderOnnx = encoder,
                    decoderOnnx = requiredFile(resolved, "decoder"),
                    vocoderOnnx = requiredFile(resolved, "vocoder"),
                    zipvoiceRefs = refs,
                )
            }
            else -> throw IllegalStateException("不支持的语音合成包：$packId")
        }
    }

    private data class ResolvedRole(
        val files: List<File>,
        val dir: File?,
    )

    private fun resolveTree(
        packId: String,
        root: File,
        entry: SpeechPackManifest.Entry,
    ): Map<String, ResolvedRole> {
        val markers = entry.nativeFiles.filter { it.marker }
        if (markers.isEmpty()) fail(packId, root, "没有用来定位模型目录的文件")
        val base =
            findSubdir(root, entry.nativeDirs) { child ->
                child.isDirectory && markers.all { markerMatches(child, it) }
            } ?: root.takeIf { root.isDirectory && markers.all { spec -> markerMatches(root, spec) } }
                ?: fail(packId, root, "找不到模型目录")
        val pending = entry.nativeFiles.toMutableList()
        val resolved = linkedMapOf<String, ResolvedRole>()
        var guard = 0
        while (pending.isNotEmpty()) {
            guard += 1
            if (guard > entry.nativeFiles.size + 1) fail(packId, root, "模型文件目录没有对应位置")
            val next =
                pending.indexOfFirst { spec ->
                    spec.under.isEmpty() || resolved[spec.under]?.dir != null
                }
            if (next < 0) fail(packId, root, "模型文件目录没有对应位置")
            val spec = pending.removeAt(next)
            val parent = if (spec.under.isEmpty()) base else resolved.getValue(spec.under).dir!!
            resolved[spec.role] = resolveRole(packId, root, parent, spec)
        }
        return resolved
    }

    private fun markerMatches(dir: File, spec: SpeechPackManifest.NativeFile): Boolean {
        if (spec.kind == "dir") return spec.names.any { name -> File(dir, name).isDirectory }
        return when (spec.pick) {
            "all" -> spec.names.all { name -> File(dir, name).isFile }
            else -> spec.names.any { name -> File(dir, name).isFile }
        }
    }

    private fun resolveRole(
        packId: String,
        root: File,
        parent: File,
        spec: SpeechPackManifest.NativeFile,
    ): ResolvedRole {
        if (spec.kind == "dir") {
            val hit = spec.names.firstNotNullOfOrNull { name -> File(parent, name).takeIf { it.isDirectory } }
            if (hit == null && spec.required) fail(packId, root, "缺少 ${spec.names.first()}")
            return ResolvedRole(emptyList(), hit)
        }
        when (spec.pick) {
            "all" -> {
                val files = spec.names.map { name -> File(parent, name) }
                val missing = files.firstOrNull { !it.isFile }
                if (missing != null && spec.required) fail(packId, root, "缺少 ${missing.name}")
                return ResolvedRole(files.filter { it.isFile }, null)
            }
            "present" -> {
                val files = spec.names.map { name -> File(parent, name) }.filter { it.isFile }
                if (files.isEmpty() && spec.required) fail(packId, root, "缺少 ${spec.names.first()}")
                return ResolvedRole(files, null)
            }
            else -> {
                val hit = spec.names.firstNotNullOfOrNull { name -> File(parent, name).takeIf { it.isFile } }
                if (hit == null && spec.required) fail(packId, root, "缺少 ${spec.names.first()}")
                return ResolvedRole(listOfNotNull(hit), null)
            }
        }
    }

    private fun fileFor(resolved: Map<String, ResolvedRole>, role: String): File? =
        resolved[role]?.files?.firstOrNull()

    private fun requiredFile(resolved: Map<String, ResolvedRole>, role: String): File =
        fileFor(resolved, role) ?: error("missing $role")

    private fun joined(resolved: Map<String, ResolvedRole>, role: String): String? {
        val files = resolved[role]?.files.orEmpty()
        if (files.isEmpty()) return null
        return files.joinToString(",") { it.absolutePath }
    }

    private fun resolveZipVoiceRefs(
        wavDir: File?,
        promptTxt: File?,
        refs: List<SpeechPackManifest.VoiceRef>,
    ): List<ZipVoiceRef> {
        if (wavDir?.isDirectory != true || promptTxt?.isFile != true) return emptyList()
        val transcripts = mutableMapOf<String, String>()
        promptTxt.readLines().forEach { line ->
            val trimmed = line.trim()
            if (trimmed.isEmpty()) return@forEach
            val parts = trimmed.split(Regex("\\s+"), limit = 2)
            if (parts.size == 2) transcripts[parts[0]] = parts[1]
        }
        return refs.mapNotNull { ref ->
            val wav = File(wavDir, ref.file)
            val transcript = transcripts[ref.file].orEmpty()
            if (!wav.isFile || transcript.isBlank()) null
            else ZipVoiceRef(id = ref.id, wav = wav, transcript = transcript)
        }
    }

    private fun findSubdir(
        root: File,
        preferredNames: List<String>,
        marker: (File) -> Boolean,
    ): File? {
        for (name in preferredNames) {
            val candidate = File(root, name)
            if (marker(candidate)) return candidate
        }
        return root.listFiles()?.firstOrNull(marker)
    }

    private fun fail(packId: String, dir: File, reason: String): Nothing {
        Log.e(TAG, "$reason packId=$packId dir=${dir.absolutePath}\n${describeTree(dir, 3)}")
        throw IllegalStateException("模型文件不完整，请重新下载")
    }

    private fun describeTree(dir: File, maxDepth: Int, depth: Int = 0): String {
        if (depth > maxDepth || !dir.isDirectory) return ""
        val indent = "  ".repeat(depth)
        val sb = StringBuilder()
        dir.listFiles()?.sortedBy { it.name }?.forEach { child ->
            sb.append(indent).append(if (child.isDirectory) "[d] " else "[f] ").append(child.name)
            if (child.isFile) sb.append(" (").append(child.length()).append(" B)")
            sb.append('\n')
            if (child.isDirectory) sb.append(describeTree(child, maxDepth, depth + 1))
        }
        return sb.toString()
    }
}
