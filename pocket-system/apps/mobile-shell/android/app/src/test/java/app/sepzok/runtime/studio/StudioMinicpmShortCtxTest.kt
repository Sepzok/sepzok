package app.sepzok.runtime.studio

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioMinicpmShortCtxTest {
    @Test
    fun resolveIgnoresOtherPacksEvenWhenFlagsAreOn() {
        val loop =
            JSONObject()
                .put(
                    "shortCtx",
                    JSONObject()
                        .put("fitBudgetToNctx", true)
                        .put("capToolReceipts", true)
                        .put("pairTrimHistory", true)
                        .put("compactOnPressure", true)
                        .put("discloseToolsByTurn", true),
                )
        assertNull(StudioMinicpmShortCtx.resolve("official.page", loop))
        assertNull(StudioMinicpmShortCtx.resolve("official.app", loop))
        assertNull(StudioMinicpmShortCtx.resolve(StudioLoopDecide.STANDALONE_PACK_ID, loop))
        assertNull(StudioMinicpmShortCtx.resolve(StudioLoopDecide.LEGACY_STANDALONE_PACK_ID, loop))
        assertNull(StudioMinicpmShortCtx.resolve("community.mini", loop))
    }

    @Test
    fun resolveDefaultsAllOnForOfficialSuite() {
        val flags = StudioMinicpmShortCtx.resolve(StudioLoopDecide.SUITE_PACK_ID, JSONObject())
        assertEquals(true, flags?.fitBudgetToNctx)
        assertEquals(true, flags?.capToolReceipts)
        assertEquals(true, flags?.pairTrimHistory)
        assertEquals(true, flags?.compactOnPressure)
        assertEquals(true, flags?.discloseToolsByTurn)
        val legacy = StudioMinicpmShortCtx.resolve(StudioLoopDecide.LEGACY_SUITE_PACK_ID, JSONObject())
        assertEquals(true, legacy?.fitBudgetToNctx)
    }

    @Test
    fun resolveHonorsEachSwitch() {
        val loop =
            JSONObject()
                .put(
                    "shortCtx",
                    JSONObject()
                        .put("fitBudgetToNctx", false)
                        .put("capToolReceipts", true)
                        .put("pairTrimHistory", false)
                        .put("compactOnPressure", true)
                        .put("discloseToolsByTurn", false),
                )
        val flags = StudioMinicpmShortCtx.resolve(StudioLoopDecide.SUITE_PACK_ID, loop)!!
        assertFalse(flags.fitBudgetToNctx)
        assertTrue(flags.capToolReceipts)
        assertFalse(flags.pairTrimHistory)
        assertTrue(flags.compactOnPressure)
        assertFalse(flags.discloseToolsByTurn)
    }

    @Test
    fun fitCharBudgetUsesNctxMinusReserve() {
        assertEquals(480, StudioMinicpmShortCtx.fitCharBudget(1024))
        assertEquals(2016, StudioMinicpmShortCtx.fitCharBudget(4096))
        assertEquals(400, StudioMinicpmShortCtx.fitCharBudget(512))
    }

    @Test
    fun capToolReceiptHardCapsAt200() {
        val long = "预览".repeat(200)
        val capped = StudioMinicpmShortCtx.capToolReceipt(long)
        assertTrue(capped.length <= StudioMinicpmShortCtx.TOOL_RECEIPT_MAX_CHARS)
        assertTrue(capped.endsWith("…"))
        assertEquals("短", StudioMinicpmShortCtx.capToolReceipt("短"))
    }

    @Test
    fun discloseHidesAskAndFinishUntilPreview() {
        assertFalse(StudioMinicpmShortCtx.isDisclosed("ask_user", false))
        assertFalse(StudioMinicpmShortCtx.isDisclosed("finish", false))
        assertTrue(StudioMinicpmShortCtx.isDisclosed("write_file", false))
        assertTrue(StudioMinicpmShortCtx.isDisclosed("ask_user", true))
        assertTrue(StudioMinicpmShortCtx.isDisclosed("finish", true))
    }

    @Test
    fun pressureFoldUses075OnlyWhenAsked() {
        val hard = 4_000
        val layers = StudioAgentCompact.ContextLayers(3, 0, 3_200)
        assertFalse(StudioAgentCompact.shouldFoldConversation(layers, hard))
        assertTrue(
            StudioAgentCompact.shouldFoldConversation(
                layers,
                hard,
                StudioMinicpmShortCtx.PRESSURE_RATIO,
            ),
        )
    }

    @Test
    fun hasOpenWriteFileSeesUnansweredWrite() {
        val messages =
            listOf(
                StudioLlmMessage("system", "sys"),
                StudioLlmMessage("user", "做页"),
                StudioLlmMessage(
                    "assistant",
                    null,
                    toolCalls =
                        listOf(
                            StudioToolCallJson("w1", "write_file", "{\"path\":\"index.html\"}"),
                        ),
                ),
            )
        assertTrue(StudioMinicpmShortCtx.hasOpenWriteFile(messages))
        val closed = messages + StudioLlmMessage("tool", "ok", toolCallId = "w1")
        assertFalse(StudioMinicpmShortCtx.hasOpenWriteFile(closed))
    }
}
