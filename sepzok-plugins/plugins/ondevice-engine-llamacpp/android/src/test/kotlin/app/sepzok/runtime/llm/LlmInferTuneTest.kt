package app.sepzok.runtime.llm

import org.junit.Assert.assertEquals
import org.junit.Test

class LlmInferTuneTest {
    @Test
    fun leavesTwoCoresAndCapsAtSix() {
        assertEquals(2, LlmInferTune.threadCount(1))
        assertEquals(4, LlmInferTune.threadCount(4))
        assertEquals(6, LlmInferTune.threadCount(8))
        assertEquals(6, LlmInferTune.threadCount(12))
    }
}
