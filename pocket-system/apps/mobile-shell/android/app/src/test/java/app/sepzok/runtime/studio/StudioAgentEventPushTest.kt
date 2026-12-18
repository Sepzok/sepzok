package app.sepzok.runtime.studio

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.ArrayDeque

class StudioAgentEventPushTest {
    @Test
    fun fiftyLivePostsLastTextOnce() {
        val queued = ArrayDeque<Pair<Boolean, () -> Unit>>()
        val push =
            StudioAgentEventPush { front, action ->
                if (front) queued.addFirst(false to action) else queued.addLast(false to action)
            }
        val sunk = mutableListOf<String>()
        fun sink(obj: JSONObject) {
            sunk.add(obj.getJSONObject("event").optString("text"))
        }
        repeat(50) { i -> push.submit(live("t$i"), ::sink) }
        assertEquals(1, queued.size)
        assertFalse(queued.first().first)
        drain(queued)
        assertEquals(listOf("t49"), sunk)
    }

    @Test
    fun doneJumpsAheadAndDropsPendingLive() {
        val queued = ArrayDeque<Pair<Boolean, () -> Unit>>()
        val push =
            StudioAgentEventPush { front, action ->
                if (front) queued.addFirst(true to action) else queued.addLast(false to action)
            }
        val sunk = mutableListOf<String>()
        fun sink(obj: JSONObject) {
            sunk.add(StudioAgentEventPush.eventType(obj) + ":" + obj.getJSONObject("event").optString("text"))
        }
        repeat(50) { i -> push.submit(live("t$i"), ::sink) }
        push.submit(typed("done", "ok"), ::sink)
        assertEquals(2, queued.size)
        assertTrue(queued.first().first)
        drain(queued)
        assertEquals(listOf("done:ok"), sunk)
    }

    @Test
    fun needFileJumpsQueue() {
        val queued = ArrayDeque<Pair<Boolean, () -> Unit>>()
        val push =
            StudioAgentEventPush { front, action ->
                if (front) queued.addFirst(true to action) else queued.addLast(false to action)
            }
        val sunk = mutableListOf<String>()
        fun sink(obj: JSONObject) {
            sunk.add(StudioAgentEventPush.eventType(obj))
        }
        push.submit(live("thinking"), ::sink)
        push.submit(typed("need_file", ""), ::sink)
        drain(queued)
        assertEquals(listOf("need_file"), sunk)
    }

    @Test
    fun toolStartFlushesLatestLiveThenTool() {
        val queued = ArrayDeque<Pair<Boolean, () -> Unit>>()
        val push =
            StudioAgentEventPush { front, action ->
                if (front) queued.addFirst(front to action) else queued.addLast(front to action)
            }
        val sunk = mutableListOf<String>()
        fun sink(obj: JSONObject) {
            val ev = obj.getJSONObject("event")
            sunk.add(ev.optString("type") + ":" + ev.optString("text"))
        }
        push.submit(live("a"), ::sink)
        push.submit(live("b"), ::sink)
        push.submit(typed("tool_start", "read"), ::sink)
        drain(queued)
        assertEquals(listOf("llm_live:b", "tool_start:read"), sunk)
    }

    @Test
    fun jumpsQueueTypes() {
        assertTrue(StudioAgentEventPush.jumpsQueue("done"))
        assertTrue(StudioAgentEventPush.jumpsQueue("error"))
        assertTrue(StudioAgentEventPush.jumpsQueue("needs_input"))
        assertTrue(StudioAgentEventPush.jumpsQueue("need_file"))
        assertTrue(StudioAgentEventPush.jumpsQueue("live_ask"))
        assertFalse(StudioAgentEventPush.jumpsQueue("llm_live"))
        assertFalse(StudioAgentEventPush.jumpsQueue("tool_start"))
    }

    private fun drain(queued: ArrayDeque<Pair<Boolean, () -> Unit>>) {
        while (queued.isNotEmpty()) queued.removeFirst().second.invoke()
    }

    private fun live(text: String): JSONObject = typed("llm_live", text)

    private fun typed(type: String, text: String): JSONObject =
        JSONObject()
            .put("runId", "r")
            .put("seq", 1)
            .put("event", JSONObject().put("type", type).put("text", text))
}
