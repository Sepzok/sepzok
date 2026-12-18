package app.sepzok.runtime.llm

import org.junit.Assert.assertEquals
import org.junit.Test

class LlmVisionImageTest {
    @Test
    fun keepsSmallImages() {
        assertEquals(Pair(320, 240), LlmVisionImage.targetSize(320, 240, 512))
    }

    @Test
    fun scalesLongEdgeToMax() {
        assertEquals(Pair(512, 288), LlmVisionImage.targetSize(1920, 1080, 512))
        assertEquals(Pair(288, 512), LlmVisionImage.targetSize(1080, 1920, 512))
    }

    @Test
    fun neverReturnsZero() {
        assertEquals(Pair(1, 1), LlmVisionImage.targetSize(0, 0, 512))
    }
}
