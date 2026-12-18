package app.sepzok.runtime.studio

import java.io.File
import kotlin.io.path.createTempDirectory
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioAgentEventSinkTest {
    @Test
    fun writesSessionSidecarNotRunEventLog() {
        val dir = createTempDirectory("studio-llm-trace").toFile()
        val sidecar = File(dir, "sess-1.jsonl")
        val sink = StudioAgentEventSink(file = sidecar, sessionId = "sess-1")
        sink.append("run_start", JSONObject().put("workspaceTag", "app"))
        sink.appendRequest(
            listOf(
                StudioLlmMessage("system", "fixed"),
                StudioLlmMessage("user", "Tag Ripple"),
            ),
            1,
        )
        val text = sidecar.readText()
        val first = text.lineSequence().first { it.isNotBlank() }
        val meta = JSONObject(first)
        assertEquals("meta", meta.getString("type"))
        assertEquals("sess-1", meta.getString("sessionId"))
        assertEquals("events", meta.getString("detailLevel"))
        assertTrue(text.contains("\"kind\":\"llm_request\""))
        assertTrue(text.contains("Tag Ripple"))
        assertFalse(File(dir, "events.jsonl").exists())
    }

    @Test
    fun slimToolArgsFailRowsExposeKeysWithoutBody() {
        val ok =
            StudioAgentEventLog.slimToolArgs(
                "write_file",
                """{"path":"a.js","contents":"SECRET_BODY"}""",
                false,
            )
        assertEquals("a.js", ok.optString("path"))
        assertFalse(ok.toString().contains("SECRET_BODY"))
        val fail =
            StudioAgentEventLog.slimToolArgs(
                "write_file",
                """{"path":"a.js","contents":""}""",
                true,
            )
        assertEquals("empty_contents", fail.optString("rejectKind"))
        assertTrue(fail.has("keys"))
        assertFalse(fail.toString().contains("SECRET_BODY"))
    }
}
