package app.sepzok.plugin.compositioninput

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SpeechImePacksTest {
    @Test
    fun neverPicksCloudOrEmpty() {
        val first = SpeechImePacks.CANDIDATES[0]
        assertNull(SpeechImePacks.pick(emptyList(), first))
        assertNull(SpeechImePacks.pick(listOf("speech-asr"), "speech-asr"))
        assertEquals(first, SpeechImePacks.pick(listOf("speech-asr", first), "speech-asr"))
    }

    @Test
    fun prefersInstalledPreferredThenCatalogOrder() {
        assertTrue(SpeechImePacks.CANDIDATES.size >= 2)
        val first = SpeechImePacks.CANDIDATES[0]
        val second = SpeechImePacks.CANDIDATES[1]
        assertEquals(second, SpeechImePacks.pick(listOf(first, second), second))
        assertEquals(first, SpeechImePacks.pick(SpeechImePacks.CANDIDATES, ""))
        assertEquals(second, SpeechImePacks.pick(SpeechImePacks.CANDIDATES.drop(1), null))
    }
}
