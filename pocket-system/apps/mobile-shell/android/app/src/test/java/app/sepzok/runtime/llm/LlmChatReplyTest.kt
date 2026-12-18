package app.sepzok.runtime.llm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class LlmChatReplyTest {
    @Test
    fun requireNonEmptyKeepsText() {
        assertEquals("ok", LlmChatReply.requireNonEmpty("ok"))
    }

    @Test
    fun requireNonEmptyRejectsBlank() {
        val err =
            assertThrows(LlmOnDeviceException::class.java) {
                LlmChatReply.requireNonEmpty("  ")
            }
        assertEquals(LlmChatReply.CODE_EMPTY, err.code)
        assertEquals(LlmChatReply.HEADLINE_EMPTY, err.message)
    }

    @Test
    fun fromNativeEmptyMapsPromptTooLong() {
        val err = LlmChatReply.fromNativeEmpty("prompt_too_long tokens=900 n_ctx=1024")
        assertEquals(400, err.status)
        assertEquals(LlmChatReply.CODE_TOO_LONG, err.code)
        assertEquals(LlmChatReply.HEADLINE_TOO_LONG, err.message)
    }

    @Test
    fun fromNativeEmptyMapsDecode() {
        val err = LlmChatReply.fromNativeEmpty("decode tokens=600 pos=0 n_batch=512")
        assertEquals(400, err.status)
        assertEquals(LlmChatReply.CODE_DECODE, err.code)
        assertEquals(LlmChatReply.HEADLINE_DECODE, err.message)
    }

    @Test
    fun fromNativeEmptyDoesNotCollapsePromptTooLongToEmptyReply() {
        val err = LlmChatReply.fromNativeEmpty("prompt_too_long tokens=1100 n_ctx=1024")
        assertEquals(LlmChatReply.CODE_TOO_LONG, err.code)
        assertTrue(err.code != LlmChatReply.CODE_EMPTY)
    }
}
