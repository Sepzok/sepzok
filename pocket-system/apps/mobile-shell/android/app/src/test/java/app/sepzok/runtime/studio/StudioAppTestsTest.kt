package app.sepzok.runtime.studio

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioAppTestsTest {
    private fun workspace(
        files: MutableMap<String, String>,
        requireTests: String = "after_usable",
        startedUsable: Boolean = true,
        mutated: Boolean = true,
    ): StudioWorkspace {
        val ws =
            StudioWorkspace(
                files = files,
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("finish", "run_tests"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = requireTests,
                workspaceTag = "app",
            )
        ws.startedUsable = startedUsable
        ws.mutatedThisRun = mutated
        return ws
    }

    @Test
    fun thinUiTestRejectsExpectVisibleOnly() {
        val thin =
            workspace(
                mutableMapOf(
                    "index.html" to "<!doctype html><title>t</title>",
                    "tests/ui.js" to "pocketTest.run(async()=>{ pocketTest.expectVisible('#app'); });",
                ),
            )
        assertTrue(StudioAppTests.uiTestLacksMainPath(thin.file("tests/ui.js").orEmpty()))
        assertTrue(StudioAppTests.thinUiTestRejectMessage(thin)!!.contains("click / fill / expectText"))
        val walk =
            workspace(
                mutableMapOf(
                    "index.html" to "<!doctype html><title>t</title>",
                    "tests/ui.js" to "zaogetTest.run(async()=>{ zaogetTest.click('#go'); });",
                ),
            )
        assertNull(StudioAppTests.thinUiTestRejectMessage(walk))
    }

    @Test
    fun afterUsableBlocksMissingOrThinUiAndAllowsFirstVersion() {
        val usable =
            workspace(
                mutableMapOf("index.html" to "<!doctype html><title>t</title>"),
                startedUsable = true,
            )
        assertTrue(StudioAppTests.testsFinishReason(usable)!!.contains("tests/ui.js"))
        val first =
            workspace(
                mutableMapOf("index.html" to "<!doctype html><title>t</title>"),
                startedUsable = false,
            )
        assertNull(StudioAppTests.testsFinishReason(first))
        val thin =
            workspace(
                mutableMapOf(
                    "index.html" to "<!doctype html><title>t</title>",
                    "tests/ui.js" to "pocketTest.run(async()=>{ pocketTest.expectVisible('#app'); });",
                ),
            )
        assertTrue(StudioAppTests.testsFinishReason(thin)!!.contains("click / fill / expectText"))
        val ready =
            workspace(
                mutableMapOf(
                    "index.html" to "<!doctype html><title>t</title>",
                    "tests/ui.js" to "pocketTest.run(async()=>{ pocketTest.click('#go'); });",
                ),
            )
        ready.lastRunTestsOk = true
        ready.lastRunTestsSuite = "ui"
        assertNull(StudioAppTests.testsFinishReason(ready))
    }

    @Test
    fun interactHashIgnoresTestsDirectory() {
        val a =
            workspace(
                mutableMapOf(
                    "index.html" to "<main>a</main>",
                    "tests/ui.js" to "NO",
                ),
            )
        val b =
            workspace(
                mutableMapOf(
                    "index.html" to "<main>a</main>",
                    "tests/ui.js" to "CHANGED",
                ),
            )
        val c =
            workspace(
                mutableMapOf(
                    "index.html" to "<main>b</main>",
                    "tests/ui.js" to "NO",
                ),
            )
        assertEquals(StudioAppTests.interactHash(a), StudioAppTests.interactHash(b))
        assertNotEquals(StudioAppTests.interactHash(a), StudioAppTests.interactHash(c))
    }

    @Test
    fun formatRunTestsIsNotAOneLinePass() {
        val body =
            StudioAppTests.formatRunTests(
                ok = true,
                empty = false,
                unsupported = false,
                suite = "ui",
                message = "",
                results =
                    org.json.JSONArray().put(
                        JSONObject().put("ok", true).put("name", "home").put("detail", ""),
                    ),
                runtimeErrors = emptyList(),
                screenshotCount = 0,
                runCount = 1,
            )
        assertTrue(body.contains("应用测试通过"))
        assertTrue(body.contains("home"))
        assertFalse(body == "测试通过")
    }

    @Test
    fun parseDoneReadsPocketTestPayload() {
        val done =
            StudioAppTests.parseDonePayload(
                """{"type":"done","payload":{"ok":false,"results":[{"ok":false,"name":"missing","detail":"未找到"}]}}""",
            )
        assertEquals(false, done!!.optBoolean("ok"))
        assertEquals("missing", done.getJSONArray("results").getJSONObject(0).optString("name"))
    }

    @Test
    fun finishRejectsAfterUsableWithoutUiTests() {
        val ws =
            workspace(
                mutableMapOf("index.html" to "<!doctype html><title>t</title>"),
                requireTests = "after_usable",
                startedUsable = true,
            )
        ws.mutatedThisRun = true
        val blocked = StudioAgentTools.executeDataTool("finish", """{"summary":"done"}""", ws)
        assertTrue(blocked.isError)
        assertTrue(blocked.content.contains("tests/ui.js"))
        assertFalse(ws.finished)
    }

    @Test
    fun finishAllowsFirstVersionWithoutTests() {
        val ws =
            workspace(
                mutableMapOf("index.html" to "<!doctype html><title>t</title>"),
                requireTests = "after_usable",
                startedUsable = false,
            )
        ws.mutatedThisRun = true
        ws.lastPreviewCheckOk = true
        val ok = StudioAgentTools.executeDataTool("finish", """{"summary":"done"}""", ws)
        assertFalse(ok.isError)
        assertTrue(ws.finished)
    }

    @Test
    fun dispatchRunTestsRecordsOkThenFinish() {
        val ws =
            workspace(
                mutableMapOf(
                    "index.html" to "<!doctype html><div id=\"app\"><button id=\"go\">go</button></div>",
                    "tests/ui.js" to "pocketTest.run(async()=>{ pocketTest.click('#go'); });",
                ),
            )
        val ran =
            StudioAgentTools.dispatch(
                "run_tests",
                """{"suite":"ui"}""",
                ws,
                chromium = fakeChromium { _, _ ->
                    StudioToolResult("应用测试通过（suite=ui, capability=stub）\n✓ home")
                },
            )
        assertFalse(ran.isError)
        assertTrue(ws.lastRunTestsOk)
        assertEquals("ui", ws.lastRunTestsSuite)
        val done = StudioAgentTools.executeDataTool("finish", """{"summary":"done"}""", ws)
        assertFalse(done.isError)
        assertTrue(ws.finished)
    }

    @Test
    fun dispatchRunTestsThinKeepsFinishBlocked() {
        val ws =
            workspace(
                mutableMapOf(
                    "index.html" to "<!doctype html><title>t</title>",
                    "tests/ui.js" to "pocketTest.run(async()=>{ pocketTest.expectVisible('#app'); });",
                ),
            )
        val thin = StudioAppTests.thinUiTestRejectMessage(ws)!!
        val ran =
            StudioAgentTools.dispatch(
                "run_tests",
                "{}",
                ws,
                chromium = fakeChromium { _, _ -> StudioToolResult(thin, isError = true) },
            )
        assertTrue(ran.isError)
        assertFalse(ws.lastRunTestsOk)
        val blocked = StudioAgentTools.executeDataTool("finish", """{"summary":"done"}""", ws)
        assertTrue(blocked.isError)
        assertTrue(blocked.content.contains("click / fill / expectText"))
        assertFalse(ws.finished)
    }

    private fun fakeChromium(
        tests: (StudioWorkspace, String) -> StudioToolResult,
    ): StudioChromiumRunner {
        return object : StudioChromiumRunner {
            override fun interact(workspace: StudioWorkspace, arguments: String): StudioToolResult {
                return StudioToolResult("ok")
            }

            override fun runTests(workspace: StudioWorkspace, arguments: String): StudioToolResult {
                return tests(workspace, arguments)
            }

            override fun runModuleTool(
                name: String,
                arguments: String,
                workspace: StudioWorkspace,
            ): StudioToolResult {
                return StudioToolResult("unused")
            }
        }
    }
}
