package app.sepzok.runtime.llm

import org.json.JSONArray
import org.json.JSONObject

/** Lift MiniCPM XML or Qwen `<tool_call>` text into OpenAI-shaped tool_calls. */
object OnDeviceToolCallParser {
    private val FUNCTION_RE =
        Regex("""<function\s+name="([A-Za-z0-9_.-]+)"\s*>([\s\S]*?)</function>""")
    private val PARAM_RE =
        Regex("""<param\s+name="([A-Za-z0-9_.-]+)"\s*>(?:<!\[CDATA\[([\s\S]*?)]]>|([\s\S]*?))</param>""")
    private val TOOL_CALL_RE = Regex("""<tool_call>([\s\S]*?)</tool_call>""")

    fun parse(text: String): JSONArray {
        val src = text.trim()
        if (src.isEmpty()) return JSONArray()
        val xml = parseMinicpmXml(src)
        if (xml.length() > 0) return xml
        return parseQwenBlocks(src)
    }

    fun parseMinicpmXml(text: String): JSONArray {
        val out = JSONArray()
        var n = 0
        for (match in FUNCTION_RE.findAll(text)) {
            val name = match.groupValues[1].trim()
            if (name.isEmpty() || name == "name") continue
            val args = JSONObject()
            for (param in PARAM_RE.findAll(match.groupValues[2])) {
                val key = param.groupValues[1].trim()
                if (key.isEmpty()) continue
                val value =
                    param.groupValues[2].ifEmpty { param.groupValues[3] }.trim()
                args.put(key, value)
            }
            n += 1
            out.put(toolCallJson(n, name, args.toString()))
        }
        return out
    }

    private fun parseQwenBlocks(text: String): JSONArray {
        val out = JSONArray()
        var n = 0
        for (match in TOOL_CALL_RE.findAll(text)) {
            val inner = match.groupValues[1].trim()
            val parsed = parseQwenInner(inner) ?: continue
            n += 1
            out.put(toolCallJson(n, parsed.first, parsed.second))
        }
        return out
    }

    private fun parseQwenInner(inner: String): Pair<String, String>? {
        val trimmed = inner.trim()
        if (trimmed.isEmpty()) return null
        val obj =
            tryParseObject(trimmed)
                ?: tryParseObject("{$trimmed}")
                ?: return null
        val name = obj.optString("name").trim()
        if (name.isEmpty() || name == "name") return null
        val args =
            when {
                obj.has("arguments") ->
                    obj.opt("arguments").let { if (it is String) it else it.toString() }
                obj.has("parameters") ->
                    obj.opt("parameters").let { if (it is String) it else it.toString() }
                else -> {
                    val rest = JSONObject(obj.toString())
                    rest.remove("name")
                    rest.toString()
                }
            }
        return name to args
    }

    private fun tryParseObject(text: String): JSONObject? =
        try {
            JSONObject(text)
        } catch (_: Exception) {
            null
        }

    private fun toolCallJson(n: Int, name: String, arguments: String): JSONObject =
        JSONObject()
            .put("id", "od_tool_$n")
            .put("type", "function")
            .put(
                "function",
                JSONObject().put("name", name).put("arguments", arguments),
            )
}
