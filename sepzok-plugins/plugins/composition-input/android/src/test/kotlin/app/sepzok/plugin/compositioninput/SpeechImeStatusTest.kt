package app.sepzok.plugin.compositioninput

import org.junit.Assert.assertTrue
import org.junit.Test

class SpeechImeStatusTest {
    @Test
    fun badPacksEnvelopeDoesNotThrow() {
        assertTrue(SpeechImeStatus.parseInstalledAsrPackIds("").isEmpty())
        assertTrue(SpeechImeStatus.parseInstalledAsrPackIds("not-json").isEmpty())
        assertTrue(SpeechImeStatus.parseInstalledAsrPackIds("{").isEmpty())
    }
}
