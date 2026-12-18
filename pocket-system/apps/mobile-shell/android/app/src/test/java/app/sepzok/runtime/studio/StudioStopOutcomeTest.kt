package app.sepzok.runtime.studio

import org.junit.Assert.assertEquals
import org.junit.Test

class StudioStopOutcomeTest {
    @Test
    fun stopWithUsablePreviewFinishesInsteadOfIncomplete() {
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("index.html" to "<!doctype html><title>t</title>"),
                entry = "index.html",
                name = "t",
                description = "",
                tools = emptySet(),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                locale = "zh-CN",
            )
        workspace.mutatedThisRun = true
        workspace.lastPreviewCheckOk = true
        StudioCreateReplayLab.setProductDocument(
            """
            {"format":"sepzap-studio-loop-fixture","id":"promo-s3-ledger","appId":"gate-app",
            "phases":{"plan":{"llm":[]}},"noTools":{"brief":{},"intent":{},"ideas":[]}}
            """.trimIndent(),
        )
        try {
            val stop = StudioErrorRepeat.message("zh-CN", "same")
            val outcome = StudioStopOutcome.resolve(workspace, stop, "zh-CN")
            assertEquals("finished", outcome.endReason)
            assertEquals("应用已通过检查，后续步骤重复失败，已停止继续修改。", outcome.summary)
        } finally {
            StudioCreateReplayLab.clear()
        }
    }
}