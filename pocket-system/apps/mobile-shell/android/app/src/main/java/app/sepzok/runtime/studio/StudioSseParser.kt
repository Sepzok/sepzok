package app.sepzok.runtime.studio

import okio.BufferedSource
import org.json.JSONArray
import org.json.JSONObject

/**
 * Stream-parse OpenAI-compat chat SSE. Never holds the whole body string.
 * Single data-line and accumulated tool arguments are capped to the workspace file budget.
 */
class StudioSseParser(
    private val onLive: ((kind: String, text: String) -> Unit)? = null,
    private val nowMs: () -> Long = { System.currentTimeMillis() },
    private val liveMinIntervalMs: Long = LIVE_MIN_INTERVAL_MS,
    private val maxDataLineChars: Int = MAX_DATA_LINE_CHARS,
    private val maxToolArgsChars: Int = MAX_TOOL_ARGS_CHARS,
) {
    private val content = StringBuilder()
    private val thinking = StringBuilder()
    private val toolAcc = LinkedHashMap<Int, ToolAcc>()
    private var finish = "stop"
    private var lastLiveAt = Long.MIN_VALUE
    private var hasLive = false
    var sawData: Boolean = false
        private set

    fun ingestLine(line: String): Boolean {
        val trimmed = line.trim()
        if (!trimmed.startsWith("data:")) return true
        val data = trimmed.removePrefix("data:").trim()
        if (data.isEmpty()) return true
        if (data == "[DONE]") return false
        if (data.length > maxDataLineChars) {
            throw IllegalStateException(
                "模型回复单行太大（${data.length} 字符，上限 $maxDataLineChars）。请拆成多个文件，不要把大图写成 data URL。",
            )
        }
        val chunk =
            try {
                JSONObject(data)
            } catch (_: Exception) {
                return true
            }
        sawData = true
        applyChunk(chunk)
        maybeLive(force = false)
        return true
    }

    fun finish(): StudioLlmResponse {
        maybeLive(force = true)
        val calls =
            toolAcc.values.map {
                StudioToolCallJson(
                    id = it.id.ifEmpty { "call_${it.name}" },
                    name = it.name,
                    arguments = it.arguments.toString().ifEmpty { "{}" },
                    httpArgPieces = it.pieces.toList(),
                )
            }
        return StudioLlmResponse(content.toString(), calls, finish, thinking.toString())
    }

    private fun applyChunk(chunk: JSONObject) {
        val choice = chunk.optJSONArray("choices")?.optJSONObject(0) ?: return
        if (choice.has("finish_reason") && !choice.isNull("finish_reason")) {
            finish = choice.optString("finish_reason", finish)
        }
        val delta = choice.optJSONObject("delta")
        if (delta != null) {
            applyPayload(delta, snapshot = false)
            return
        }
        val message = choice.optJSONObject("message") ?: return
        applyPayload(message, snapshot = true)
    }

    private fun applyPayload(payload: JSONObject, snapshot: Boolean) {
        val contentBit = contentFromDelta(payload)
        if (contentBit.isNotEmpty()) content.append(contentBit)
        val thinkBit = thinkingFromDelta(payload)
        if (thinkBit.isNotEmpty()) thinking.append(thinkBit)
        val tcs = payload.optJSONArray("tool_calls") ?: return
        val source = if (snapshot) ToolArgSource.SNAPSHOT else ToolArgSource.DELTA
        for (i in 0 until tcs.length()) {
            val tc = tcs.optJSONObject(i) ?: continue
            val idx = tc.optInt("index", i)
            val acc = toolAcc.getOrPut(idx) { ToolAcc() }
            if (tc.has("id")) acc.id = tc.optString("id")
            val fn = tc.optJSONObject("function") ?: continue
            if (fn.has("name")) {
                val name = fn.optString("name")
                if (!snapshot) acc.name += name
                else if (acc.name.isEmpty()) acc.name = name
            }
            if (fn.has("arguments") && !fn.isNull("arguments")) {
                val raw = fn.get("arguments")
                acc.addPiece(raw)
                val next = mergeToolArguments(acc.arguments.toString(), raw, source)
                if (next.length > maxToolArgsChars) {
                    throw IllegalStateException(
                        "工具参数太大（上限 $maxToolArgsChars 字符）。请拆成多个文件，不要把大图写成 data URL。",
                    )
                }
                acc.arguments.setLength(0)
                acc.arguments.append(next)
            }
        }
    }

    private fun maybeLive(force: Boolean) {
        val hook = onLive ?: return
        if (content.isEmpty() && thinking.isEmpty()) return
        val now = nowMs()
        if (!force && hasLive && now - lastLiveAt < liveMinIntervalMs) return
        lastLiveAt = now
        hasLive = true
        if (content.isNotEmpty()) hook("text", content.toString())
        if (thinking.isNotEmpty()) hook("thinking", thinking.toString())
    }

    private class ToolAcc {
        var id = ""
        var name = ""
        val arguments = StringBuilder()
        val pieces = ArrayList<StudioHttpArgPiece>()

        fun addPiece(raw: Any?) {
            if (pieces.size >= StudioFileToolShape.HTTP_PIECES_MAX) return
            when (raw) {
                is JSONObject, is JSONArray ->
                    pieces.add(
                        StudioHttpArgPiece(
                            "object",
                            StudioFileToolShape.clipWireText(raw.toString()),
                        ),
                    )
                is String ->
                    pieces.add(
                        StudioHttpArgPiece(
                            "string",
                            StudioFileToolShape.clipWireText(raw),
                        ),
                    )
            }
        }
    }

    enum class ToolArgSource {
        DELTA,
        SNAPSHOT,
    }

    companion object {
        const val LIVE_MIN_INTERVAL_MS = 80L
        const val MAX_DATA_LINE_CHARS = StudioAgentTools.WRITE_FILE_MAX_CHARS + 8_192
        const val MAX_TOOL_ARGS_CHARS = StudioAgentTools.WRITE_FILE_MAX_CHARS + 8_192
        const val MAX_JSON_BODY_CHARS = StudioAgentTools.WRITE_FILE_MAX_CHARS + 16_384

        fun mergeToolArguments(current: String, piece: Any?, source: ToolArgSource): String {
            if (piece is String) {
                return if (source == ToolArgSource.DELTA) current + piece else applyArgumentSnapshot(current, piece)
            }
            if (piece is JSONObject || piece is JSONArray) {
                return applyArgumentSnapshot(current, piece.toString())
            }
            return current
        }

        private fun applyArgumentSnapshot(current: String, laterText: String): String {
            if (current.isEmpty()) return laterText
            val currentObj = parsePlainObject(current) ?: return current
            val laterObj = parsePlainObject(laterText) ?: return current
            if (!isStrictObjectSuperset(currentObj, laterObj)) return current
            return laterObj.toString()
        }

        private fun parsePlainObject(raw: String): JSONObject? {
            val trimmed = raw.trim()
            if (!trimmed.startsWith("{")) return null
            return try {
                JSONObject(trimmed)
            } catch (_: Exception) {
                null
            }
        }

        private fun jsonDeepEqual(left: Any?, right: Any?): Boolean {
            if (left == null || left == JSONObject.NULL) {
                return right == null || right == JSONObject.NULL
            }
            if (right == null || right == JSONObject.NULL) return false
            if (left is JSONObject && right is JSONObject) {
                if (left.length() != right.length()) return false
                val keys = left.keys()
                while (keys.hasNext()) {
                    val key = keys.next()
                    if (!right.has(key) || !jsonDeepEqual(left.opt(key), right.opt(key))) return false
                }
                return true
            }
            if (left is JSONArray && right is JSONArray) {
                if (left.length() != right.length()) return false
                for (i in 0 until left.length()) {
                    if (!jsonDeepEqual(left.opt(i), right.opt(i))) return false
                }
                return true
            }
            return left == right || left.toString() == right.toString()
        }

        private fun isStrictObjectSuperset(current: JSONObject, later: JSONObject): Boolean {
            if (later.length() <= current.length()) return false
            val keys = current.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                if (!later.has(key) || !jsonDeepEqual(current.opt(key), later.opt(key))) return false
            }
            return true
        }

        fun parse(
            source: BufferedSource,
            onLive: ((kind: String, text: String) -> Unit)? = null,
            nowMs: () -> Long = { System.currentTimeMillis() },
            liveMinIntervalMs: Long = LIVE_MIN_INTERVAL_MS,
        ): StudioLlmResponse {
            val parser = StudioSseParser(onLive, nowMs, liveMinIntervalMs)
            val jsonBuf = StringBuilder()
            var jsonMode = false
            while (!source.exhausted()) {
                val line = readCappedLine(source, MAX_DATA_LINE_CHARS.toLong()) ?: break
                val trimmed = line.trim()
                if (!jsonMode && (parser.sawData || trimmed.startsWith("data:"))) {
                    if (!parser.ingestLine(line)) break
                    continue
                }
                if (!jsonMode && trimmed.startsWith("{")) {
                    jsonMode = true
                }
                if (jsonMode) {
                    if (jsonBuf.length + line.length > MAX_JSON_BODY_CHARS) {
                        throw IllegalStateException(
                            "模型回复太大（上限 $MAX_JSON_BODY_CHARS 字符）。请拆成多个文件。",
                        )
                    }
                    jsonBuf.append(line)
                }
            }
            if (parser.sawData) return parser.finish()
            if (jsonBuf.isNotEmpty()) return parseChatResponse(JSONObject(jsonBuf.toString()))
            return parser.finish()
        }

        fun parseChatResponse(obj: JSONObject): StudioLlmResponse {
            val choice = obj.optJSONArray("choices")?.optJSONObject(0) ?: obj
            val message = choice.optJSONObject("message") ?: obj
            val content = contentFromDelta(message).ifEmpty { contentFromDelta(obj) }
            val thinking = thinkingFromDelta(message).ifEmpty { thinkingFromDelta(obj) }
            val finish = choice.optString("finish_reason", "stop")
            val calls = ArrayList<StudioToolCallJson>()
            val tcs = message.optJSONArray("tool_calls")
            if (tcs != null) {
                for (i in 0 until tcs.length()) {
                    val tc = tcs.optJSONObject(i) ?: continue
                    val fn = tc.optJSONObject("function") ?: JSONObject()
                    calls.add(
                        StudioToolCallJson(
                            id = tc.optString("id").ifEmpty { "call_$i" },
                            name = fn.optString("name"),
                            arguments = StudioAgentTools.jsonFunctionArguments(fn).ifEmpty { "{}" },
                            httpArgPieces = piecesFromRawArguments(fn),
                        ),
                    )
                }
            }
            return StudioLlmResponse(content, calls, finish, thinking)
        }

        /**
         * DeepSeek thinking chunks send `"content": null`. [JSONObject.optString]
         * turns JSON null into the literal `"null"`, which must not be appended.
         */
        fun contentFromDelta(delta: JSONObject): String {
            if (!delta.has("content") || delta.isNull("content")) return ""
            val value = delta.opt("content")
            return if (value is String) value else ""
        }

        fun piecesFromRawArguments(fn: JSONObject): List<StudioHttpArgPiece> {
            if (!fn.has("arguments") || fn.isNull("arguments")) return emptyList()
            return when (val raw = fn.get("arguments")) {
                is JSONObject, is JSONArray ->
                    listOf(
                        StudioHttpArgPiece(
                            "object",
                            StudioFileToolShape.clipWireText(raw.toString()),
                        ),
                    )
                is String ->
                    listOf(
                        StudioHttpArgPiece(
                            "string",
                            StudioFileToolShape.clipWireText(raw),
                        ),
                    )
                else -> emptyList()
            }
        }

        fun thinkingFromDelta(delta: JSONObject): String {
            for (key in listOf("reasoning_content", "reasoning", "thinking")) {
                if (!delta.has(key) || delta.isNull(key)) continue
                val value = delta.opt(key)
                if (value is String && value.isNotEmpty()) return value
            }
            return ""
        }

        fun readCappedLine(source: BufferedSource, maxChars: Long): String? {
            if (source.exhausted()) return null
            val maxBytes = maxChars * 3 + 1
            val nl = source.indexOf('\n'.code.toByte(), 0, maxBytes)
            if (nl < 0) {
                if (source.request(maxBytes)) {
                    throw IllegalStateException(
                        "模型回复单行太大（上限 $maxChars 字符）。请拆成多个文件，不要把大图写成 data URL。",
                    )
                }
                val leftover = source.readUtf8()
                if (leftover.length > maxChars) {
                    throw IllegalStateException(
                        "模型回复单行太大（${leftover.length} 字符，上限 $maxChars）。请拆成多个文件，不要把大图写成 data URL。",
                    )
                }
                return leftover.takeIf { it.isNotEmpty() }
            }
            val line = source.readUtf8Line() ?: return null
            if (line.length > maxChars) {
                throw IllegalStateException(
                    "模型回复单行太大（${line.length} 字符，上限 $maxChars）。请拆成多个文件，不要把大图写成 data URL。",
                )
            }
            return line
        }
    }
}
