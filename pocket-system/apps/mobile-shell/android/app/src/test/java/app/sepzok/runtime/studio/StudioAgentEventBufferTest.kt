package app.sepzok.runtime.studio

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioAgentEventBufferTest {
    @Test
    fun consecutiveLiveEventsReplace() {
        assertTrue(StudioAgentEventBuffer.shouldReplaceLastLive("llm_live", "llm_live"))
        assertFalse(StudioAgentEventBuffer.shouldReplaceLastLive("text", "llm_live"))
        assertFalse(StudioAgentEventBuffer.shouldReplaceLastLive("llm_live", "tool_start"))
        assertFalse(StudioAgentEventBuffer.shouldReplaceLastLive(null, "llm_live"))
    }

    @Test
    fun lastTypeReadsTail() {
        val events =
            listOf(
                JSONObject().put("type", "text"),
                JSONObject().put("type", "llm_live"),
            )
        assertEquals("llm_live", StudioAgentEventBuffer.lastType(events))
        assertEquals(null, StudioAgentEventBuffer.lastType(emptyList()))
    }
}
