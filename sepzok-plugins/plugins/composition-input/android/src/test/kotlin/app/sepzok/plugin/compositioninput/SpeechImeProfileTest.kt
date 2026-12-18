package app.sepzok.plugin.compositioninput

import org.junit.Assert.assertEquals
import org.junit.Test

class SpeechImeProfileTest {
    @Test
    fun clampsAndStripsNewlines() {
        assertEquals("", SpeechImeProfile.sanitizeLabel(null, SpeechImeProfile.TITLE_MAX))
        assertEquals("店员听写", SpeechImeProfile.sanitizeLabel("  店员听写  ", 16))
        assertEquals("按住 点单", SpeechImeProfile.sanitizeLabel("按住\n点单", 16))
        assertEquals("一二三四五六七八九十123456", SpeechImeProfile.sanitizeLabel("一二三四五六七八九十1234567", 16))
    }
}
