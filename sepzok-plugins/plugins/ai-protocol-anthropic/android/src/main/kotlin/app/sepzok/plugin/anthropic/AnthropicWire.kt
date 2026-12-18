package app.sepzok.plugin.anthropic

import org.json.JSONArray
import org.json.JSONObject

/**
 * OpenAI Chat Completions ↔ Anthropic Messages.
 * Keep aligned with plugins/ai-protocol-anthropic/web/wire.ts.
 */
object AnthropicWire {
    const val VERSION = "2023-06-01"

    fun messagesUrl(baseUrl: String): String {
        val base = baseUrl.trim().trimEnd('/')
        if (base.isEmpty()) return base
        if (base.endsWith("/messages")) return base
        if (base.endsWith("/v1")) return "$base/messages"
        return "$base/v1/messages"
    }

    fun requestHeaders(apiKey: String): Map<String, String> =
        mapOf(
            "Content-Type" to "application/json",
            "x-api-key" to apiKey,
            "anthropic-version" to VERSION,
        )

    fun openaiChatBodyToAnthropic(body: JSONObject): JSONObject {
        val model = body.optString("model").trim().ifBlank { "claude-sonnet-5-5" }
        val maxTokensRaw =
            when {
                body.has("max_tokens") -> body.optInt("max_tokens", 4096)
                body.has("maxTokens") -> body.optInt("maxTokens", 4096)
                else -> 4096
            }
        val maxTokens = maxTokensRaw.coerceAtLeast(1)

        val systemParts = mutableListOf<String>()
        val messagesOut = JSONArray()
        val pendingTools = mutableListOf<JSONObject>()
        val messagesIn = body.optJSONArray("messages") ?: JSONArray()

        fun flushToolResults() {
            if (pendingTools.isEmpty()) return
            val blocks = JSONArray()
            for (m in pendingTools) {
                blocks.put(
                    JSONObject()
                        .put("type", "tool_result")
                        .put("tool_use_id", m.optString("tool_call_id"))
                        .put("content", flattenText(m.opt("content"))),
                )
            }
            messagesOut.put(JSONObject().put("role", "user").put("content", blocks))
            pendingTools.clear()
        }

        for (i in 0 until messagesIn.length()) {
            val msg = messagesIn.optJSONObject(i) ?: continue
            when (msg.optString("role")) {
                "system" -> {
                    flushToolResults()
                    val text = flattenText(msg.opt("content")).trim()
                    if (text.isNotEmpty()) systemParts.add(text)
                }
                "tool" -> pendingTools.add(msg)
                "assistant" -> {
                    flushToolResults()
                    val toolCalls = msg.optJSONArray("tool_calls")
                    if (toolCalls != null && toolCalls.length() > 0) {
                        val blocks = JSONArray()
                        val text = flattenText(msg.opt("content"))
                        if (text.isNotEmpty()) {
                            blocks.put(JSONObject().put("type", "text").put("text", text))
                        }
                        for (t in 0 until toolCalls.length()) {
                            val tc = toolCalls.optJSONObject(t) ?: continue
                            val fn = tc.optJSONObject("function") ?: JSONObject()
                            val input =
                                try {
                                    JSONObject(fn.optString("arguments", "{}").ifBlank { "{}" })
                                } catch (_: Exception) {
                                    JSONObject().put("raw", fn.optString("arguments"))
                                }
                            blocks.put(
                                JSONObject()
                                    .put("type", "tool_use")
                                    .put("id", tc.optString("id").ifBlank { "tool_$t" })
                                    .put("name", fn.optString("name"))
                                    .put("input", input),
                            )
                        }
                        messagesOut.put(JSONObject().put("role", "assistant").put("content", blocks))
                    } else {
                        messagesOut.put(
                            JSONObject()
                                .put("role", "assistant")
                                .put("content", contentToBlocks(msg.opt("content"))),
                        )
                    }
                }
                "user" -> {
                    flushToolResults()
                    messagesOut.put(
                        JSONObject()
                            .put("role", "user")
                            .put("content", contentToBlocks(msg.opt("content"))),
                    )
                }
            }
        }
        flushToolResults()

        val out =
            JSONObject()
                .put("model", model)
                .put("max_tokens", maxTokens)
                .put("messages", messagesOut)
        when (systemParts.size) {
            1 -> out.put("system", systemParts[0])
            in 2..Int.MAX_VALUE -> out.put("system", systemParts.joinToString("\n\n"))
        }
        if (body.has("temperature") && !body.isNull("temperature")) {
            out.put("temperature", body.optDouble("temperature"))
        }
        openaiToolsToAnthropic(body.optJSONArray("tools"))?.let { out.put("tools", it) }
        mapToolChoice(body.opt("tool_choice"))?.let { out.put("tool_choice", it) }
        return out
    }

