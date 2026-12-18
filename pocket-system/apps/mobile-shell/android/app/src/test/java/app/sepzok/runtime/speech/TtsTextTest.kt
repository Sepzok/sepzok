package app.sepzok.runtime.speech

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class TtsTextTest {
    @Test
    fun shortTextStaysOneChunk() {
        assertEquals(listOf("你好世界"), TtsText.split("  你好世界  "))
    }

    @Test
    fun emptyTextIsEmpty() {
        assertEquals(emptyList<String>(), TtsText.split("   "))
    }

    @Test
    fun splitsOnChineseSentenceBreaks() {
        val text = "第一句。第二句！第三句？第四句。"
        val parts = TtsText.split(text, maxChars = 4)
        assertEquals(listOf("第一句。", "第二句！", "第三句？", "第四句。"), parts)
    }

    @Test
    fun packsShortSentencesUntilLimit() {
        val text = "啊。哦。嗯。"
        val parts = TtsText.split(text, maxChars = 4)
        assertEquals(listOf("啊。哦。", "嗯。"), parts)
    }

    @Test
    fun hardWrapsOversizedSentence() {
        val text = "甲".repeat(10)
        val parts = TtsText.split(text, maxChars = 4)
        assertEquals(listOf("甲甲甲甲", "甲甲甲甲", "甲甲"), parts)
    }

    @Test
    fun defaultChunkKeepsTwoThousandCharsUnderTenPieces() {
        val text = "这是一句日常朗读。" .repeat(80)
        assertTrue(text.length > TtsText.CHUNK_CHARS)
        assertTrue(text.length <= TtsText.MAX_CHARS)
        val parts = TtsText.split(text)
        assertTrue(parts.size in 2..10)
        assertEquals(text.replace(" ", ""), parts.joinToString("").replace(" ", ""))
    }
}
