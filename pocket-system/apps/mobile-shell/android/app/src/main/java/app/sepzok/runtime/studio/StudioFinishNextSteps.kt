package app.sepzok.runtime.studio

import org.json.JSONArray

/** Shared with TS `finishNextSteps.ts` / `finishNextStepContainsToolOrPath`. */
internal object StudioFinishNextSteps {
    const val MAX_COUNT = 3
    const val MAX_LEN_ZH = 24
    const val MAX_LEN_EN = 60

    private val TOOL_OR_PATH =
        Regex("""\b(check_preview|write_file|edit_file|set_meta|finish|ask_user|interact_preview)\b""")
    private val FILE_EXT =
        Regex("""\.(js|html|css|json|mjs|ts|tsx)\b""", RegexOption.IGNORE_CASE)

    fun containsToolOrPath(text: String): Boolean {
        val blob = text.trim()
        if (blob.isEmpty()) return false
        if (TOOL_OR_PATH.containsMatchIn(blob)) return true
        if (FILE_EXT.containsMatchIn(blob)) return true
        return false
    }

    fun normalize(raw: JSONArray?, summary: String, locale: String): List<String>? {
        if (raw == null) return null
        val summaryTrim = summary.trim()
        val maxLen = if (locale == "en") MAX_LEN_EN else MAX_LEN_ZH
        val seen = LinkedHashSet<String>()
        val out = ArrayList<String>()
        for (i in 0 until raw.length()) {
            if (out.size >= MAX_COUNT) break
            if (raw.isNull(i)) continue
            val step = raw.optString(i).trim()
            if (step.isEmpty()) continue
            if (step.length > maxLen) continue
            if (summaryTrim.isNotEmpty() && step == summaryTrim) continue
            if (containsToolOrPath(step)) continue
            val key = step.lowercase()
            if (!seen.add(key)) continue
            out.add(step)
        }
        return out.takeIf { it.isNotEmpty() }
    }
}