    fun anthropicResponseToOpenAiChat(raw: JSONObject): JSONObject {
        val contentBlocks = raw.optJSONArray("content") ?: JSONArray()
        val textParts = mutableListOf<String>()
        val toolCalls = JSONArray()
        for (i in 0 until contentBlocks.length()) {
            val block = contentBlocks.optJSONObject(i) ?: continue
            when (block.optString("type")) {
                "text" -> {
                    val t = block.optString("text")
                    if (t.isNotEmpty()) textParts.add(t)
                }
                "tool_use" -> {
                    toolCalls.put(
                        JSONObject()
                            .put("id", block.optString("id").ifBlank { "call_${toolCalls.length() + 1}" })
                            .put("type", "function")
                            .put(
                                "function",
                                JSONObject()
                                    .put("name", block.optString("name"))
                                    .put(
                                        "arguments",
                                        (block.optJSONObject("input") ?: JSONObject()).toString(),
                                    ),
                            ),
                    )
                }
            }
        }
        val message =
            JSONObject()
                .put("role", "assistant")
                .put(
                    "content",
                    if (textParts.isNotEmpty()) {
                        textParts.joinToString("")
                    } else if (toolCalls.length() > 0) {
                        JSONObject.NULL
                    } else {
                        ""
                    },
                )
        if (toolCalls.length() > 0) message.put("tool_calls", toolCalls)

        val out =
            JSONObject()
                .put(
                    "choices",
                    JSONArray().put(
                        JSONObject()
                            .put("index", 0)
                            .put("message", message)
                            .put("finish_reason", stopReasonToFinish(raw.optString("stop_reason"))),
                    ),
                )
        if (raw.has("id")) out.put("id", raw.optString("id"))
        if (raw.has("model")) out.put("model", raw.optString("model"))
        val usageIn = raw.optJSONObject("usage")
        if (usageIn != null) {
            val prompt = if (usageIn.has("input_tokens")) usageIn.optInt("input_tokens") else 0
            val completion = if (usageIn.has("output_tokens")) usageIn.optInt("output_tokens") else 0
            out.put(
                "usage",
                JSONObject()
                    .put("prompt_tokens", prompt)
                    .put("completion_tokens", completion)
                    .put("total_tokens", prompt + completion),
            )
        }
        return out
    }

    private fun stopReasonToFinish(stop: String): String =
        when (stop) {
            "tool_use" -> "tool_calls"
            "max_tokens" -> "length"
            "end_turn", "stop_sequence", "" -> "stop"
            else -> stop
        }

    private fun flattenText(content: Any?): String {
        when (content) {
            null, JSONObject.NULL -> return ""
            is String -> return content
            is JSONArray -> {
                val sb = StringBuilder()
                for (i in 0 until content.length()) {
                    val part = content.opt(i)
                    when (part) {
                        is String -> sb.append(part)
                        is JSONObject -> {
                            if (part.optString("type") == "text" || part.has("text")) {
                                sb.append(part.optString("text"))
                            }
                        }
                    }
                }
                return sb.toString()
            }
            else -> return content.toString()
        }
    }

    private fun contentToBlocks(content: Any?): Any {
        when (content) {
            null, JSONObject.NULL -> return ""
            is String -> return content
            is JSONArray -> {
                val blocks = JSONArray()
                for (i in 0 until content.length()) {
                    val part = content.opt(i)
                    when (part) {
                        is String -> if (part.isNotEmpty()) {
                            blocks.put(JSONObject().put("type", "text").put("text", part))
                        }
                        is JSONObject -> {
                            when (part.optString("type")) {
                                "text" ->
                                    blocks.put(
                                        JSONObject().put("type", "text").put("text", part.optString("text")),
                                    )
                                "image_url" -> {
                                    val url =
                                        when (val iu = part.opt("image_url")) {
                                            is String -> iu
                                            is JSONObject -> iu.optString("url")
                                            else -> ""
                                        }
                                    if (url.isNotEmpty()) {
                                        val dataMatch =
                                            Regex("^data:([^;]+);base64,(.+)$", RegexOption.IGNORE_CASE)
                                                .matchEntire(url)
                                        if (dataMatch != null) {
                                            blocks.put(
                                                JSONObject()
                                                    .put("type", "image")
                                                    .put(
                                                        "source",
                                                        JSONObject()
                                                            .put("type", "base64")
                                                            .put("media_type", dataMatch.groupValues[1])
                                                            .put("data", dataMatch.groupValues[2]),
                                                    ),
                                            )
                                        } else {
                                            blocks.put(
                                                JSONObject()
                                                    .put("type", "image")
                                                    .put(
                                                        "source",
                                                        JSONObject().put("type", "url").put("url", url),
                                                    ),
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                if (blocks.length() == 0) return ""
                if (blocks.length() == 1 && blocks.optJSONObject(0)?.optString("type") == "text") {
                    return blocks.optJSONObject(0)!!.optString("text")
                }
                return blocks
            }
            else -> return content.toString()
        }
    }

    private fun openaiToolsToAnthropic(tools: JSONArray?): JSONArray? {
        if (tools == null || tools.length() == 0) return null
        val out = JSONArray()
        for (i in 0 until tools.length()) {
            val tool = tools.optJSONObject(i) ?: continue
            val fn =
                if (tool.optString("type") == "function") {
                    tool.optJSONObject("function") ?: tool
                } else {
                    tool
                }
            val name = fn.optString("name").trim()
            if (name.isEmpty()) continue
            val schema =
                fn.optJSONObject("parameters")
                    ?: fn.optJSONObject("input_schema")
                    ?: JSONObject().put("type", "object").put("properties", JSONObject())
            out.put(
                JSONObject()
                    .put("name", name)
                    .put("description", fn.optString("description"))
                    .put("input_schema", schema),
            )
        }
        return if (out.length() > 0) out else null
    }

    private fun mapToolChoice(raw: Any?): Any? {
        when (raw) {
            "auto", "none" -> return raw
            "required" -> return JSONObject().put("type", "any")
            is JSONObject -> {
                if (raw.optString("type") == "function") {
                    val name = raw.optJSONObject("function")?.optString("name")?.trim().orEmpty()
                    if (name.isNotEmpty()) {
                        return JSONObject().put("type", "tool").put("name", name)
                    }
                }
            }
        }
        return null
    }
}
