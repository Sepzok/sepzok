package app.sepzok.runtime.llm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LlmChatPromptTest {
    @Test
    fun qwenPrefillsEmptyThinkWhenNotThinking() {
        val prompt =
            LlmChatPrompt.format(
                listOf(LlmChatMessage("user", "图里有什么")),
                noThink = true,
                emptyThinkPrefill = true,
            )
        assertFalse(prompt.contains("/no_think"))
        assertTrue(prompt.contains("<|im_start|>user\n图里有什么\n"))
        assertTrue(prompt.contains("<|im_start|>assistant\n<think>\n\n</think>\n"))
        assertFalse(prompt.endsWith("<|im_start|>assistant\n"))
    }

    @Test
    fun qwenStripsLeftoverNoThinkFromUserText() {
        val prompt =
            LlmChatPrompt.format(
                listOf(LlmChatMessage("user", "图里有什么 /no_think")),
                noThink = true,
                emptyThinkPrefill = true,
            )
        assertFalse(prompt.contains("/no_think"))
        assertTrue(prompt.contains("<|im_start|>user\n图里有什么\n"))
    }

    @Test
    fun thinkingKeepsOpenAssistantTurn() {
        val prompt =
            LlmChatPrompt.format(
                listOf(LlmChatMessage("user", "慢慢想")),
                noThink = false,
                emptyThinkPrefill = true,
            )
        assertFalse(prompt.contains("/no_think"))
        assertTrue(prompt.endsWith("<|im_start|>assistant\n"))
        assertFalse(prompt.contains("<think>\n\n</think>"))
    }

    @Test
    fun smollmDoesNotPrefillThink() {
        assertFalse(LlmChatPrompt.usesEmptyThinkPrefill("smollm-135m"))
        assertTrue(LlmChatPrompt.usesEmptyThinkPrefill("qwen35-08b"))
        assertTrue(LlmChatPrompt.usesEmptyThinkPrefill("minicpm5-2b"))
        val prompt =
            LlmChatPrompt.format(
                listOf(LlmChatMessage("user", "hi")),
                noThink = true,
                emptyThinkPrefill = false,
            )
        assertTrue(prompt.contains("hi /no_think"))
        assertTrue(prompt.endsWith("<|im_start|>assistant\n"))
    }

    @Test
    fun visionInsertsMediaMarkerWithoutNoThinkOnQwen() {
        val prompt =
            LlmChatPrompt.format(
                listOf(LlmChatMessage("user", "看图", listOf(byteArrayOf(1)))),
                noThink = true,
                emptyThinkPrefill = true,
            )
        assertTrue(prompt.contains("${LlmChatPrompt.MEDIA_MARKER}\n看图\n"))
        assertFalse(prompt.contains("/no_think"))
    }

    @Test
    fun stripControlMarksRemovesLeakedNoThink() {
        assertEquals("请打开设置。", LlmChatPrompt.stripControlMarks("请打开设置。/no_think"))
        assertEquals("Nice day.", LlmChatPrompt.stripControlMarks("Nice day. / no-think"))
        assertEquals("打开笔记。", LlmChatPrompt.stripControlMarks("打开笔记。／no_think"))
        assertEquals("Hello.", LlmChatPrompt.stripControlMarks("Hello.\nno_think"))
        assertEquals("请打开设置。", LlmChatPrompt.stripControlMarks("请打开设置。no_think"))
        assertEquals("Nice day.", LlmChatPrompt.stripControlMarks("no_think Nice day."))
        assertEquals("打开笔记。", LlmChatPrompt.stripControlMarks("打开笔记。 no-think"))
    }
}
