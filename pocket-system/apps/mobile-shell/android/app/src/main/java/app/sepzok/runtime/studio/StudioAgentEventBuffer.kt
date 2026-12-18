package app.sepzok.runtime.studio

import org.json.JSONObject

/** Live LLM previews replace the previous live row so catch-up stays O(1). */
object StudioAgentEventBuffer {
    fun shouldReplaceLastLive(lastType: String?, nextType: String): Boolean =
        nextType == "llm_live" && lastType == "llm_live"

    fun lastType(events: List<JSONObject>): String? =
        events.lastOrNull()?.optString("type")?.takeIf { it.isNotEmpty() }
}
