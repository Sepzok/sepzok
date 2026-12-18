package app.sepzok.runtime.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class StudioCoreCompletionTest {
    @Test
    fun onlyFinalDoneCarriesSummaryAndNextSteps() {
        val events = mutableListOf<String>()
        val forward = coreLoopEvents { events.add(it.type) }
        forward(StudioAgentLoop.JSONObjectEvent("tool_end"))
        forward(StudioAgentLoop.JSONObjectEvent("done", text = "early"))
        assertEquals(listOf("tool_end"), events)
        val files = mapOf("index.html" to "<p>ok</p>")
        val result = StudioLoopResult("finished", 1, "saved", files, emptyList(), emptyList(),
            finishNextSteps = listOf("Try it"))
        val done = coreDoneEvent(result)
        events.add(done.getString("type"))
        assertEquals(listOf("tool_end", "done"), events)
        assertEquals("saved", done.getString("text"))
        assertEquals("Try it", done.getJSONArray("nextSteps").getString(0))
        assertEquals(files, result.files)
        assertFalse(coreDoneEvent(result.copy(endReason = "incomplete")).has("nextSteps"))
    }

    @Test
    fun failuresAndCancellationPassThroughWithoutAnEarlySuccess() {
        for (reason in listOf("Aborted", "write failed")) {
            val events = mutableListOf<StudioAgentLoop.JSONObjectEvent>()
            val forward = coreLoopEvents { events.add(it) }
            forward(StudioAgentLoop.JSONObjectEvent("done"))
            val error = StudioAgentLoop.JSONObjectEvent("error", text = reason)
            forward(error)
            assertEquals(listOf(error), events)
        }
    }

    @Test
    fun cancelledLoopNeverForwardsDoneOrChangesFiles() {
        val files = mutableMapOf("index.html" to "<p>keep</p>")
        val input = StudioLoopInput(
            systemPrompt = "sys", userPrompt = "go", history = emptyList(),
            files = files, entry = "index.html", name = "test", description = "",
            tools = setOf("finish"), limits = StudioLoopLimits(3, 400_000, false, null),
            workspaceTag = "app", requirePreview = false, requireTests = "never",
        )
        val events = mutableListOf<String>()
        val llm = object : StudioLlmClient {
            override fun chat(
                messages: List<StudioLlmMessage>, tools: Set<String>, enableThinking: Boolean, toolChoice: String,
            ): StudioLlmResponse = error("cancelled before chat")
        }
        try {
            StudioAgentLoop.run(
                input, llm, StudioToolExecutor { _, _, _ -> error("cancelled before tools") },
                aborted = { true }, onEvent = coreLoopEvents { events.add(it.type) },
            )
            error("expected cancellation")
        } catch (_: StudioAgentAbortException) {
            assertFalse(events.contains("done"))
            assertEquals(mapOf("index.html" to "<p>keep</p>"), files)
        }
    }

    @Test
    fun pollAheadOfCompletionKeepsCursorUntilDoneIsQueued() {
        val files = mutableMapOf("index.html" to "<p>keep</p>")
        val input = StudioLoopInput(
            systemPrompt = "sys", userPrompt = "go", history = emptyList(),
            files = files, entry = "index.html", name = "test", description = "",
            tools = setOf("finish"), limits = StudioLoopLimits(3, 400_000, false, null),
            workspaceTag = "app", requirePreview = false, requireTests = "never",
        )
        val state = RunState("run", input, org.json.JSONObject(), org.json.JSONObject(), "pack", "app", org.json.JSONArray())
        state.enqueueEvent(org.json.JSONObject().put("type", "tool_end"))
        val ready = java.util.concurrent.CountDownLatch(1)
        val writer = Thread {
            ready.countDown()
            state.enqueueEvent(org.json.JSONObject().put("type", "done"), terminalPhase = "done")
        }
        val first = synchronized(state.lock) {
            writer.start()
            check(ready.await(5, java.util.concurrent.TimeUnit.SECONDS))
            state.eventSnapshot(1)
        }
        writer.join(5000)
        assertFalse(writer.isAlive)
        assertEquals("running", first.getString("phase"))
        assertEquals(1, first.getInt("seq"))
        assertEquals(0, first.getJSONArray("events").length())
        val next = state.eventSnapshot(first.getInt("seq"))
        assertEquals("done", next.getString("phase"))
        assertEquals(2, next.getInt("seq"))
        val events = next.getJSONArray("events")
        assertEquals(1, events.length())
        assertEquals("done", events.getJSONObject(0).getString("type"))
        assertEquals(2, events.getJSONObject(0).getInt("seq"))
        assertEquals(0, state.eventSnapshot(2).getJSONArray("events").length())
        assertEquals(0, state.eventSnapshot(null).getJSONArray("events").length())
    }
}
