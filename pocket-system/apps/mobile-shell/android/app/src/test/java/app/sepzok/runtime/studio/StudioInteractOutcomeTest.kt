package app.sepzok.runtime.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioInteractOutcomeTest {
    @Test
    fun screenshotWithoutPixelsIsError() {
        val result =
            StudioInteractOutcome.assemble(
                action = "screenshot",
                jsPayload = null,
                dataUrl = null,
                pageOk = true,
                pageErrors = emptyList(),
            )
        assertTrue(result.isError)
        assertTrue(result.images.isEmpty())
        assertFalse(result.content.contains("snapshot ok"))
    }

    @Test
    fun screenshotAttachesDataUrl() {
        val url = "data:image/jpeg;base64," + "AA=="
        val result =
            StudioInteractOutcome.assemble(
                action = "screenshot",
                jsPayload = """{"dataUrl":"$url"}""",
                dataUrl = url,
                pageOk = true,
                pageErrors = emptyList(),
            )
        assertFalse(result.isError)
        assertEquals(listOf(url), result.images)
        assertEquals("已截图。", result.content)
    }

    @Test
    fun snapshotUsesNodeJsonNotPlaceholder() {
        val json = """{"title":"Home","nodes":[{"tag":"BUTTON","text":"开始","id":"go"}]}"""
        val result =
            StudioInteractOutcome.assemble(
                action = "snapshot",
                jsPayload = json,
                dataUrl = null,
                pageOk = true,
                pageErrors = emptyList(),
            )
        assertFalse(result.isError)
        assertTrue(result.content.contains("开始"))
        assertFalse(result.content.contains("snapshot ok"))
        assertTrue(result.images.isEmpty())
    }

    @Test
    fun snapshotWithoutPayloadIsError() {
        val result =
            StudioInteractOutcome.assemble(
                action = "snapshot",
                jsPayload = null,
                dataUrl = null,
                pageOk = true,
                pageErrors = emptyList(),
            )
        assertTrue(result.isError)
        assertFalse(result.content.contains("snapshot ok"))
    }

    @Test
    fun unquoteEvaluateUnwrapsJsString() {
        val inner = """{"title":"t"}"""
        val quoted = org.json.JSONObject.quote(inner)
        assertEquals(inner, StudioInteractOutcome.unquoteEvaluate(quoted))
    }

    @Test
    fun clipRejectsOversizedDataUrl() {
        val huge = "data:image/jpeg;base64," + "A".repeat(8 * 1024 * 1024)
        assertEquals(null, StudioInteractOutcome.clipDataUrl(huge))
    }

    @Test
    fun snapshotAppendsConsoleLogs() {
        val json = """{"title":"Home","nodes":[{"tag":"BUTTON","text":"开始","id":"go"}]}"""
        val result =
            StudioInteractOutcome.assemble(
                action = "snapshot",
                jsPayload = json,
                dataUrl = null,
                pageOk = true,
                pageErrors = emptyList(),
                logs = listOf("[log] hello from app"),
            )
        assertFalse(result.isError)
        assertTrue(result.content.contains("开始"))
        assertTrue(result.content.contains("hello from app"))
        assertTrue(result.content.contains("运行日志"))
    }

    @Test
    fun staleRefAfterRebuildMatchesWeb() {
        assertTrue(StudioInteractOutcome.staleRefAfterRebuild(true, "click", "e3"))
        assertTrue(StudioInteractOutcome.staleRefAfterRebuild(true, "fill", "e3"))
        assertTrue(StudioInteractOutcome.staleRefAfterRebuild(true, "wait", "e3"))
        assertFalse(StudioInteractOutcome.staleRefAfterRebuild(true, "snapshot", "e3"))
        assertFalse(StudioInteractOutcome.staleRefAfterRebuild(true, "screenshot", "e3"))
        assertFalse(StudioInteractOutcome.staleRefAfterRebuild(false, "click", "e3"))
        assertFalse(StudioInteractOutcome.staleRefAfterRebuild(true, "click", null))
        assertFalse(StudioInteractOutcome.staleRefAfterRebuild(true, "click", ""))
        assertTrue(StudioInteractOutcome.staleRefAfterRebuild(true, "click", "  "))
    }

    @Test
    fun assembleStaleRefIncludesHintAndSnapshot() {
        val result =
            StudioInteractOutcome.assembleStaleRef(
                snapshot = """{"title":"Home","nodes":[{"ref":"e1"}]}""",
                logs = listOf("[log] ready"),
            )
        assertTrue(result.isError)
        assertTrue(result.content.contains("已按最新内容重新查看预览。"))
        assertTrue(result.content.contains(StudioInteractOutcome.STALE_REF_HINT))
        assertTrue(result.content.contains("e1"))
        assertTrue(result.content.contains("ready"))
        assertTrue(result.images.isEmpty())
    }

    @Test
    fun assembleStaleRefEmptySnapshotUsesPlaceholder() {
        val result = StudioInteractOutcome.assembleStaleRef(snapshot = "")
        assertTrue(result.isError)
        assertTrue(result.content.contains("(empty)"))
    }
}
