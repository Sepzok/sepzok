package app.sepzok.runtime.gateway

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class HttpInvokerSseTest {
    @Test
    fun jsonNullContentDuringThinkingIsNotEmitted() {
        val thinking =
            HttpInvoker.parseOpenAiSseDataLine(
                """data: {"choices":[{"delta":{"content":null,"reasoning_content":"先"}}]}""",
            )
        assertNull(thinking.first)
        assertNull(thinking.second)

        val text =
            HttpInvoker.parseOpenAiSseDataLine(
                """data: {"choices":[{"delta":{"content":"好","reasoning_content":null}}]}""",
            )
        assertEquals("delta", text.first)
        assertEquals("好", text.second)
    }
}
