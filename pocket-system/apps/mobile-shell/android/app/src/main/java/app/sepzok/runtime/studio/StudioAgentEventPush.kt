package app.sepzok.runtime.studio

import org.json.JSONObject

/**
 * Coalesce in-flight LLM live previews so WebView gets at most one pending
 * `llm_live`. Terminal / handshake events jump the queue and drop stale live.
 */
class StudioAgentEventPush(
    private val post: (front: Boolean, action: () -> Unit) -> Unit,
) {
    private val lock = Any()
    private var pendingLive: JSONObject? = null
    private var livePosted = false

    fun submit(payload: JSONObject, sink: (JSONObject) -> Unit) {
        val type = eventType(payload)
        if (type == "llm_live") {
            val shouldPost: Boolean
            synchronized(lock) {
                pendingLive = payload
                shouldPost = !livePosted
                if (shouldPost) livePosted = true
            }
            if (shouldPost) {
                post(false) { flushPendingLive(sink) }
            }
            return
        }
        if (jumpsQueue(type)) {
            synchronized(lock) {
                pendingLive = null
                livePosted = false
            }
            post(true) { sink(payload) }
            return
        }
        val liveToFlush: JSONObject?
        synchronized(lock) {
            liveToFlush = pendingLive
            pendingLive = null
            livePosted = false
        }
        if (liveToFlush != null) {
            post(false) { sink(liveToFlush) }
        }
        post(false) { sink(payload) }
    }

    private fun flushPendingLive(sink: (JSONObject) -> Unit) {
        val live =
            synchronized(lock) {
                livePosted = false
                pendingLive.also { pendingLive = null }
            }
        if (live != null) sink(live)
    }

    companion object {
        fun eventType(payload: JSONObject): String =
            payload.optJSONObject("event")?.optString("type").orEmpty()

        fun jumpsQueue(type: String): Boolean =
            type == "done" ||
                type == "error" ||
                type == "needs_input" ||
                type == "need_file" ||
                type == "live_ask"
    }
}
