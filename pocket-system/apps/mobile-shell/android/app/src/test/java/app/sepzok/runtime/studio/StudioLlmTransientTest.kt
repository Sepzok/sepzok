package app.sepzok.runtime.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException
import java.net.ConnectException
import java.net.SocketTimeoutException

class StudioLlmTransientTest {
    @Test
    fun socketAbortMessageMatchesPosixAndReset() {
        assertTrue(StudioLlmTransient.isSocketAbortMessage("Software caused connection abort"))
        assertTrue(StudioLlmTransient.isSocketAbortMessage("Connection reset by peer"))
        assertTrue(StudioLlmTransient.isSocketAbortMessage("unexpected end of stream"))
        assertTrue(StudioLlmTransient.isSocketAbortMessage("net::ERR_CONNECTION_ABORTED"))
        assertFalse(StudioLlmTransient.isSocketAbortMessage("Aborted"))
        assertFalse(StudioLlmTransient.isSocketAbortMessage(null))
    }

    @Test
    fun ioExceptionAbortIsTransientUserAbortIsNot() {
        assertTrue(
            StudioLlmTransient.isTransient(IOException("Software caused connection abort")),
        )
        assertFalse(StudioLlmTransient.isTransient(StudioAgentAbortException()))
        assertFalse(StudioLlmTransient.isTransient(SocketTimeoutException("timeout")))
        assertFalse(StudioLlmTransient.isTransient(SocketTimeoutException("Read timed out")))
        assertTrue(
            StudioLlmTransient.isTransient(
                SocketTimeoutException(
                    "failed to connect to api.example.com/1.2.3.4 (port 443) after 30000ms",
                ),
            ),
        )
        assertTrue(StudioLlmTransient.isTransient(ConnectException("Failed to connect to /1.2.3.4:443")))
        assertFalse(
            StudioLlmTransient.isTransient(IllegalStateException("official_ai_timeout")),
        )
        assertFalse(
            StudioLlmTransient.isTransient(IllegalStateException("official_ai_payload_too_large")),
        )
    }

    @Test
    fun executeCallRetriesSocketAbortOnce() {
        val abort = IOException("Software caused connection abort")
        assertTrue(StudioLlmTransient.shouldRetryExecuteCall(abort, false, false, false))
        assertFalse(StudioLlmTransient.shouldRetryExecuteCall(abort, false, false, true))
        assertFalse(StudioLlmTransient.shouldRetryExecuteCall(abort, true, false, false))
        assertFalse(StudioLlmTransient.shouldRetryExecuteCall(abort, false, true, false))
        assertFalse(
            StudioLlmTransient.shouldRetryExecuteCall(SocketTimeoutException("read"), false, false, false),
        )
        assertFalse(
            StudioLlmTransient.shouldRetryExecuteCall(
                SocketTimeoutException("failed to connect to api.example.com after 30000ms"),
                false,
                false,
                false,
            ),
        )
    }

    @Test
    fun chatRetriesSocketAbortThenSucceeds() {
        var calls = 0
        val llm =
            object : StudioLlmClient {
                override fun chat(
                    messages: List<StudioLlmMessage>,
                    tools: Set<String>,
                    enableThinking: Boolean,
                    toolChoice: String,
                ): StudioLlmResponse {
                    calls += 1
                    if (calls == 1) throw IOException("Software caused connection abort")
                    return StudioLlmResponse("ok", emptyList(), "stop")
                }
            }
        val out =
            StudioAgentLoop.chatWithTransientRetry(
                llm = llm,
                messages = emptyList(),
                tools = emptySet(),
                enableThinking = false,
                toolChoice = "auto",
                locale = "zh-CN",
                turn = 1,
                aborted = { false },
                onEvent = null,
            )
        assertEquals(2, calls)
        assertEquals("ok", out.content)
    }

    @Test
    fun networkUserTextHasNoPosix() {
        assertFalse(StudioLlmTransient.networkUserText("zh-CN").contains("Software"))
        assertFalse(StudioLlmTransient.networkUserText("en").contains("Software"))
        assertEquals(4, StudioLlmTransient.LOOP_MAX_ATTEMPTS)
        assertEquals(2000L, StudioLlmTransient.backoffMs(1))
        assertEquals(6000L, StudioLlmTransient.backoffMs(2))
        assertEquals(12000L, StudioLlmTransient.backoffMs(3))
        assertEquals(12000L, StudioLlmTransient.backoffMs(99))
        assertTrue(StudioLlmTransient.backoffMs(1) != 800L)
    }
}
