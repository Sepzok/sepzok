package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Attribution sample: three heaps + working-set copy sizes.
 * Integers and short ids only — never file bodies, tokens, or secrets.
 */
object StudioHeapSample {
    const val FILE_NAME = "studio-heap-samples.jsonl"
    const val MAX_LINES = 80
    const val JS_ENCODE_SAMPLE_MIN_BYTES = 256 * 1024
    const val MB = 1_048_576L

    val GATES =
        setOf("run_start", "before_llm", "after_tool", "after_encode", "compact", "trim")
    val JSONL_GATES = setOf("run_start", "before_llm", "after_tool", "after_encode")

    private val verbose = AtomicBoolean(false)

    fun setVerbose(on: Boolean) {
        verbose.set(on)
    }

    fun isVerbose(): Boolean = verbose.get()

    fun shouldWriteJsonl(gate: String): Boolean = isVerbose() && gate in JSONL_GATES

    fun isTechnicianGate(gate: String): Boolean = gate == "compact" || gate == "trim"

    fun isFileTool(name: String): Boolean = name == "write_file" || name == "edit_file"

    fun bytesToMb(bytes: Long): Int = (bytes / MB).toInt()

    fun histChars(messages: List<StudioLlmMessage>): Int =
        messages.sumOf { StudioAgentLoop.messageChars(it) }

    fun fileArgChars(calls: List<StudioToolCallJson>): Int =
        calls.filter { isFileTool(it.name) }.sumOf { it.arguments.length }

    fun slimArgChars(calls: List<StudioToolCallJson>): Int =
        calls.filter { isFileTool(it.name) }.sumOf {
            StudioAgentTools.slimFileToolArgumentsForLlm(it.name, it.arguments).length
        }

    fun histFileArgChars(messages: List<StudioLlmMessage>): Int =
        fileArgChars(messages.flatMap { it.toolCalls.orEmpty() })

    fun histSlimArgChars(messages: List<StudioLlmMessage>): Int =
        slimArgChars(messages.flatMap { it.toolCalls.orEmpty() })

    data class Fields(
        val gate: String,
        val javaUsedMB: Int? = null,
        val javaMaxMB: Int? = null,
        val pssMB: Int? = null,
        val availMB: Int? = null,
        val v8UsedMB: Int? = null,
        val v8LimitMB: Int? = null,
        val hotFileCount: Int? = null,
        val hotFileChars: Int? = null,
        val histChars: Int? = null,
        val histFileArgChars: Int? = null,
        val histSlimArgChars: Int? = null,
        val encodeUtf8Bytes: Int? = null,
        val previewLive: Int? = null,
        val released: List<String>? = null,
        val runId: String? = null,
        val appId: String? = null,
        val reason: String? = null,
        val trimLevel: Int? = null,
        val ts: Long = System.currentTimeMillis(),
    )

    fun toJson(fields: Fields): JSONObject {
        val gate = fields.gate.trim()
        require(gate in GATES) { "unknown heap sample gate" }
        val out = JSONObject().put("gate", gate).put("ts", fields.ts)
        putInt(out, "javaUsedMB", fields.javaUsedMB)
        putInt(out, "javaMaxMB", fields.javaMaxMB)
        putInt(out, "pssMB", fields.pssMB)
        putInt(out, "availMB", fields.availMB)
        putInt(out, "v8UsedMB", fields.v8UsedMB)
        putInt(out, "v8LimitMB", fields.v8LimitMB)
        putInt(out, "hotFileCount", fields.hotFileCount)
        putInt(out, "hotFileChars", fields.hotFileChars)
        putInt(out, "histChars", fields.histChars)
        putInt(out, "histFileArgChars", fields.histFileArgChars)
        putInt(out, "histSlimArgChars", fields.histSlimArgChars)
        putInt(out, "encodeUtf8Bytes", fields.encodeUtf8Bytes)
        putInt(out, "previewLive", fields.previewLive)
        putInt(out, "trimLevel", fields.trimLevel)
        fields.released
            ?.map { it.trim() }
            ?.filter { it.isNotEmpty() && it.length <= 40 }
            ?.takeIf { it.isNotEmpty() }
            ?.let { names ->
                val arr = JSONArray()
                for (name in names) arr.put(name)
                out.put("released", arr)
            }
        putShortId(out, "runId", fields.runId)
        putShortId(out, "appId", fields.appId)
        putShortId(out, "reason", fields.reason)
        return out
    }

    fun containsForbiddenBody(sample: String, bodies: Collection<String>): Boolean =
        bodies.any { it.isNotEmpty() && sample.contains(it) }

    fun sampleFile(filesDir: File): File = File(filesDir, FILE_NAME)

    fun appendJsonl(file: File, line: String, maxLines: Int = MAX_LINES) {
        val next = ArrayList<String>()
        if (file.exists()) {
            file.forEachLine { row ->
                if (row.isNotBlank()) next.add(row)
            }
        }
        next.add(line)
        while (next.size > maxLines) next.removeAt(0)
        FileOutputStream(file).use { out ->
            out.write(next.joinToString("\n", postfix = "\n").toByteArray(Charsets.UTF_8))
            out.flush()
            out.fd.sync()
        }
    }

    private fun putInt(out: JSONObject, key: String, value: Int?) {
        if (value != null) out.put(key, value)
    }

    private fun putShortId(out: JSONObject, key: String, value: String?) {
        val text = value?.trim().orEmpty()
        if (text.isEmpty()) return
        out.put(key, text.take(80))
    }
}
