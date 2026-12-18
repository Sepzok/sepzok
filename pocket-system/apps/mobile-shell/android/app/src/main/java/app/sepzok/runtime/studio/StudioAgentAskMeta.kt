package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject

/** Persist live / pending ask on native snapshot so JS can hydrate after freeze. */
object StudioAgentAskMeta {
    data class Ask(
        val question: String,
        val options: List<String>? = null,
        val purpose: String? = null,
        val assumption: String? = null,
        val optionActions: List<String>? = null,
    )

    data class State(
        val liveAsk: Ask? = null,
        val pendingAsk: Ask? = null,
    )

    /** After the user answers a blocking ask, snapshot must not keep the old question. */
    fun afterUserAnswered(): State = State(liveAsk = null, pendingAsk = null)

    fun applyEvent(
        type: String,
        question: String?,
        options: List<String>?,
        purpose: String?,
        assumption: String? = null,
        optionActions: List<String>? = null,
        prev: State = State(),
    ): State {
        val q = question?.trim().orEmpty()
        if (q.isEmpty()) return prev
        return when (type) {
            "live_ask" ->
                State(
                    liveAsk = Ask(q, options, purpose ?: "plan", assumption),
                    pendingAsk = null,
                )
            "needs_input" ->
                State(
                    liveAsk = null,
                    pendingAsk = Ask(q, options, purpose, assumption, optionActions),
                )
            else -> prev
        }
    }

    fun toJson(ask: Ask?): JSONObject? {
        if (ask == null) return null
        val obj = JSONObject().put("question", ask.question)
        if (ask.purpose != null) obj.put("purpose", ask.purpose)
        if (ask.assumption != null) obj.put("assumption", ask.assumption)
        if (!ask.options.isNullOrEmpty()) {
            val arr = JSONArray()
            ask.options.forEach { arr.put(it) }
            obj.put("options", arr)
        }
        if (!ask.optionActions.isNullOrEmpty()) {
            val arr = JSONArray()
            ask.optionActions.forEach { arr.put(it) }
            obj.put("optionActions", arr)
        }
        return obj
    }
}
