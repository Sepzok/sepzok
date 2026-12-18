package app.sepzok.runtime.gateway

import org.json.JSONArray
import org.json.JSONObject
import java.util.regex.Pattern

class GatewayAudit(private val store: GatewayStore) {
    fun append(entry: JSONObject) {
        val base = JSONObject().put("ts", System.currentTimeMillis())
        val keys = entry.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            base.put(k, redactValue(k, entry.get(k)))
        }
        store.appendAuditLine(base.toString())
    }

    fun tail(limit: Int): JSONArray {
        val raw = store.readAuditRaw().trim()
        if (raw.isEmpty()) return JSONArray()
        val lines = raw.lines().filter { it.isNotBlank() }
        val slice = lines.takeLast(limit.coerceAtLeast(1))
        val out = JSONArray()
        for (line in slice) {
            try {
                out.put(JSONObject(line))
            } catch (_: Exception) {
                // skip bad line
            }
        }
        return out
    }

    fun export(): String = store.readAuditRaw()

    private fun redactValue(key: String, value: Any?): Any? {
        if (SENSITIVE.matcher(key).find()) return "[REDACTED]"
        return when (value) {
            is JSONObject -> redactObject(value, 0)
            is JSONArray -> redactArray(value, 0)
            is String -> {
                if (value.length > 80 && value.matches(Regex("^[A-Za-z0-9._-]+$"))) {
                    "[REDACTED]"
                } else {
                    value
                }
            }
            else -> value
        }
    }

    private fun redactObject(obj: JSONObject, depth: Int): Any {
        if (depth > 6) return "[TRUNCATED]"
        val out = JSONObject()
        val keys = obj.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            out.put(k, redactValue(k, obj.get(k)).let {
                when (it) {
                    is JSONObject -> redactObject(it, depth + 1)
                    is JSONArray -> redactArray(it, depth + 1)
                    else -> it
                }
            })
        }
        return out
    }

    private fun redactArray(arr: JSONArray, depth: Int): JSONArray {
        if (depth > 6) return JSONArray().put("[TRUNCATED]")
        val out = JSONArray()
        val max = minOf(arr.length(), 20)
        for (i in 0 until max) {
            val v = arr.get(i)
            out.put(
                when (v) {
                    is JSONObject -> redactObject(v, depth + 1)
                    is JSONArray -> redactArray(v, depth + 1)
                    else -> v
                },
            )
        }
        return out
    }

    companion object {
        private val SENSITIVE: Pattern =
            Pattern.compile("token|password|authorization|secret|api[_-]?key", Pattern.CASE_INSENSITIVE)
    }
}
