package app.sepzok.runtime.llm

import org.junit.Assert.assertEquals
import org.junit.Test

class LlmChatTargetTest {
    @Test
    fun explicitWantWins() {
        assertEquals(
            "qwen35-2b",
            LlmChatTarget.resolve(
                "qwen35-2b",
                "qwen35-08b",
                "qwen35-08b",
                listOf("qwen35-08b", "qwen35-2b"),
            ),
        )
    }

    @Test
    fun loadedWinsWhenWantBlank() {
        assertEquals(
            "qwen35-08b",
            LlmChatTarget.resolve(
                "",
                "qwen35-08b",
                "qwen35-2b",
                listOf("qwen35-08b", "qwen35-2b"),
            ),
        )
    }

    @Test
    fun lastLoadedWinsAfterUnload() {
        assertEquals(
            "qwen35-08b",
            LlmChatTarget.resolve(
                "  ",
                null,
                "qwen35-08b",
                listOf("qwen35-08b", "qwen35-2b"),
            ),
        )
    }

    @Test
    fun skipsLastLoadedWhenUninstalled() {
        assertEquals(
            "qwen35-2b",
            LlmChatTarget.resolve(
                "",
                null,
                "qwen35-08b",
                listOf("qwen35-2b"),
            ),
        )
    }

    @Test
    fun firstInstalledWhenNothingRemembered() {
        assertEquals(
            "qwen35-08b",
            LlmChatTarget.resolve("", null, null, listOf("qwen35-08b", "qwen35-2b")),
        )
    }

    @Test
    fun emptyWhenNothingInstalled() {
        assertEquals("", LlmChatTarget.resolve("", null, "gone", emptyList()))
    }

    @Test
    fun copiesModelToModelId() {
        val ids = LlmChatTarget.resolveModelIds("qwen35-08b", "", "qwen35-2b")
        assertEquals("qwen35-08b", ids.modelId)
        assertEquals("qwen35-08b", ids.model)
    }

    @Test
    fun fillsBlankModelFromConnectionDefault() {
        val ids = LlmChatTarget.resolveModelIds("", "", "qwen35-08b")
        assertEquals("qwen35-08b", ids.modelId)
        assertEquals("qwen35-08b", ids.model)
    }

    @Test
    fun mapsTierToDefaultInstalledPack() {
        assertEquals(
            "qwen35-08b",
            LlmChatTarget.resolveFromTier("standard", listOf("qwen35-08b", "qwen35-2b")),
        )
    }

    @Test
    fun mapsHighTierToAlternateWhenDefaultMissing() {
        assertEquals(
            "qwen35-4b",
            LlmChatTarget.resolveFromTier("high", listOf("qwen35-08b", "qwen35-4b")),
        )
        assertEquals(
            "qwen35-9b",
            LlmChatTarget.resolveFromTier("high", listOf("qwen35-08b", "qwen35-9b")),
        )
    }

    @Test
    fun emptyWhenTierPackMissing() {
        assertEquals("", LlmChatTarget.resolveFromTier("high", listOf("qwen35-08b")))
    }

    @Test
    fun unknownTierIsEmpty() {
        assertEquals(false, LlmChatTarget.isCapabilityTier("turbo"))
        assertEquals("", LlmChatTarget.resolveFromTier("turbo", listOf("qwen35-08b")))
    }

    @Test
    fun keepsExistingModelId() {
        val ids = LlmChatTarget.resolveModelIds("", "qwen35-2b", "qwen35-08b")
        assertEquals("qwen35-2b", ids.modelId)
        assertEquals("", ids.model)
    }
}
