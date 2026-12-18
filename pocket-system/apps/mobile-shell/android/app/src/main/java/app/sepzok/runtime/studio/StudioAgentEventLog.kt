package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** Folded native event sidecar. onEvent JSON never carries messages. */
object StudioAgentEventLog {
    data class FoldedRequest(
        val messages: JSONArray,
        val prefixHash: String?,
        val reusedPrefix: Boolean,
        val prefix: JSONArray?,
    )

    fun hashPrefix(text: String): String {
        var h = 2166136261L
        for (ch in text) {
            h = h xor ch.code.toLong()
            h = (h * 16777619L) and 0xffffffffL
        }
        return h.toString(16)
    }

    fun slimToolArgs(name: String, arguments: String?, isError: Boolean = false): JSONObject {
        if (name == "write_file" || name == "edit_file" || name == "delete_file") {
            return StudioFileToolShape.slimLogArgs(name, arguments, isError)
        }
        return ToolSchedule.parseArgs(arguments)
    }

    @Suppress("UNUSED_PARAMETER")
    fun putCreatePlanField(json: JSONObject, toolName: String?, createPlanJson: String?) {
        // Omit rather than emit null — a later null row used to wipe a usable
        // plan when the host took latestCreatePlanFromEvents / meta.createPlan.
        if (createPlanJson.isNullOrBlank()) return
        try {
            json.put("createPlan", JSONObject(createPlanJson))
        } catch (_: Exception) {
            /* keep event without createPlan */
        }
    }

    fun foldRequest(
        messages: List<StudioLlmMessage>,
        existingPrefixHash: String?,
    ): FoldedRequest {
        val prefix = JSONArray()
        var i = 0
        while (i < messages.size && messages[i].role == "system") {
            prefix.put(
                JSONObject()
                    .put("role", "system")
                    .put("content", messages[i].content ?: ""),
            )
            i += 1
        }
        val prefixHash =
            if (prefix.length() > 0) hashPrefix(prefix.toString()) else null
        val reused = prefixHash != null && prefixHash == existingPrefixHash
        val rest = JSONArray()
        while (i < messages.size) {
            val row = messages[i]
            rest.put(
                JSONObject()
                    .put("role", row.role)
                    .put("content", row.content ?: JSONObject.NULL),
            )
            i += 1
        }
        return FoldedRequest(
            messages = rest,
            prefixHash = prefixHash,
            reusedPrefix = reused,
            prefix = if (reused || prefix.length() == 0) null else prefix,
        )
    }
}

class StudioAgentEventSink(
    private val file: File? = null,
    private val sessionId: String? = null,
) {
    private var seq = 0
    var prefixHash: String? = null
        private set
    private var prefix: JSONArray? = null
    val lines = ArrayList<String>()

    fun append(kind: String, payload: JSONObject = JSONObject()) {
        val row =
            JSONObject()
                .put("seq", seq)
                .put("kind", kind)
                .put("at", System.currentTimeMillis())
                .put("payload", payload)
        seq += 1
        val text = row.toString()
        lines.add(text)
        flushSidecar()
    }

    fun appendRequest(messages: List<StudioLlmMessage>, turn: Int) {
        val folded = StudioAgentEventLog.foldRequest(messages, prefixHash)
        if (folded.prefixHash != null) prefixHash = folded.prefixHash
        if (folded.prefix != null) prefix = folded.prefix
        val payload =
            JSONObject()
                .put("turn", turn)
                .put("messages", folded.messages)
        folded.prefixHash?.let { payload.put("prefixHash", it) }
        if (folded.reusedPrefix) payload.put("reusedPrefix", true)
        folded.prefix?.let { payload.put("prefix", it) }
        append("llm_request", payload)
    }

    private fun flushSidecar() {
        val dest = file ?: return
        val id = sessionId?.trim().orEmpty()
        if (id.isEmpty()) return
        val meta =
            JSONObject()
                .put("type", "meta")
                .put("sessionId", id)
                .put("detailLevel", "events")
                .put("updatedAt", System.currentTimeMillis())
                .put("nextSeq", seq)
        prefixHash?.let { meta.put("prefixHash", it) }
        prefix?.let { meta.put("prefix", it) }
        dest.parentFile?.mkdirs()
        dest.writeText(buildString {
            append(meta.toString())
            append('\n')
            for (line in lines) {
                append(line)
                append('\n')
            }
        })
    }
}
