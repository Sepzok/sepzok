package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject

object StudioAppSpec {
    private val FORBIDDEN =
        Regex(
            """\b(?:write_file|edit_file|delete_file|check_preview|update_create_plan|update_app_spec|set_meta|index\.html|main\.js|styles\.css)\b""",
            RegexOption.IGNORE_CASE,
        )

    fun parse(raw: String?): JSONObject? {
        if (raw.isNullOrBlank()) return null
        return try {
            JSONObject(raw)
        } catch (_: Exception) {
            null
        }
    }

    fun looksLikeSourceDump(args: JSONObject): Boolean {
        val keys = listOf("purpose", "usage", "data", "name")
        for (key in keys) {
            val value = args.optString(key)
            if (value.isNotBlank() && (FORBIDDEN.containsMatchIn(value) || value.contains("```"))) {
                return true
            }
        }
        for (key in listOf("features", "outOfScope")) {
            val list = args.optJSONArray(key) ?: continue
            for (i in 0 until list.length()) {
                val value = list.optString(i)
                if (value.isNotBlank() && (FORBIDDEN.containsMatchIn(value) || value.contains("```"))) {
                    return true
                }
            }
        }
        return false
    }

    fun applyPatch(current: JSONObject?, args: JSONObject): JSONObject? {
        val next = JSONObject(current?.toString() ?: "{}")
        fun putLine(key: String, max: Int) {
            if (!args.has(key) || args.isNull(key)) return
            val cleaned = sanitize(args.optString(key), max)
            if (cleaned.isEmpty()) next.remove(key) else next.put(key, cleaned)
        }
        putLine("purpose", 240)
        putLine("usage", 400)
        putLine("data", 400)
        if (args.has("features")) next.put("features", sanitizeLines(args.opt("features"), 80, 12))
        if (args.has("outOfScope")) next.put("outOfScope", sanitizeLines(args.opt("outOfScope"), 80, 8))
        return if (next.length() == 0) null else next
    }

    fun mergeFromRun(current: JSONObject?, plan: JSONObject?, name: String, iconJson: String?): JSONObject? {
        val done = JSONArray()
        val skipped = JSONArray()
        val items = StudioCreatePlan.featureItems(plan)
        for (i in 0 until items.length()) {
            val row = items.optJSONObject(i) ?: continue
            val label = row.optString("label").trim()
            if (label.isEmpty()) continue
            when (row.optString("status")) {
                "done" -> done.put(label)
                "dropped" -> skipped.put(label)
            }
        }
        val outOfScope = JSONArray()
        val planOut = plan?.optJSONArray("outOfScope") ?: JSONArray()
        for (i in 0 until planOut.length()) outOfScope.put(planOut.optString(i))
        for (i in 0 until skipped.length()) outOfScope.put(skipped.optString(i))
        val patch = JSONObject()
        val purpose = current?.optString("purpose").orEmpty().ifBlank { plan?.optString("goal").orEmpty() }
        if (purpose.isNotBlank()) patch.put("purpose", purpose)
        if (argsHas(current, "usage")) patch.put("usage", current!!.optString("usage"))
        if (argsHas(current, "data")) patch.put("data", current!!.optString("data"))
        if (done.length() > 0) patch.put("features", done)
        else if (current?.optJSONArray("features") != null) patch.put("features", current.optJSONArray("features"))
        if (outOfScope.length() > 0) patch.put("outOfScope", outOfScope)
        val merged = applyPatch(current, patch) ?: JSONObject()
        val planName = plan?.optString("name").orEmpty().ifBlank { name }
        if (planName.isNotBlank()) merged.put("name", StudioFileToolShape.clipDocumentTitle(planName))
        val icon = plan?.optJSONObject("icon") ?: iconJson?.let { parseIcon(it) }
        if (icon != null) merged.put("icon", icon)
        return if (merged.length() == 0) null else merged
    }

    private fun argsHas(obj: JSONObject?, key: String): Boolean =
        obj != null && obj.has(key) && !obj.isNull(key) && obj.optString(key).isNotBlank()

    private fun parseIcon(raw: String): JSONObject? {
        return try {
            JSONObject(raw)
        } catch (_: Exception) {
            null
        }
    }

    private fun sanitize(raw: String, max: Int): String {
        val cleaned = raw.replace(FORBIDDEN, " ").replace(Regex("""\s+"""), " ").trim()
        return if (cleaned.length <= max) cleaned else cleaned.take(max).trim()
    }

    private fun sanitizeLines(raw: Any?, maxEach: Int, maxCount: Int): JSONArray {
        val out = JSONArray()
        val seen = HashSet<String>()
        val list =
            when (raw) {
                is JSONArray -> (0 until raw.length()).map { raw.optString(it) }
                else -> emptyList()
            }
        for (row in list) {
            val next = sanitize(row, maxEach)
            if (next.isEmpty() || !seen.add(next)) continue
            out.put(next)
            if (out.length() >= maxCount) break
        }
        return out
    }
}
