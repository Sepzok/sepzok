package app.sepzok.runtime.llm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class LlmModelManifestTest {
    private fun shortContextId(): String =
        LlmModelManifest.ENTRIES.first { it.shortContext }.id

    @Test
    fun minicpmUsesPhoneNctxAndHtmlOutputCap() {
        val id = shortContextId()
        assertEquals(512, LlmModelManifest.nCtxFor(7999, id))
        assertEquals(1024, LlmModelManifest.nCtxFor(8000, id))
        assertEquals(1024, LlmModelManifest.nCtxFor(11999, id))
        assertEquals(4096, LlmModelManifest.nCtxFor(12000, id))
        assertEquals(4096, LlmModelManifest.nCtxFor(15141, id))
        assertEquals(512, LlmModelManifest.minicpmOutputCap(1024))
        assertEquals(2048, LlmModelManifest.minicpmOutputCap(4096))
        assertTrue(LlmModelManifest.minicpmOutputCap(1024) < 1024)
        assertTrue(LlmModelManifest.minicpmOutputCap(4096) < 4096)
        val pack = LlmModelManifest.find(id)
        assertTrue(pack != null)
        assertEquals(true, pack!!.skipPocketHost)
        assertEquals("text", pack.inferenceKind)
        assertEquals(false, LlmModelManifest.isToolModel(id))
    }

    @Test
    fun unknownIdUsesTheUserSlotContextRow() {
        val slot = LlmModelManifest.ENTRIES.first { it.userSlotContext }.id
        assertEquals(
            LlmModelManifest.nCtxFor(4000, slot),
            LlmModelManifest.nCtxFor(4000, "user-slot-abcdef12"),
        )
        assertEquals(
            LlmModelManifest.nCtxFor(9000, slot),
            LlmModelManifest.nCtxFor(9000, "user-slot-abcdef12"),
        )
    }

    @Test
    fun replyLengthComesFromTheCatalog() {
        val shortId = shortContextId()
        assertEquals(512 to 512, LlmModelManifest.replyTokens(shortId, 8000))
        assertEquals(256 to 512, LlmModelManifest.replyTokens("qwen35-08b", 0))
        val tool = LlmModelManifest.ENTRIES.first { it.inferenceKind == "tool" }
        assertEquals(64 to 256, LlmModelManifest.replyTokens(tool.id, 0))
        val slot = LlmModelManifest.ENTRIES.first { it.userSlotContext }.id
        assertEquals(
            LlmModelManifest.replyTokens(slot, 0),
            LlmModelManifest.replyTokens("user-slot-abcdef12", 0),
        )
    }

    @Test
    fun toolPackFollowsCatalogKind() {
        val tool = LlmModelManifest.ENTRIES.first { it.inferenceKind == "tool" }
        assertEquals(true, LlmModelManifest.isToolModel(tool.id))
        assertEquals(false, LlmModelManifest.isMinicpm(tool.id))
    }

    @Test
    fun loadGateRefusesMinicpmOnEmulatorRamAndAllowsSmol() {
        val id = shortContextId()
        assertEquals(
            "low_ram",
            LlmModelManifest.loadGateReason(1536, 800, id),
        )
        assertEquals(
            "low_avail",
            LlmModelManifest.loadGateReason(8000, 400, id),
        )
        assertEquals(
            null,
            LlmModelManifest.loadGateReason(8000, 2500, id),
        )
        assertEquals(
            null,
            LlmModelManifest.loadGateReason(1536, 400, "smollm-135m"),
        )
        assertEquals(512, LlmModelManifest.nBatchFor(4096))
        assertEquals(384, LlmModelManifest.nBatchFor(384))
        val smol = LlmModelManifest.find("smollm-135m")!!
        assertTrue(
            LlmModelManifest.loadNeedMb(256, smol.id, smol.sizeBytes) < 400,
        )
    }
}
