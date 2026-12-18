package app.sepzok.runtime.speech

import org.junit.Assert.assertEquals
import org.junit.Test

class SpeechAsrTextTest {
    @Test
    fun sanitizeDropsCaptionsAndKeepsReplies() {
        assertEquals("", SpeechAsrText.sanitize("谢谢观看"))
        assertEquals("", SpeechAsrText.sanitize("Thanks for watching!"))
        assertEquals("", SpeechAsrText.sanitize("字幕志愿者 杨超越"))
        assertEquals("", SpeechAsrText.sanitize("（音乐）"))
        assertEquals("", SpeechAsrText.sanitize("<|zh|>"))
        assertEquals("谢谢", SpeechAsrText.sanitize("谢谢"))
        assertEquals("嗯", SpeechAsrText.sanitize("嗯"))
        assertEquals("提醒我买菜", SpeechAsrText.sanitize("提醒我买菜"))
        assertEquals("Thank you", SpeechAsrText.sanitize("Thank you"))
        assertEquals("subscribe", SpeechAsrText.sanitize("subscribe"))
    }
}
