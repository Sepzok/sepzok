package app.sepzok.runtime.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioAgentPreviewTest {
    @Test
    fun iframeOrRuntimeErrorIsNotOk() {
        val result =
            StudioAgentPreview.assemble(
                errors = listOf("Uncaught TypeError: boom"),
                srcdoc = "<iframe></iframe>",
            )
        assertFalse(result.ok)
        assertTrue(result.errors.isNotEmpty())
        assertTrue(result.unsupported != true)
    }

    @Test
    fun unsupportedIsNeverAPass() {
        val result =
            StudioAgentPreview.assemble(
                errors = emptyList(),
                unsupported = true,
                srcdoc = "",
            )
        assertFalse(result.ok)
        assertEquals(true, result.unsupported)
    }

    @Test
    fun srcdocInjectsErrorProbe() {
        val srcdoc =
            StudioAgentPreview.buildSrcdoc(
                "<!doctype html><html><head></head><body></body></html>",
            )
        assertTrue(srcdoc.contains("__sepzok-agent-helpers.js"))
        assertTrue(StudioAgentHarness.helpers().contains("noteError"))
        assertTrue(StudioAgentHarness.helpers().contains("addEventListener('error'"))
        assertTrue(StudioAgentHarness.helpers().contains("hookConsole('log')"))
    }

    @Test
    fun formatCheckIncludesConsoleLog() {
        val text =
            StudioAgentPreview.formatCheck(
                true,
                400,
                emptyList(),
                listOf("[log] hello from app"),
            )
        assertTrue(text.contains("hello from app"))
        assertTrue(text.contains("运行日志"))
        assertTrue(text.contains("预览通过"))
    }

    @Test
    fun checkPreviewReturnsConsoleLogFromRunner() {
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("index.html" to "<!doctype html><title>ok</title>"),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("check_preview"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
            )
        val result =
            StudioAgentTools.executeDataTool(
                "check_preview",
                "{}",
                workspace,
                preview =
                    object : StudioPreviewRunner {
                        override fun run(
                            workspace: StudioWorkspace,
                            entry: String,
                            waitMs: Int,
                        ): StudioPreviewResult =
                            StudioAgentPreview.assemble(
                                errors = emptyList(),
                                consoles = listOf("[log] hello from app"),
                            )
                    },
            )
        assertFalse(result.isError)
        assertTrue(result.content.contains("hello from app"))
        assertTrue(result.content.contains("运行日志"))
        assertTrue(workspace.lastPreviewCheckOk)
    }

    @Test
    fun checkPreviewFailsWhenLightAppInvokeDeclaredButMissing() {
        val workspace =
            StudioWorkspace(
                files =
                    mutableMapOf(
                        "index.html" to "<!doctype html><title>list</title><script src=\"./main.js\"></script>",
                        "main.js" to "document.body.textContent = \"list\";\n",
                        "styles.css" to "body{margin:0}",
                    ),
                entry = "index.html",
                name = "购物清单",
                description = "",
                tools = setOf("check_preview"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
            )
        workspace.requestedCapabilitiesJson =
            """[{"connectionId":"pkg:ledger.spend","capabilities":["write"],"optional":true}]"""
        workspace.createPlanJson =
            """{"goal":"购物清单","invokeActions":[{"connectionId":"pkg:ledger.spend","name":"write","label":"记一笔"}],"items":[{"id":"a","label":"调用记花销","status":"todo"}],"previewStatus":"todo","edition":1,"revision":1,"updatedAt":1}"""
        val okPreview =
            object : StudioPreviewRunner {
                override fun run(
                    workspace: StudioWorkspace,
                    entry: String,
                    waitMs: Int,
                ): StudioPreviewResult =
                    StudioAgentPreview.assemble(
                        errors = emptyList(),
                        consoles = emptyList(),
                    )
            }
        val blocked =
            StudioAgentTools.executeDataTool(
                "check_preview",
                "{}",
                workspace,
                preview = okPreview,
            )
        assertTrue(blocked.isError)
        assertTrue(blocked.content.contains("capability.invoke"))
        assertFalse(workspace.lastPreviewCheckOk)

        workspace.putFile(
            "main.js",
            """
            function push() {
              return sepzok.capability.invoke('pkg:ledger.spend', 'write', { arguments: {} }).catch(function (err) {
                if (err && err.code === 'not_installed') return null
                throw err
              })
            }
            """.trimIndent(),
        )
        val ok =
            StudioAgentTools.executeDataTool(
                "check_preview",
                "{}",
                workspace,
                preview = okPreview,
            )
        assertFalse(ok.content, ok.isError)
        assertTrue(workspace.lastPreviewCheckOk)
    }

    @Test
    fun checkPreviewTreatsUnsupportedAsError() {
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("index.html" to "<!doctype html><title>ok</title>"),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("check_preview"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
            )
        val result =
            StudioAgentTools.executeDataTool(
                "check_preview",
                "{}",
                workspace,
                preview =
                    object : StudioPreviewRunner {
                        override fun run(
                            workspace: StudioWorkspace,
                            entry: String,
                            waitMs: Int,
                        ): StudioPreviewResult =
                            StudioAgentPreview.assemble(
                                errors = emptyList(),
                                unsupported = true,
                            )
                    },
            )
        assertTrue(result.isError)
        assertFalse(workspace.lastPreviewCheckOk)
        assertTrue(workspace.lastPreviewUnsupported)
        assertFalse(result.content.contains("通过") && !result.isError)
    }

    @Test
    fun checkPreviewHasNoDefaultCountCap() {
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("index.html" to "<!doctype html><title>ok</title>"),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("check_preview"),
                maxCheckPreview = null,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
            )
        val preview =
            object : StudioPreviewRunner {
                override fun run(
                    workspace: StudioWorkspace,
                    entry: String,
                    waitMs: Int,
                ): StudioPreviewResult =
                    StudioAgentPreview.assemble(
                        errors = listOf("boom"),
                        srcdoc = "<p></p>",
                    )
            }
        for (i in 1..5) {
            val result =
                StudioAgentTools.executeDataTool(
                    "check_preview",
                    "{}",
                    workspace,
                    preview = preview,
                )
            assertTrue(result.isError)
            assertFalse(result.content.contains("已达上限"))
        }
        assertEquals(5, workspace.checkPreviewCount)
    }

    @Test
    fun checkPreviewHonorsExplicitCountCap() {
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("index.html" to "<!doctype html><title>ok</title>"),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("check_preview"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
            )
        val preview =
            object : StudioPreviewRunner {
                override fun run(
                    workspace: StudioWorkspace,
                    entry: String,
                    waitMs: Int,
                ): StudioPreviewResult =
                    StudioAgentPreview.assemble(
                        errors = listOf("boom"),
                        srcdoc = "<p></p>",
                    )
            }
        repeat(3) {
            val result =
                StudioAgentTools.executeDataTool(
                    "check_preview",
                    "{}",
                    workspace,
                    preview = preview,
                )
            assertTrue(result.isError)
            assertTrue(result.content.contains("预览未通过"))
            assertFalse(result.content.contains("已达上限"))
        }
        val capped =
            StudioAgentTools.executeDataTool(
                "check_preview",
                "{}",
                workspace,
                preview = preview,
            )
        assertTrue(capped.isError)
        assertTrue(capped.content.contains("已达上限"))
        assertEquals(3, workspace.checkPreviewCount)
    }

    @Test
    fun checkPreviewRejectsEmptyStarterEvenWhenIframeIsClean() {
        val workspace =
            StudioWorkspace(
                files =
                    mutableMapOf(
                        "index.html" to
                            """<main id="app" data-pocket-empty-starter="1"><h1>x</h1><p>hint</p></main>""",
                    ),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("check_preview"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
            )
        val result =
            StudioAgentTools.executeDataTool(
                "check_preview",
                "{}",
                workspace,
                preview =
                    object : StudioPreviewRunner {
                        override fun run(
                            workspace: StudioWorkspace,
                            entry: String,
                            waitMs: Int,
                        ): StudioPreviewResult =
                            StudioAgentPreview.assemble(errors = emptyList(), srcdoc = "<p></p>")
                    },
            )
        assertTrue(result.isError)
        assertTrue(result.content.contains("空白起始页"))
        assertFalse(workspace.lastPreviewCheckOk)
        assertEquals(1, workspace.checkPreviewCount)
    }
}
