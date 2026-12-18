package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioAgentToolsTest {
    @Test
    fun readFileAcceptsFileAliasUsedOnEmulator() {
        val workspace = fileWorkspace()
        val cases =
            listOf(
                """{"file":"index.html"}""" to "index.html",
                """{"file":"main.js"}""" to "main.js",
                """{"file":"styles.css"}""" to "styles.css",
                """{"filename":"index.html"}""" to "index.html",
                """{"filepath":"main.js"}""" to "main.js",
                """{"file_path":"styles.css"}""" to "styles.css",
                """{"arguments":{"path":"index.html"}}""" to "index.html",
                "\"index.html\"" to "index.html",
                "index.html" to "index.html",
            )
        for ((payload, expected) in cases) {
            val result = StudioAgentTools.executeDataTool("read_file", payload, workspace)
            assertTrue("should read $payload: ${result.content}", !result.isError)
            assertTrue(
                "expected $expected in ${result.content}",
                result.content.contains("// 文件 $expected"),
            )
            assertTrue(workspace.readPaths.contains(expected))
        }
    }

    @Test
    fun readFileEmptyPathGivesRecoverableHint() {
        val workspace = fileWorkspace()
        for (payload in listOf("{}", """{"path":""}""", """{"path":"   "}""", """{"name":"index.html"}""")) {
            val result = StudioAgentTools.executeDataTool("read_file", payload, workspace)
            assertTrue(result.isError)
            assertTrue(result.content.contains("空路径") || result.content.contains("path 不能为空"))
            assertTrue(!Regex("非法路径：\\s*$").containsMatchIn(result.content))
        }
        assertTrue(workspace.readPaths.isEmpty())
    }

    @Test
    fun cleanPathStillRejectsTraversal() {
        try {
            StudioAgentTools.cleanPath("../secret")
            throw AssertionError("expected traversal to fail")
        } catch (e: IllegalArgumentException) {
            assertTrue(e.message!!.contains("非法路径：../secret"))
        }
        assertEquals("index.html", StudioAgentTools.cleanPath("./index.html"))
    }

    @Test
    fun writeAndEditAcceptFileAlias() {
        val workspace = fileWorkspace()
        val written =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"file":"notes.js","content":"const n = 1\n"}""",
                workspace,
            )
        assertTrue(!written.isError)
        assertTrue(written.content.contains("已写入 notes.js"))
        assertTrue(written.content.contains("1|const n = 1"))
        assertFalse(written.content.contains("不要传 chars"))
        assertFalse(written.content.contains("\"chars\":"))
        assertEquals("const n = 1\n", workspace.files["notes.js"])

        StudioAgentTools.executeDataTool("read_file", """{"filename":"index.html"}""", workspace)
        val edited =
            StudioAgentTools.executeDataTool(
                "edit_file",
                """{"file":"index.html","old_text":"ok","new_text":"yes"}""",
                workspace,
            )
        assertTrue(edited.content, !edited.isError)
        assertTrue(workspace.files["index.html"]!!.contains("yes"))
    }

    @Test
    fun showDiffPrintsRemovedAndAddedLines() {
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("main.js" to "const n = 1\n"),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("read_file", "edit_file", "show_diff"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
            )
        StudioAgentTools.executeDataTool("read_file", """{"path":"main.js"}""", workspace)
        val edited =
            StudioAgentTools.executeDataTool(
                "edit_file",
                """{"path":"main.js","old_text":"const n = 1","new_text":"const n = 2"}""",
                workspace,
            )
        assertTrue(edited.content, !edited.isError)
        val diff = StudioAgentTools.executeDataTool("show_diff", "{}", workspace)
        assertTrue(diff.content, diff.content.contains("--- main.js"))
        assertTrue(diff.content, diff.content.contains("- const n = 1"))
        assertTrue(diff.content, diff.content.contains("+ const n = 2"))
    }

    @Test
    fun writeHtmlRejectsDroppingIdsStillReferenced() {
        val workspace =
            StudioWorkspace(
                files =
                    mutableMapOf(
                        "index.html" to "<button id=\"btnPlay\">播放</button><div id=\"ideaStrip\"></div>",
                        "main.js" to "byId('ideaStrip').onclick = open\nbyId('btnPlay').onclick = play\n",
                        "tests/ui.js" to "await page.click('#ideaStrip')\n",
                    ),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("read_file", "write_file", "edit_file"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
            )
        StudioAgentTools.executeDataTool("read_file", """{"path":"index.html"}""", workspace)
        val html =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"index.html","content":"<button id=\"btnPlay\">播放</button>"}""",
                workspace,
            )
        assertTrue(html.isError)
        assertTrue(html.content.contains("ideaStrip"))
        assertTrue(html.content.contains("先改 JS"))
        assertTrue(workspace.files["index.html"]!!.contains("ideaStrip"))
    }

    @Test
    fun writeJsAllowsIdsNotYetInHtml() {
        val workspace =
            StudioWorkspace(
                files =
                    mutableMapOf(
                        "index.html" to "<div id=\"app\"></div>",
                        "main.js" to "window.__main = 1\n",
                        "tests/ui.js" to "await page.click('#toast')\n",
                    ),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("read_file", "write_file", "edit_file"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
            )
        StudioAgentTools.executeDataTool("read_file", """{"path":"main.js"}""", workspace)
        val js =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"main.js","content":"byId('addBtn')\nbyId('amount')\nbyId('voiceBtn')\n"}""",
                workspace,
            )
        assertTrue(js.content, !js.isError)
        assertTrue(js.content.contains("页面上还没有"))
        assertTrue(js.content.contains("addBtn"))
        assertTrue(js.content.contains("toast"))
        assertTrue(workspace.files["main.js"]!!.contains("addBtn"))
        assertTrue(workspace.files["index.html"]!!.contains("id=\"app\""))
    }

    @Test
    fun writeFileAcceptsIndustryBodyKeys() {
        val workspace = emptyAppWorkspace()
        val contents =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"a.js","contents":"var a = 1\n"}""",
                workspace,
            )
        val content =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"b.js","content":"var b = 1\n"}""",
                workspace,
            )
        val text =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"c.js","text":"var c = 1\n"}""",
                workspace,
            )
        assertTrue(contents.content, !contents.isError)
        assertTrue(content.content, !content.isError)
        assertTrue(text.content, !text.isError)
        assertTrue(contents.content.contains("已写入 a.js"))
        assertTrue(contents.content.contains("1|var a = 1"))
        assertFalse(contents.content.contains("不要传 chars"))
        assertEquals("var a = 1\n", workspace.files["a.js"])
        assertEquals("var b = 1\n", workspace.files["b.js"])
        assertEquals("var c = 1\n", workspace.files["c.js"])
    }

    @Test
    fun wireArgumentsOnWriteEditSuccessAndErrors() {
        assertEquals(
            """{"path":"a.js"}""",
            StudioFileToolShape.wireArguments("write_file", """{"path":"a.js"}""", true),
        )
        assertEquals(
            """{"path":"a.js"}""",
            StudioFileToolShape.wireArguments("edit_file", """{"path":"a.js"}""", true),
        )
        assertEquals(
            """{"path":"a.js","contents":"<p>ok</p>"}""",
            StudioFileToolShape.wireArguments(
                "write_file",
                """{"path":"a.js","contents":"<p>ok</p>"}""",
                false,
            ),
        )
        assertNull(StudioFileToolShape.wireArguments("read_file", """{"path":"a.js"}""", true))
        assertNull(StudioFileToolShape.wireArguments("read_file", """{"path":"a.js"}""", false))
        val huge = """{"path":"a.js","contents":"${"x".repeat(StudioFileToolShape.WIRE_ARGS_MAX + 20)}"}"""
        val clipped = StudioFileToolShape.wireArguments("write_file", huge, false)
        assertNotNull(clipped)
        assertTrue(clipped!!.length < huge.length)
        assertTrue(clipped.endsWith("chars]"))
        assertTrue(clipped.contains(huge.length.toString()))
        val pieces =
            listOf(
                StudioHttpArgPiece("string", """{"path":"a.js"}"""),
                StudioHttpArgPiece("object", """{"path":"a.js","contents":"x"}"""),
            )
        val http = StudioFileToolShape.httpArgPieces("write_file", pieces, true)
        assertNotNull(http)
        assertEquals(2, http!!.length())
        assertEquals("object", http.getJSONObject(1).getString("kind"))
        val ok = StudioFileToolShape.httpArgPieces("write_file", pieces, false)
        assertNotNull(ok)
        assertEquals(2, ok!!.length())
        assertEquals("object", ok.getJSONObject(1).getString("kind"))
        assertNull(StudioFileToolShape.httpArgPieces("read_file", pieces, true))
        assertNull(StudioFileToolShape.httpArgPieces("read_file", pieces, false))
    }

    @Test
    fun editFileMissIncludesNearbySnippet() {
        val workspace = fileWorkspace()
        workspace.readPaths.add("index.html")
        workspace.putFile("index.html", "<main id=\"app\">\n<p>hello</p>\n</main>\n")
        val result =
            StudioAgentTools.executeDataTool(
                "edit_file",
                """{"path":"index.html","old_string":"no-such-text","new_string":"x"}""",
                workspace,
            )
        assertTrue(result.isError)
        assertTrue(result.content.contains("附近内容"))
        assertTrue(result.content.contains("hello") || result.content.contains("<main"))
    }

    @Test
    fun editFileOnPrefabStarterSteersToWriteFile() {
        val workspace = fileWorkspace()
        workspace.putFile(
            "main.js",
            "const el = document.getElementById('app');\nconsole.log('Sepzok app ready', el);",
        )
        workspace.readPaths.add("main.js")
        val result =
            StudioAgentTools.executeDataTool(
                "edit_file",
                """{"path":"main.js","old_string":"const el = document.getElementById('app');","new_string":"function boot() {}"}""",
                workspace,
            )
        assertTrue(result.isError)
        assertTrue(result.content.contains("write_file"))
        assertTrue(result.content.contains("空白起始"))
    }

    @Test
    fun editFileMissWithPairDoesNotCountAsEmptyWrite() {
        assertNull(
            StudioFileToolShape.emptyWriteStreakKind(
                "edit_file",
                """{"path":"index.html","old_string":"ok","new_string":"x"}""",
            ),
        )
        assertEquals(
            "compressed_stub",
            StudioFileToolShape.emptyWriteStreakKind(
                "edit_file",
                """{"path":"index.html","_compressed":true}""",
            ),
        )
        assertEquals(
            "missing_pair",
            StudioFileToolShape.emptyWriteStreakKind("edit_file", """{"path":"index.html"}"""),
        )
    }

    @Test
    fun editFilePathOnlyRejectsWithMissingPairNotWriteFile() {
        val workspace = fileWorkspace()
        val result =
            StudioAgentTools.executeDataTool(
                "edit_file",
                """{"path":"index.html"}""",
                workspace,
            )
        assertTrue(result.isError)
        assertTrue(result.content.contains("old_string"))
        assertTrue(result.content.contains("rejectKind=missing_pair"))
        assertTrue(result.content.contains("期望键：path, old_string, new_string"))
        assertTrue(result.content.contains("本轮收到键：path"))
        assertFalse(result.content.contains("write_file"))
        assertFalse(result.content.contains("必须带 contents"))
        assertFalse(result.content.contains("rejectKind=missing_contents"))
        val slim =
            StudioFileToolShape.slimLogArgs("edit_file", """{"path":"index.html"}""", true)
        assertEquals("missing_pair", slim.optString("rejectKind"))
        val write =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"notes.js"}""",
                emptyAppWorkspace(),
            )
        assertTrue(write.isError)
        assertTrue(write.content.contains("write_file 必须带 contents"))
        assertTrue(write.content.contains("期望键：path, contents"))
        val pairFail =
            StudioFileToolShape.slimLogArgs(
                "edit_file",
                """{"path":"index.html","old_string":"ok","new_string":"x"}""",
                true,
            )
        assertTrue(pairFail.isNull("rejectKind") || pairFail.optString("rejectKind") != "missing_contents")
        assertEquals(5, StudioFileToolShape.EMPTY_WRITE_STREAK_LIMIT)
        assertTrue(StudioFileToolShape.shouldRemindEmptyWrite(2))
        assertTrue(StudioFileToolShape.shouldRemindEmptyWrite(4))
        assertFalse(StudioFileToolShape.shouldRemindEmptyWrite(3))
        assertFalse(StudioFileToolShape.shouldRemindEmptyWrite(5))
        assertTrue(StudioFileToolShape.emptyWriteStreakMessage("zh-CN").contains("连续 5 次"))
        assertFalse(StudioFileToolShape.emptyWriteStreakMessage("zh-CN").contains("连续 3 次"))
    }

    @Test
    fun writeFileRefusesTruncatedOverwriteOfExistingFile() {
        val workspace = fileWorkspace()
        val original = workspace.files["main.js"]
        val cut = """{"path":"main.js","contents":"/* === 音律方块 — 界面与玩法主控"""
        val result = StudioAgentTools.executeDataTool("write_file", cut, workspace)
        assertTrue(result.isError)
        assertTrue(result.content.contains("原文已保留"))
        assertFalse(result.content.contains("missing_contents"))
        assertEquals(original, workspace.files["main.js"])
        assertNull(StudioFileToolShape.emptyWriteStreakKind("write_file", cut))
        assertEquals("invalid_json", StudioFileToolShape.inspectWriteFileArgs(cut).rejectKind)
    }

    @Test
    fun writeFileLandsTruncatedPrefixWhenFileIsNew() {
        val workspace = emptyAppWorkspace()
        val cut = """{"path":"song.js","content":"function go() {\n  const x = 1;\n"""
        val result = StudioAgentTools.executeDataTool("write_file", cut, workspace)
        assertTrue(result.content, !result.isError)
        assertTrue(result.content.contains("部分内容"))
        assertEquals("function go() {\n  const x = 1;\n", workspace.files["song.js"])
        assertTrue(workspace.needsTruncatedAppendPaths.contains("song.js"))
        val rewrite =
            StudioAgentTools.executeDataTool(
                "write_file",
                JSONObject()
                    .put("path", "song.js")
                    .put("contents", "function go() { return 1 }\n")
                    .toString(),
                workspace,
            )
        assertTrue(rewrite.isError)
        assertTrue(rewrite.content.contains("append=true"))
        assertEquals("function go() {\n  const x = 1;\n", workspace.files["song.js"])
        val append =
            StudioAgentTools.executeDataTool(
                "write_file",
                JSONObject()
                    .put("path", "song.js")
                    .put("contents", "  return x;\n}\n")
                    .put("append", true)
                    .toString(),
                workspace,
            )
        assertTrue(!append.isError)
        assertEquals(
            "function go() {\n  const x = 1;\n  return x;\n}\n",
            workspace.files["song.js"],
        )
        assertTrue(workspace.needsTruncatedAppendPaths.isEmpty())
    }

    @Test
    fun writeFilePendingPartialRefusesOverwriteOfRecoveredJson() {
        val workspace = fileWorkspace()
        val original = workspace.files["main.js"]
        workspace.pendingPartialWritePaths.add("main.js")
        val recovered =
            JSONObject()
                .put("path", "main.js")
                .put("contents", "/* === 音律方块 — 界面与玩法主控")
                .toString()
        val result = StudioAgentTools.executeDataTool("write_file", recovered, workspace)
        assertTrue(result.isError)
        assertTrue(result.content.contains("原文已保留"))
        assertEquals(original, workspace.files["main.js"])
        assertTrue(workspace.pendingPartialWritePaths.isEmpty())
    }

    @Test
    fun writeFileClosedPathOnlyIsMissingContentsNotPartial() {
        val workspace = fileWorkspace()
        val original = workspace.files["main.js"]
        val result = StudioAgentTools.executeDataTool("write_file", """{"path":"main.js"}""", workspace)
        assertTrue(result.isError)
        assertTrue(result.content.contains("missing_contents"))
        assertFalse(result.content.contains("原文已保留"))
        assertEquals(original, workspace.files["main.js"])
    }

    @Test
    fun slimLogArgsDoesNotReslimAlreadySlimFail() {
        val first =
            StudioFileToolShape.slimLogArgs(
                "write_file",
                """{"path":"main.js","contents":"/* === 音律方块""",
                true,
            )
        assertEquals("invalid_json", first.optString("rejectKind"))
        val second = StudioFileToolShape.slimLogArgs("write_file", first.toString(), true)
        assertEquals("invalid_json", second.optString("rejectKind"))
        assertEquals(first.getJSONArray("keys").toString(), second.getJSONArray("keys").toString())
        val keys = second.getJSONArray("keys")
        for (i in 0 until keys.length()) {
            assertTrue(keys.getString(i) != "keys")
        }
    }

    @Test
    fun writeFileRejectsCharsWithoutBody() {
        val workspace = emptyAppWorkspace()
        val result =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"notes.js","chars":111}""",
                workspace,
            )
        assertTrue(result.isError)
        assertTrue(result.content.contains("chars_only"))
        assertTrue(result.content.contains("path, chars"))
        assertTrue(result.content.contains("不是空文件"))
        assertTrue(result.content.contains("执行未再剥 contents"))
        assertFalse(result.content.contains("缺少参数"))
        assertNull(workspace.files["notes.js"])
    }

    @Test
    fun writeFileRejectsEmptyContents() {
        val workspace = emptyAppWorkspace()
        val result =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"styles.css","contents":""}""",
                workspace,
            )
        assertTrue(result.isError)
        assertTrue(result.content.contains("empty_contents"))
        assertTrue(result.content.contains("path, contents"))
        assertTrue(result.content.contains("delete_file"))
        assertTrue(result.content.contains("这不是缺少参数"))
        assertFalse(result.content.contains("缺少文件正文"))
        assertNull(workspace.files["styles.css"])
    }

    @Test
    fun writeFileJoinsStringArrayContents() {
        val workspace = emptyAppWorkspace()
        val result =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"lines.js","contents":["const a = 1","const b = 2"]}""",
                workspace,
            )
        assertTrue(result.content, !result.isError)
        assertEquals("const a = 1\nconst b = 2", workspace.files["lines.js"])
    }

    @Test
    fun writeFileRejectsObjectContents() {
        val workspace = emptyAppWorkspace()
        val result =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"obj.js","contents":{"html":"<p>no</p>"}}""",
                workspace,
            )
        assertTrue(result.isError)
        assertEquals(StudioAgentTools.WRITE_FILE_BODY_NOT_TEXT, result.content)
        assertNull(workspace.files["obj.js"])
    }

    @Test
    fun writeFileUnwrapsDoubleEncodedArguments() {
        val workspace = emptyAppWorkspace()
        val inner = """{"path":"wrap.js","contents":"const w = 1\n"}"""
        val result =
            StudioAgentTools.executeDataTool(
                "write_file",
                org.json.JSONObject.quote(inner),
                workspace,
            )
        assertTrue(result.content, !result.isError)
        assertEquals("const w = 1\n", workspace.files["wrap.js"])
    }

    @Test
    fun jsonFunctionArgumentsKeepsObjectPayload() {
        val fn =
            org.json.JSONObject()
                .put("name", "write_file")
                .put(
                    "arguments",
                    org.json.JSONObject()
                        .put("path", "index.html")
                        .put("contents", "<p>hi</p>"),
                )
        val raw = StudioAgentTools.jsonFunctionArguments(fn)
        val parsed = org.json.JSONObject(raw)
        assertEquals("index.html", parsed.getString("path"))
        assertEquals("<p>hi</p>", parsed.getString("contents"))
    }

    @Test
    fun editFileAllowsEmptyNewString() {
        val workspace = fileWorkspace()
        StudioAgentTools.executeDataTool("read_file", """{"path":"index.html"}""", workspace)
        val result =
            StudioAgentTools.executeDataTool(
                "edit_file",
                """{"path":"index.html","old_string":"ok","new_string":""}""",
                workspace,
            )
        assertTrue(result.content, !result.isError)
        assertEquals("<!doctype html><title></title>", workspace.files["index.html"])
    }

    @Test
    fun emptyAppWritePersistSucceeds() {
        val workspace = emptyAppWorkspace()
        val store =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"store.js","content":"var db = {}"}""",
                workspace,
            )
        val persist =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"app.js","contents":"localStorage.setItem('k','v')"}""",
                workspace,
            )
        assertTrue(store.content, !store.isError)
        assertTrue(persist.content, !persist.isError)
        assertTrue(store.content.contains("已写入 store.js"))
        assertTrue(store.content.contains("1|var db = {}"))
        assertFalse(store.content.contains("不要传 chars"))
        assertFalse(store.content.contains("字数是回执"))
        assertFalse(store.content.contains("\"chars\":"))
        assertEquals("var db = {}", workspace.files["store.js"])
        assertEquals("localStorage.setItem('k','v')", workspace.files["app.js"])
    }

    @Test
    fun writeFileSuccessReceiptIncludesLandedBody() {
        val htmlWs = emptyAppWorkspace()
        val html = "<!doctype html><title>镜</title><main>ok</main>"
        val htmlWrite =
            StudioAgentTools.executeDataTool(
                "write_file",
                org.json.JSONObject().put("path", "card.html").put("contents", html).toString(),
                htmlWs,
            )
        assertTrue(htmlWrite.content, !htmlWrite.isError)
        assertTrue(htmlWrite.content.contains("已写入 card.html"))
        assertTrue(htmlWrite.content.contains("1|$html"))
        assertFalse(htmlWrite.content.contains("不要传 chars"))
        assertFalse(htmlWrite.content.contains("字数是回执不是 write_file 参数"))

        val jsWs = emptyAppWorkspace()
        val js =
            listOf(
                "function add(a, b) {",
                "  return a + b",
                "}",
                "function ready() {",
                "  document.body.textContent = String(add(1, 2))",
                "}",
                "ready()",
            ).joinToString("\n")
        val jsWrite =
            StudioAgentTools.executeDataTool(
                "write_file",
                org.json.JSONObject().put("path", "main.js").put("contents", js).toString(),
                jsWs,
            )
        assertTrue(jsWrite.content, !jsWrite.isError)
        assertTrue(jsWrite.content.contains("已写入 main.js"))
        assertTrue(jsWrite.content.contains("1|function add"))
        assertTrue(jsWrite.content.contains("7|ready()"))
        assertFalse(jsWrite.content.contains("不要传 chars"))
        assertFalse(jsWrite.content.contains("落地 "))
    }

    @Test
    fun writeFileSuccessReceiptKeepsFullBodyPastReadLimit() {
        val workspace = emptyAppWorkspace()
        val js = (0 until 900).joinToString("\n") { "const n$it = $it" }
        val written =
            StudioAgentTools.executeDataTool(
                "write_file",
                org.json.JSONObject().put("path", "big.js").put("contents", js).toString(),
                workspace,
            )
        assertTrue(written.content, !written.isError)
        assertTrue(written.content.contains("已写入 big.js"))
        assertTrue(written.content.contains("1|const n0 = 0"))
        assertTrue(written.content.contains("900|const n899 = 899"))
        assertFalse(written.content.contains("truncated"))
        assertFalse(written.content.contains("read_file path=\"big.js\""))
        assertEquals(js, workspace.files["big.js"])
    }

    @Test
    fun writeFileRejectsOversizeBody() {
        val workspace = fileWorkspace()
        val tooBig = "const n = 1\n" + "x".repeat(512_001)
        val written =
            StudioAgentTools.executeDataTool(
                "write_file",
                org.json.JSONObject().put("path", "notes.js").put("content", tooBig).toString(),
                workspace,
            )
        assertTrue(written.isError)
        assertTrue(written.content.contains("太大"))
        assertTrue(workspace.files["notes.js"] == null)
        assertEquals("<!doctype html><title>ok</title>", workspace.files["index.html"])
    }

    @Test
    fun writeFileRejectsOversizeDataUrl() {
        val workspace = fileWorkspace()
        val dataUrl = "data:image/png;base64," + "A".repeat(200_050)
        val html = "<!doctype html><img src=\"$dataUrl\">"
        val written =
            StudioAgentTools.executeDataTool(
                "write_file",
                org.json.JSONObject().put("path", "page.html").put("content", html).toString(),
                workspace,
            )
        assertTrue(written.isError)
        assertTrue(written.content.contains("data URL"))
        assertTrue(workspace.files["page.html"] == null)
    }

    @Test
    fun dirtyPatchWriteOmitsOtherFiles() {
        val workspace = fileWorkspace()
        StudioAgentTools.executeDataTool(
            "write_file",
            """{"path":"notes.js","content":"ok\n"}""",
            workspace,
        )
        val patch =
            StudioAgentTools.dirtyPatch(
                "write_file",
                """{"path":"notes.js","content":"ok\n"}""",
                workspace,
                false,
            )
        assertEquals(setOf("notes.js"), patch.files?.keys)
        assertTrue(patch.deletedPaths == null)
        assertTrue(patch.files?.containsKey("index.html") != true)
    }

    @Test
    fun dirtyFromDiffEmitsChangedAndDeletedOnly() {
        val before =
            mapOf(
                "index.html" to "<p>keep</p>",
                "lib/kit.js" to "old",
                "gone.js" to "x",
            )
        val after =
            mapOf(
                "index.html" to "<p>keep</p>",
                "lib/kit.js" to "new",
                "assets/icon.png" to "data:image/png;base64,xx",
            )
        val patch = StudioAgentTools.dirtyFromDiff(before, after)
        assertEquals(setOf("lib/kit.js", "assets/icon.png"), patch.files?.keys)
        assertEquals(listOf("gone.js"), patch.deletedPaths)
        assertTrue(patch.files?.containsKey("index.html") != true)
    }

    @Test
    fun collectPathsReadsFileAlias() {
        val messages =
            listOf(
                StudioLlmMessage(
                    "assistant",
                    null,
                    toolCalls =
                        listOf(StudioToolCallJson("a", "read_file", """{"file":"index.html"}""")),
                ),
                StudioLlmMessage(
                    "assistant",
                    null,
                    toolCalls =
                        listOf(StudioToolCallJson("b", "write_file", """{"filename":"main.js"}""")),
                ),
            )
        val (read, modified) = StudioAgentCompact.collectPaths(messages)
        assertEquals(listOf("index.html"), read)
        assertEquals(listOf("main.js"), modified)
    }

    @Test
    fun interactPreviewGoesToChromiumRunner() {
        val workspace = emptyAppWorkspace()
        val result =
            StudioAgentTools.dispatch(
                "interact_preview",
                """{"action":"snapshot"}""",
                workspace,
                chromium =
                    object : StudioChromiumRunner {
                        override fun interact(
                            workspace: StudioWorkspace,
                            arguments: String,
                        ): StudioToolResult = StudioToolResult("interact:ok")

                        override fun runTests(
                            workspace: StudioWorkspace,
                            arguments: String,
                        ): StudioToolResult = StudioToolResult("tests")

                        override fun runModuleTool(
                            name: String,
                            arguments: String,
                            workspace: StudioWorkspace,
                        ): StudioToolResult = StudioToolResult(name)
                    },
            )
        assertTrue(!result.isError)
        assertEquals("interact:ok", result.content)
        assertTrue(result.content != StudioAgentTools.CHROMIUM_TOOL_UNAVAILABLE)
    }

    @Test
    fun interactPreviewCircuitBreakerMatchesWeb() {
        assertEquals(80, StudioToolHost.MAX_INTERACT_PREVIEW_PER_RUN)
    }

    @Test
    fun exploreReadonlyDispatchDoesNotThrowUnknownTool() {
        val workspace = fileWorkspace()
        val listed = StudioAgentTools.dispatch("explore_readonly", "{}", workspace)
        assertTrue(!listed.isError)
        assertTrue(!listed.content.contains("未知工具"))
        assertTrue(listed.content.contains("index.html"))
        assertTrue(listed.content.contains("main.js"))

        val queried =
            StudioAgentTools.dispatch(
                "explore_readonly",
                """{"query":"const n"}""",
                workspace,
            )
        assertTrue(!queried.isError)
        assertTrue(!queried.content.contains("未知工具"))
        assertTrue(queried.content.contains("main.js"))
        assertTrue(queried.content.contains("const n"))
    }

    @Test
    fun catalogReadDoesNotThrowUnknownTool() {
        val workspace = emptyAppWorkspace()
        val result =
            StudioAgentTools.dispatch(
                "list_platform_examples",
                "{}",
                workspace,
            )
        assertTrue(!result.content.contains("未知工具"))
        assertTrue(result.content.contains("remind-schedule") || result.content.contains("平台能力代码参考"))
    }

    @Test
    fun voxelPlatformExamplesAreInNativeCatalog() {
        val workspace = emptyAppWorkspace()
        val listed = StudioAgentTools.dispatch("list_platform_examples", "{}", workspace)
        assertTrue(listed.content, !listed.isError)
        assertTrue(listed.content.contains("voxel-runtime"))
        assertTrue(listed.content.contains("voxel-scene"))
        val read =
            StudioAgentTools.dispatch(
                "read_platform_example",
                """{"id":"voxel-runtime"}""",
                workspace,
            )
        assertTrue(read.content, !read.isError)
        assertTrue(
            read.content.contains("sepzok.voxel") ||
                read.content.contains("方块世界当前世界"),
        )
        assertFalse(read.content.contains("未知示例 id"))
    }

    @Test
    fun catalogReadAcceptsSingularListAlias() {
        assertEquals("list_platform_examples", StudioAgentTools.canonicalName("list_platform_example"))
        assertEquals("read_platform_example", StudioAgentTools.canonicalName("read_platform_examples"))
        assertEquals("fetch_web_page", StudioAgentTools.canonicalName("http_get"))
        assertEquals("fetch_web_page", StudioAgentTools.canonicalName("fetch_url"))
        val workspace = emptyAppWorkspace()
        val official = StudioAgentTools.dispatch("list_platform_examples", "{}", workspace)
        val aliased = StudioAgentTools.dispatch("list_platform_example", "{}", workspace)
        assertTrue(!aliased.isError)
        assertTrue(!aliased.content.contains("未知工具"))
        assertEquals(official.content, aliased.content)
        assertTrue(aliased.content.contains("remind-schedule") || aliased.content.contains("平台能力代码参考"))
    }

    @Test
    fun unknownDispatchIsErrorNotThrow() {
        val workspace = emptyAppWorkspace()
        val result = StudioAgentTools.dispatch("not_a_real_tool", "{}", workspace)
        assertTrue(result.isError)
        assertTrue(result.content.contains("未知工具：not_a_real_tool"))
    }

    @Test
    fun grepAcceptsQueryThenPattern() {
        val workspace = fileWorkspace()
        val byQuery =
            StudioAgentTools.executeDataTool("grep_file", """{"query":"ok"}""", workspace)
        val byPattern =
            StudioAgentTools.executeDataTool("grep_file", """{"pattern":"const n"}""", workspace)
        assertTrue(byQuery.content, !byQuery.isError)
        assertTrue(byPattern.content, !byPattern.isError)
        assertTrue(byQuery.content.contains("index.html"))
        assertTrue(byPattern.content.contains("main.js"))
    }

    @Test
    fun askUserWithOptionsPausesWithoutPurpose() {
        val workspace = emptyAppWorkspace()
        val result =
            StudioAgentTools.executeDataTool(
                "ask_user",
                """{"question":"列表要显示客户名称还是公司简称？","options":["客户名称","公司简称"]}""",
                workspace,
            )
        assertTrue(result.content, !result.isError)
        assertEquals("列表要显示客户名称还是公司简称？", workspace.awaitingQuestion)
        assertEquals(listOf("客户名称", "公司简称"), workspace.awaitingOptions)
        assertEquals("choice", workspace.awaitingPurpose)
        assertTrue(result.content.contains("本轮暂停等待回答"))
    }

    @Test
    fun askUserThenStoresHostActions() {
        val workspace = emptyAppWorkspace()
        val result =
            StudioAgentTools.executeDataTool(
                "ask_user",
                """{"question":"按这份计划开始做？","options":["开始做","再改改"],"then":["studio.app.make","studio.ask.dismiss"]}""",
                workspace,
            )
        assertTrue(result.content, !result.isError)
        assertEquals(listOf("studio.app.make", "studio.ask.dismiss"), workspace.awaitingOptionActions)
        val bad =
            StudioAgentTools.executeDataTool(
                "ask_user",
                """{"question":"按这份计划开始做？","options":["开始做","再改改"],"then":["studio.ask","studio.ask.dismiss"]}""",
                workspace,
            )
        assertTrue(bad.isError)
        assertTrue(bad.content.contains("不能由按钮发出"))
    }

    @Test
    fun askUserQuestionOnlyPauses() {
        val workspace = emptyAppWorkspace()
        val result =
            StudioAgentTools.executeDataTool(
                "ask_user",
                """{"question":"先看看这一版版面，还要改什么？"}""",
                workspace,
            )
        assertTrue(result.content, !result.isError)
        assertEquals("先看看这一版版面，还要改什么？", workspace.awaitingQuestion)
        assertEquals("choice", workspace.awaitingPurpose)
        assertNull(workspace.liveQuestion)
        assertTrue(result.content.contains("本轮暂停等待回答"))
        assertFalse(result.content.contains("已记下"))
    }

    @Test
    fun requestHttpGatewayPausesWithPrefillAndIgnoresToken() {
        val workspace = emptyAppWorkspace()
        val result =
            StudioAgentTools.executeDataTool(
                "request_http_gateway",
                """{"hint":"需要日历","suggestedId":"vendor-cal","suggestedBaseUrl":"https://api.example.com","token":"secret"}""",
                workspace,
            )
        assertTrue(result.content, !result.isError)
        assertEquals("需要日历", workspace.awaitingQuestion)
        assertEquals("choice", workspace.awaitingPurpose)
        assertNotNull(workspace.awaitingOptionActions)
        assertEquals("studio.http_gateway.setup", workspace.awaitingOptionActions!![0])
        val draft = JSONObject(workspace.awaitingOptionActions!![1])
        assertEquals("vendor-cal", draft.optString("id"))
        assertEquals("https://api.example.com", draft.optString("baseUrl"))
        assertFalse(draft.has("token"))
        assertFalse(draft.has("auth"))
        assertTrue(result.content.contains("本轮暂停等待回答"))
    }

    @Test
    fun askUserAfterConfirmOnEmptyStarterIsRejected() {
        val workspace = emptyAppWorkspace()
        workspace.createPlanJson =
            """{"goal":"记花销","confirmedAt":9,"items":[{"id":"i1","label":"加一笔","status":"todo"},{"id":"i2","label":"看合计","status":"todo"}]}"""
        val result =
            StudioAgentTools.executeDataTool(
                "ask_user",
                """{"question":"你说声「就这样」我就开始做。"}""",
                workspace,
            )
        assertTrue(result.isError)
        assertTrue(result.content.contains("已经发出需求"))
        assertNull(workspace.awaitingQuestion)
    }

    @Test
    fun askUserSlashOptionsPauses() {
        val workspace = emptyAppWorkspace()
        val result =
            StudioAgentTools.executeDataTool(
                "ask_user",
                """{"question":"标题用红还是蓝？","options":"红 / 蓝"}""",
                workspace,
            )
        assertTrue(result.content, !result.isError)
        assertEquals(listOf("红", "蓝"), workspace.awaitingOptions)
        assertEquals("choice", workspace.awaitingPurpose)
        assertTrue(result.content.contains("本轮暂停等待回答"))
    }

    @Test
    fun askUserPlanWithoutOptionsSetsLiveAsk() {
        val workspace = emptyAppWorkspace()
        val result =
            StudioAgentTools.executeDataTool(
                "ask_user",
                """{"purpose":"plan","question":"用浅色还是深色？","assumption":"先按浅色做"}""",
                workspace,
            )
        assertTrue(result.content, !result.isError)
        assertNull(workspace.awaitingQuestion)
        assertEquals("用浅色还是深色？", workspace.liveQuestion)
        assertEquals("先按浅色做", workspace.liveAssumption)
        assertTrue(result.content.contains("本轮继续"))
        assertFalse(result.content.contains("已记下"))
    }

    @Test
    fun fetchWebPageUsesHttpRunner() {
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("index.html" to "<!doctype html>"),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("fetch_web_page"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
            )
        val result =
            StudioAgentTools.executeDataTool(
                "fetch_web_page",
                """{"url":"https://example.com"}""",
                workspace,
                http = StudioHttpRunner { url -> "链接：$url\n标题：例" },
            )
        assertTrue(!result.isError)
        assertTrue(result.content.contains("example.com"))
    }

    @Test
    fun slimWriteFileKeepsPathOnlyForUi() {
        val slim =
            StudioAgentTools.slimFileToolArguments(
                "write_file",
                """{"path":"index.html","contents":"<p>纪念日</p>"}""",
            )
        assertTrue(slim.contains("\"path\":\"index.html\""))
        assertFalse(slim.contains("chars"))
        assertFalse(slim.contains("纪念日"))
        assertFalse(slim.contains("contents"))
        val failSlim =
            StudioAgentTools.slimFileToolArguments(
                "write_file",
                """{"path":"index.html","contents":""}""",
                true,
            )
        assertTrue(failSlim.contains("rejectKind"))
        assertTrue(failSlim.contains("keys"))
        assertFalse(failSlim.contains("纪念日"))
    }

    @Test
    fun slimWriteFileForLlmMarksCompressedNotBody() {
        val slim =
            StudioAgentTools.slimFileToolArgumentsForLlm(
                "write_file",
                """{"path":"styles.css","contents":"body{color:red}"}""",
            )
        assertTrue(slim.contains("\"path\":\"styles.css\""))
        assertTrue(slim.contains("\"_compressed\":true"))
        assertTrue(slim.contains("已从对话历史压缩"))
        assertFalse(slim.contains("\"contents\""))
        assertFalse(slim.contains("color:red"))
        assertFalse(slim.contains("\"chars\""))
    }

    @Test
    fun slimWriteFileForLlmDropsBodyEvenWhenCharsPresent() {
        val slim =
            StudioAgentTools.slimFileToolArgumentsForLlm(
                "write_file",
                """{"path":"a.js","chars":12,"contents":"SECRET_BODY"}""",
            )
        assertTrue(slim.contains("\"path\":\"a.js\""))
        assertTrue(slim.contains("\"_compressed\":true"))
        assertFalse(slim.contains("SECRET_BODY"))
        assertFalse(slim.contains("\"contents\""))
        assertFalse(slim.contains("\"chars\""))
    }

    @Test
    fun slimEditFileDropsOldAndNewText() {
        val slim =
            StudioAgentTools.slimFileToolArguments(
                "edit_file",
                """{"path":"index.html","old_text":"旧文","new_text":"新文案"}""",
            )
        assertTrue(slim.contains("\"path\":\"index.html\""))
        assertFalse(slim.contains("chars"))
        assertFalse(slim.contains("旧文"))
        assertFalse(slim.contains("新文案"))
    }

    @Test
    fun slimEditFileForLlmMarksCompressedNotSchemaBody() {
        val slim =
            StudioAgentTools.slimFileToolArgumentsForLlm(
                "edit_file",
                """{"path":"index.html","old_string":"旧文","new_string":"新文案"}""",
            )
        assertTrue(slim.contains("\"path\":\"index.html\""))
        assertTrue(slim.contains("\"_compressed\":true"))
        assertTrue(slim.contains("已从对话历史压缩"))
        assertFalse(slim.contains("\"old_string\""))
        assertFalse(slim.contains("\"new_string\""))
        assertFalse(slim.contains("old_chars"))
        assertFalse(slim.contains("new_chars"))
        assertFalse(slim.contains("旧文"))
        assertFalse(slim.contains("新文案"))
    }

    @Test
    fun editFileRejectsOmittedHistoryStub() {
        val workspace = fileWorkspace()
        StudioAgentTools.executeDataTool("read_file", """{"path":"index.html"}""", workspace)
        val stub = StudioAgentTools.omittedStub(2)
        val result =
            StudioAgentTools.executeDataTool(
                "edit_file",
                """{"path":"index.html","old_string":"$stub","new_string":"$stub"}""",
                workspace,
            )
        assertTrue(result.isError)
        assertTrue(result.content.contains("历史压缩"))
        assertEquals("<!doctype html><title>ok</title>", workspace.files["index.html"])

        val copiedNote =
            StudioAgentTools.executeDataTool(
                "edit_file",
                """{"path":"index.html","old_string":"${StudioAgentTools.FILE_TOOL_COMPRESSED_NOTE}","new_string":"x"}""",
                workspace,
            )
        assertTrue(copiedNote.isError)
        assertTrue(copiedNote.content.contains("历史压缩"))
        assertEquals("<!doctype html><title>ok</title>", workspace.files["index.html"])
    }

    @Test
    fun openaiToolsJsonRequiresWriteFileContents() {
        val schemas =
            JSONArray(
                """[{"type":"function","function":{"name":"write_file","description":"写文件","parameters":{"type":"object","properties":{"path":{"type":"string"},"contents":{"type":"string"}},"required":["path","contents"]}}}]""",
            )
        val out = StudioAgentTools.openaiToolsJson(setOf("write_file"), schemas)
        val props =
            out.getJSONObject(0).getJSONObject("function").getJSONObject("parameters")
                .getJSONObject("properties")
        assertTrue(props.has("contents"))
        try {
            StudioAgentTools.openaiToolsJson(setOf("write_file", "edit_file"), schemas)
            org.junit.Assert.fail("expected missing schema")
        } catch (e: IllegalStateException) {
            assertTrue(e.message!!.contains("edit_file"))
        }
    }

    @Test
    fun firstWriteRevealUsesPlanNameAndDoesNotSeedNoteIcon() {
        val workspace = emptyAppWorkspace()
        workspace.name = "未命名应用"
        workspace.createPlanJson =
            JSONObject()
                .put("goal", "歌词数独消")
                .put("name", "歌词数独")
                .put("confirmedAt", 1L)
                .toString()
        StudioAgentTools.executeDataTool("read_file", """{"path":"index.html"}""", workspace)
        val result =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"index.html","contents":"<!doctype html><title>ok</title>"}""",
                workspace,
            )
        assertTrue(result.content, !result.isError)
        assertEquals("歌词数独", workspace.name)
        assertTrue(workspace.iconJson.isNullOrBlank())
    }

    @Test
    fun slimLeavesReadFileArgumentsAlone() {
        val args = """{"path":"index.html"}"""
        assertEquals(args, StudioAgentTools.slimFileToolArguments("read_file", args))
    }

    @Test
    fun setMetaAcceptsHanNameOnEnglishUi() {
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("index.html" to "<!doctype html>"),
                entry = "index.html",
                name = "Untitled app",
                description = "",
                tools = setOf("set_meta"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                locale = "en",
            )
        val set =
            StudioAgentTools.executeDataTool(
                "set_meta",
                """{"name":"家庭账本"}""",
                workspace,
            )
        assertTrue(set.isError)
        assertTrue(set.content.contains("update_create_plan"))
        assertEquals("Untitled app", workspace.name)
    }

    @Test
    fun setMetaKeepsHanNameWhenEditingChineseAppOnEnglishUi() {
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("index.html" to "<!doctype html>"),
                entry = "index.html",
                name = "记账",
                description = "",
                tools = setOf("set_meta"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                locale = "en",
            )
        val result =
            StudioAgentTools.executeDataTool(
                "set_meta",
                """{"name":"家庭账本"}""",
                workspace,
            )
        assertTrue(result.isError)
        assertTrue(result.content.contains("update_create_plan"))
        assertEquals("记账", workspace.name)
    }

    @Test
    fun setMetaRejectsLongNameAndDoesNotSpillDescription() {
        val workspace = fileWorkspace()
        val long = "用麦克风节拍点亮客厅色块的节奏灯，打开就能跟着拍手变色"
        val result =
            StudioAgentTools.executeDataTool(
                "set_meta",
                """{"name":"$long"}""",
                workspace,
            )
        assertTrue(result.isError)
        assertEquals("t", workspace.name)
        assertEquals("", workspace.description)
    }

    @Test
    fun setMetaRejectsHanNameOnChineseUi() {
        val workspace = fileWorkspace()
        val result =
            StudioAgentTools.executeDataTool(
                "set_meta",
                """{"name":"家庭账本"}""",
                workspace,
            )
        assertTrue(result.isError)
        assertTrue(result.content.contains("update_create_plan"))
        assertEquals("t", workspace.name)
    }

    @Test
    fun setMetaStoresQuickActionsForFinishGate() {
        val workspace =
            StudioWorkspace(
                files =
                    mutableMapOf(
                        "index.html" to "<!doctype html><script src=\"./main.js\"></script>",
                        "main.js" to "sepzok.quickAction.consume()\n",
                    ),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("set_meta", "finish"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
            )
        val blocked =
            StudioAgentTools.executeDataTool("finish", """{"summary":"done"}""", workspace)
        assertTrue(blocked.isError)
        assertTrue(blocked.content.contains("light-app-action-provide"))
        val set =
            StudioAgentTools.executeDataTool(
                "set_meta",
                """{"quickActions":[{"id":"compose","label":"按描述编曲"}]}""",
                workspace,
            )
        assertTrue(!set.isError)
        assertTrue(StudioHostBridgeContract.hasDeclaredQuickActions(workspace.quickActionsJson))
        val ok = StudioAgentTools.executeDataTool("finish", """{"summary":"done"}""", workspace)
        assertTrue(!ok.isError)
        assertTrue(workspace.finished)
    }

    @Test
    fun setMetaStoresPackageKeyAndPorts() {
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("index.html" to "<!doctype html><title>ok</title>"),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("set_meta"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
            )
        val set =
            StudioAgentTools.executeDataTool(
                "set_meta",
                """{"packageKey":"notes.inbox","ports":[{"id":"out","direction":"output","payloadType":"text"}]}""",
                workspace,
            )
        assertTrue(set.content, !set.isError)
        assertEquals("notes.inbox", workspace.packageKey)
        assertEquals("1.0.0", workspace.packageVersion)
        assertTrue(workspace.portsJson!!.contains("\"id\":\"out\""))
        val missing =
            StudioAgentTools.executeDataTool(
                "set_meta",
                """{"ports":[{"id":"in","direction":"input","payloadType":"text"}]}""",
                StudioWorkspace(
                    files = mutableMapOf("index.html" to "<!doctype html><title>ok</title>"),
                    entry = "index.html",
                    name = "t",
                    description = "",
                    tools = setOf("set_meta"),
                    maxCheckPreview = 3,
                    requirePreview = true,
                    requireTests = "never",
                    workspaceTag = "app",
                ),
            )
        assertTrue(missing.isError)
        assertTrue(missing.content.contains("packageKey"))
        val mixed =
            StudioAgentTools.executeDataTool(
                "set_meta",
                """{"packageKey":"notes.inbox","ports":[{"id":"out","direction":"output","payloadType":"text"},{"id":"bad"}]}""",
                workspace,
            )
        assertTrue(mixed.isError)
        assertTrue(mixed.content.contains("ports[1]"))
        val clearKey =
            StudioAgentTools.executeDataTool(
                "set_meta",
                """{"packageKey":null}""",
                workspace,
            )
        assertTrue(clearKey.content, !clearKey.isError)
        assertEquals(null, workspace.packageKey)
        assertEquals(null, workspace.portsJson)
    }

    @Test
    fun setMetaStoresPortHandlerAndHostNotice() {
        val workspace =
            StudioWorkspace(
                files =
                    mutableMapOf(
                        "index.html" to "<!doctype html><title>ok</title>",
                        "ports/fromMaterial.js" to "function handlePort(payload) { return payload }\n",
                    ),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("set_meta"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
            )
        val set =
            StudioAgentTools.executeDataTool(
                "set_meta",
                """{"packageKey":"notes.inbox","ports":[{"id":"in","direction":"input","payloadType":"text","handler":"ports/fromMaterial.js","hostNotice":"none"}]}""",
                workspace,
            )
        assertTrue(set.content, !set.isError)
        assertTrue(workspace.portsJson!!.contains("\"handler\":\"ports/fromMaterial.js\""))
        assertTrue(workspace.portsJson!!.contains("\"hostNotice\":\"none\""))
        val missingFile =
            StudioAgentTools.executeDataTool(
                "set_meta",
                """{"packageKey":"notes.inbox","ports":[{"id":"in","direction":"input","payloadType":"text","handler":"ports/missing.js"}]}""",
                workspace,
            )
        assertTrue(missingFile.isError)
        assertTrue(missingFile.content.contains("handler"))
    }

    @Test
    fun finishRejectsOneshotChatWithoutEnvelopeExtract() {
        val workspace =
            StudioWorkspace(
                files =
                    mutableMapOf(
                        "index.html" to "<!doctype html><script src=\"./main.js\"></script>",
                        "main.js" to
                            "async function go(){ var raw = await sepzok.ai.chat({messages:[]}); return raw.text }\n",
                    ),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("finish"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
            )
        val blocked =
            StudioAgentTools.executeDataTool("finish", """{"summary":"done"}""", workspace)
        assertTrue(blocked.isError)
        assertTrue(blocked.content.contains("ai-chat-oneshot"))
    }

    @Test
    fun englishLocaleUsesEnglishToolReceipts() {
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("index.html" to "<!doctype html><title>ok</title>"),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("write_file", "update_task_brief"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                locale = "en",
            )
        val written =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"notes.js","content":"const n = 1\n"}""",
                workspace,
            )
        assertTrue(written.content, !written.isError)
        assertTrue(written.content.contains("Wrote notes.js"))
        assertTrue(written.content.contains("1|const n = 1"))
        assertTrue(!written.content.contains("do not pass chars"))
        assertTrue(!written.content.contains("已写入"))
        val brief =
            StudioAgentTools.executeDataTool(
                "update_task_brief",
                """{"brief":"Ship a previewable skeleton"}""",
                workspace,
            )
        assertTrue(brief.content, !brief.isError)
        assertTrue(brief.content.contains("Updated the task brief"))
        assertTrue(!brief.content.contains("已更新任务计划"))
    }

    private fun fileWorkspace(): StudioWorkspace =
        StudioWorkspace(
            files =
                mutableMapOf(
                    "index.html" to "<!doctype html><title>ok</title>",
                    "main.js" to "const n = 1\n",
                    "styles.css" to "body{margin:0}\n",
                ),
            entry = "index.html",
            name = "t",
            description = "",
            tools = setOf("read_file", "write_file", "edit_file", "delete_file", "grep_file"),
            maxCheckPreview = 3,
            requirePreview = true,
            requireTests = "never",
            workspaceTag = "app",
        )

    @Test
    fun searchIconsFindsLocalLucideAndSeedChinese() {
        val workspace = fileWorkspace()
        val alarm = StudioExtraTools.execute("search_icons", """{"query":"alarm"}""", workspace)
        assertTrue(!alarm.isError)
        assertTrue(alarm.content.contains("alarm-clock"))
        assertTrue(alarm.content.contains("update_create_plan"))
        assertFalse(alarm.content.contains("需联网"))

        val wifi = StudioExtraTools.execute("search_icons", """{"query":"wifi"}""", workspace)
        assertTrue(!wifi.isError)
        assertTrue(wifi.content.contains("wifi"))

        val zh = StudioExtraTools.execute("search_icons", """{"query":"闹钟"}""", workspace)
        assertTrue(!zh.isError)
        assertTrue(zh.content.contains("clock"))
    }

    @Test
    fun setIconAlwaysRejected() {
        val workspace = fileWorkspace()
        val set =
            StudioExtraTools.execute(
                "set_icon",
                """{"id":"plus","color":"#ffffff","background":"#3b6ef6"}""",
                workspace,
            )
        assertTrue(set.isError)
        assertTrue(set.content.contains("update_create_plan"))
        assertNull(workspace.iconJson)

        val cleared = StudioExtraTools.execute("set_icon", """{"clear":true}""", workspace)
        assertTrue(cleared.isError)
        assertNull(workspace.iconJson)
    }

    @Test
    fun updateCreatePlanRejectsSingleSentenceAndPlaceholder() {
        val workspace = fileWorkspace()
        val prose =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"plan":"一键检测系统信息并总览展示，复制检测结果"}""",
                workspace,
            )
        assertTrue(prose.isError)
        val placeholder =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"plan":["做出可玩的第一版"]}""",
                workspace,
            )
        assertTrue(placeholder.isError)
        assertFalse(workspace.hasFile("plans/1.md"))
    }

    @Test
    fun persistTaskPlanSkipsSeedOnlyPlan() {
        val workspace = fileWorkspace()
        StudioPlanFiles.persistTaskPlan(
            workspace,
            JSONObject().put("goal", "记花销，能加一笔和看合计").put("items", JSONArray()),
        )
        assertFalse(workspace.hasFile("plans/1.md"))
    }

    @Test
    fun updateCreatePlanWritesTaskPlanMarkdown() {
        val workspace = fileWorkspace()
        val set =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"plan":["加一笔","看合计"],"name":"记花销"}""",
                workspace,
            )
        assertTrue(set.content, !set.isError)
        assertTrue(workspace.hasFile("plans/1.md"))
        val body = workspace.file("plans/1.md")!!
        assertTrue(body.contains("加一笔"))
        assertTrue(body.contains("看合计"))
        assertTrue(body.contains("- [ ]"))
    }

    @Test
    fun updateCreatePlanAcceptsStepsFromLongerBrief() {
        val workspace = fileWorkspace()
        workspace.createPlanJson =
            JSONObject()
                .put("goal", "记花销，能加一笔和看合计")
                .put("name", "记花销")
                .put("items", JSONArray())
                .put("revision", 1)
                .toString()
        val set =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"plan":["加一笔","看合计"],"name":"记花销"}""",
                workspace,
            )
        assertTrue(set.content, !set.isError)
        assertTrue(workspace.hasFile("plans/1.md"))
        assertTrue(workspace.file("plans/1.md")!!.contains("加一笔"))
    }

    @Test
    fun updateCreatePlanDropsJoinedLabelWhenSplitsCoverIt() {
        val workspace = fileWorkspace()
        val set =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"plan":["一键检测系统信息并总览展示，复制检测结果","一键检测系统信息并总览展示","复制检测结果"]}""",
                workspace,
            )
        assertTrue(!set.isError)
        val plan = JSONObject(workspace.createPlanJson!!)
        val labels =
            (0 until plan.getJSONArray("items").length()).map {
                plan.getJSONArray("items").getJSONObject(it).getString("label")
            }
        assertTrue(labels.any { it.contains("检测") || it.contains("总览") })
        assertTrue(labels.any { it.contains("复制") })
        assertFalse(labels.contains("一键检测系统信息并总览展示，复制检测结果"))
    }

    @Test
    fun updateCreatePlanDropsWrapperLabelWhenItemsSitInsideIt() {
        val workspace = fileWorkspace()
        val set =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"plan":["做一个记花销小工具，能加一笔和看合计","加一笔","看合计"]}""",
                workspace,
            )
        assertTrue(!set.isError)
        val plan = JSONObject(workspace.createPlanJson!!)
        val labels =
            (0 until plan.getJSONArray("items").length()).map {
                plan.getJSONArray("items").getJSONObject(it).getString("label")
            }
        assertFalse(labels.any { it.contains("做一个记花销小工具") })
        assertTrue(labels.contains("加一笔"))
        assertTrue(labels.contains("看合计"))
        val goal = plan.optString("goal")
        assertFalse(goal.contains("做一个记花销小工具"))
    }

    @Test
    fun updateCreatePlanKeepsItemIdAndStatus() {
        val workspace = fileWorkspace()
        val set =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"items":[{"id":"add","label":"加上一笔","status":"done"},{"id":"sum","label":"看合计","status":"todo"}]}""",
                workspace,
            )
        assertTrue(!set.isError)
        val item = JSONObject(workspace.createPlanJson!!).getJSONArray("items").getJSONObject(0)
        assertEquals("add", item.getString("id"))
        assertEquals("加上一笔", item.getString("label"))
        assertEquals("done", item.getString("status"))
    }

    @Test
    fun updateCreatePlanBumpsRevisionAndStoresNameIcon() {
        val workspace = fileWorkspace()
        val first =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"plan":["记一笔","看合计"],"name":"记花销","icon":{"id":"wallet","color":"#f0f5f2","background":"#0f766e"}}""",
                workspace,
            )
        assertTrue(!first.isError)
        val once = JSONObject(workspace.createPlanJson!!)
        assertEquals(1, once.getInt("revision"))
        assertEquals("记花销", once.getString("name"))
        assertEquals("wallet", once.getJSONObject("icon").getString("id"))

        val second =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"plan":["记一笔","看合计"],"icon":{"id":"calendar"}}""",
                workspace,
            )
        assertTrue(!second.isError)
        val twice = JSONObject(workspace.createPlanJson!!)
        assertEquals(2, twice.getInt("revision"))
        assertEquals("记花销", twice.getString("name"))
        // Ready launcher icons stay put unless lastUserPrompt allows a change.
        assertEquals("wallet", twice.getJSONObject("icon").getString("id"))
    }

    @Test
    fun updateCreatePlanRemindsSchemaEchoIconPaintWithoutBlocking() {
        val workspace = fileWorkspace()
        val echo =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"plan":["记一笔","看合计"],"name":"记花销","icon":{"id":"wallet","color":"#1d3a2d","background":"#e8f0ec"}}""",
                workspace,
            )
        assertTrue(!echo.isError)
        assertTrue(
            echo.content.contains("paintPresets") ||
                echo.content.contains("提醒") ||
                echo.content.contains("Note:"),
        )
        val echoPlan = JSONObject(workspace.createPlanJson!!)
        assertEquals("wallet", echoPlan.getJSONObject("icon").getString("id"))
        assertEquals("#1d3a2d", echoPlan.getJSONObject("icon").getString("color"))
        assertEquals("#e8f0ec", echoPlan.getJSONObject("icon").getString("background"))

        workspace.lastUserPrompt = "换个图标颜色"
        val ok =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"plan":["记一笔","看合计"],"name":"记花销","icon":{"id":"wallet","color":"#f0f5f2","background":"#0f766e"}}""",
                workspace,
            )
        assertTrue(!ok.isError)
        assertFalse(ok.content.contains("提醒") || ok.content.contains("Note:"))
        assertEquals("wallet", JSONObject(workspace.createPlanJson!!).getJSONObject("icon").getString("id"))
    }

    @Test
    fun updateCreatePlanDropsGoalThatRepeatsFirstItem() {
        val workspace = fileWorkspace()
        val set =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"goal":"记一笔想买的物品和预算","items":[{"label":"记一笔想买的物品和预算"},{"label":"逛店时记下各店价格"}]}""",
                workspace,
            )
        assertTrue(!set.isError)
        val plan = JSONObject(workspace.createPlanJson!!)
        assertEquals("", plan.optString("goal"))
        val labels =
            (0 until plan.getJSONArray("items").length()).map {
                plan.getJSONArray("items").getJSONObject(it).getString("label")
            }
        assertTrue(labels.contains("记一笔想买的物品和预算"))
        assertTrue(labels.contains("逛店时记下各店价格"))

        val again =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"items":[{"id":"i1","status":"todo"}]}""",
                workspace,
            )
        assertTrue(!again.isError)
        assertEquals("", JSONObject(workspace.createPlanJson!!).optString("goal"))
    }

    @Test
    fun updateCreatePlanKeepsDistinctGoalWhenTicking() {
        val workspace = fileWorkspace()
        val set =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"goal":"家庭记账","items":[{"label":"加一笔"},{"label":"看合计"}]}""",
                workspace,
            )
        assertTrue(!set.isError)
        val once = JSONObject(workspace.createPlanJson!!)
        assertEquals("家庭记账", once.optString("goal"))
        val firstId = once.getJSONArray("items").getJSONObject(0).getString("id")
        val tick =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"items":[{"id":"$firstId","status":"done"}]}""",
                workspace,
            )
        assertTrue(!tick.isError)
        val twice = JSONObject(workspace.createPlanJson!!)
        assertEquals("家庭记账", twice.optString("goal"))
        assertEquals("done", twice.getJSONArray("items").getJSONObject(0).getString("status"))
    }

    @Test
    fun finishDiscussWithoutWritesSucceeds() {
        val workspace = fileWorkspace()
        val result = StudioAgentTools.executeDataTool("finish", """{"summary":"ok"}""", workspace)
        assertTrue(result.content, !result.isError)
        assertTrue(workspace.finished)
        assertFalse(workspace.mutatedThisRun)
    }

    @Test
    fun finishAfterWriteListsOpenPlanItems() {
        val workspace = fileWorkspace()
        workspace.createPlanJson =
            JSONObject()
                .put("goal", "记花销")
                .put("name", "记花销")
                .put(
                    "icon",
                    JSONObject()
                        .put("kind", "catalog")
                        .put("id", "wallet")
                        .put("color", "#f0f5f2")
                        .put("background", "#0f766e"),
                )
                .put(
                    "items",
                    JSONArray().put(
                        JSONObject().put("id", "a").put("label", "按月翻页").put("status", "todo"),
                    ),
                )
                .put("previewStatus", "todo")
                .put("edition", 1)
                .put("revision", 1)
                .toString()
        val written =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"ok.js","content":"const n = 1\n"}""",
                workspace,
            )
        assertTrue(written.content, !written.isError)
        val result = StudioAgentTools.executeDataTool("finish", """{"summary":"done"}""", workspace)
        assertTrue(result.content, result.isError)
        assertFalse(workspace.finished)
        assertTrue(result.content.contains("还没勾"))
        assertTrue(result.content.contains("按月翻页"))
        assertTrue(result.content.contains("打勾：update_create_plan"))
        assertTrue(result.content.contains("\"id\":\"a\""))
        assertTrue(!result.content.contains("尚未 check_preview"))
    }

    @Test
    fun updateCreatePlanTicksByLabelWithoutIdThenFinish() {
        val workspace = fileWorkspace()
        val listed =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"plan":["加一笔","看合计"],"name":"随手账","icon":{"id":"wallet","color":"#f0f5f2","background":"#0f766e"}}""",
                workspace,
            )
        assertTrue(listed.content, !listed.isError)
        assertTrue(listed.content.contains("\"id\":"))
        assertTrue(listed.content.contains("打勾：update_create_plan"))
        val first = JSONObject(workspace.createPlanJson!!)
        val firstIds =
            (0 until first.getJSONArray("items").length()).map { i ->
                first.getJSONArray("items").getJSONObject(i).getString("id")
            }
        assertEquals(2, firstIds.size)

        val written =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"ok.js","content":"const n = 1\n"}""",
                workspace,
            )
        assertTrue(written.content, !written.isError)
        val listedOpen = StudioAgentTools.executeDataTool("finish", """{"summary":"done"}""", workspace)
        assertTrue(listedOpen.content, listedOpen.isError)
        assertTrue(listedOpen.content.contains("还没勾"))
        assertTrue(listedOpen.content.contains("打勾：update_create_plan"))
        assertTrue(listedOpen.content.contains("\"id\":\"${firstIds[0]}\""))
        workspace.finished = false

        val ticked =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"items":[{"label":"加一笔","status":"done"},{"id":"看合计","status":"done"}]}""",
                workspace,
            )
        assertTrue(ticked.content, !ticked.isError)
        val afterTick = JSONObject(workspace.createPlanJson!!)
        val items = afterTick.getJSONArray("items")
        assertEquals("done", items.getJSONObject(0).getString("status"))
        assertEquals("done", items.getJSONObject(1).getString("status"))
        assertEquals(firstIds[0], items.getJSONObject(0).getString("id"))
        assertEquals(firstIds[1], items.getJSONObject(1).getString("id"))

        val again =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"plan":["加一笔","看合计"]}""",
                workspace,
            )
        assertTrue(again.content, !again.isError)
        val kept = JSONObject(workspace.createPlanJson!!).getJSONArray("items")
        assertEquals("done", kept.getJSONObject(0).getString("status"))
        assertEquals("done", kept.getJSONObject(1).getString("status"))

        workspace.lastPreviewCheckOk = true
        StudioCreatePlan.tickPreviewIfReady(workspace)
        val result = StudioAgentTools.executeDataTool("finish", """{"summary":"done"}""", workspace)
        assertTrue(result.content, !result.isError)
        assertTrue(workspace.finished)
    }

    @Test
    fun finishAfterSkipSucceedsAndSealsEdition() {
        val workspace = fileWorkspace()
        val spec = "# 记花销"
        workspace.putFile("plan.md", spec)
        workspace.createPlanJson =
            JSONObject()
                .put("goal", "记花销")
                .put("name", "记花销")
                .put(
                    "icon",
                    JSONObject()
                        .put("kind", "catalog")
                        .put("id", "wallet")
                        .put("color", "#f0f5f2")
                        .put("background", "#0f766e"),
                )
                .put(
                    "items",
                    JSONArray().put(
                        JSONObject().put("id", "a").put("label", "按月翻页").put("status", "todo"),
                    ),
                )
                .put("previewStatus", "todo")
                .put("edition", 1)
                .put("revision", 1)
                .toString()
        StudioAgentTools.executeDataTool(
            "write_file",
            """{"path":"ok.js","content":"const n = 1\n"}""",
            workspace,
        )
        val skipped =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"items":[{"id":"a","status":"dropped","skipReason":"本版不做"}],"previewStatus":"dropped"}""",
                workspace,
            )
        assertTrue(skipped.content, !skipped.isError)
        val result = StudioAgentTools.executeDataTool("finish", """{"summary":"done"}""", workspace)
        assertTrue(result.content, !result.isError)
        assertTrue(workspace.finished)
        val sealed = JSONObject(workspace.createPlanJson!!)
        assertTrue(sealed.optLong("editionSealedAt") > 0L)
        assertEquals(1, sealed.getInt("edition"))
        assertEquals(spec, workspace.file("plan.md"))
        assertTrue(workspace.file("plans/1.md")!!.contains("跳过：本版不做"))
    }

    @Test
    fun updateCreatePlanSkipWithoutReasonFails() {
        val workspace = fileWorkspace()
        StudioExtraTools.execute(
            "update_create_plan",
            """{"plan":["按月翻页","看合计"],"name":"记花销","icon":{"id":"wallet","color":"#f0f5f2","background":"#0f766e"}}""",
            workspace,
        )
        val skipped =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"items":[{"label":"按月翻页","status":"dropped"}]}""",
                workspace,
            )
        assertTrue(skipped.isError)
        assertTrue(skipped.content.contains("skipReason"))
        val items = JSONObject(workspace.createPlanJson!!).getJSONArray("items")
        assertEquals("todo", items.getJSONObject(0).getString("status"))
    }

    @Test
    fun updateCreatePlanKeepsOpinionsWhenTicking() {
        val workspace = fileWorkspace()
        workspace.createPlanJson =
            JSONObject()
                .put("goal", "记花销")
                .put("name", "记花销")
                .put(
                    "items",
                    JSONArray().put(
                        JSONObject()
                            .put("id", "a")
                            .put("label", "按月翻页")
                            .put("status", "todo")
                            .put(
                                "opinions",
                                JSONArray().put(
                                    JSONObject().put("id", "op1").put("label", "先做列表"),
                                ),
                            ),
                    ),
                )
                .put(
                    "opinions",
                    JSONArray().put(
                        JSONObject().put("id", "opm").put("label", "名称再短一点"),
                    ),
                )
                .put("revision", 1)
                .toString()
        val ticked =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"items":[{"id":"a","status":"done"}]}""",
                workspace,
            )
        assertTrue(ticked.content, !ticked.isError)
        val plan = JSONObject(workspace.createPlanJson!!)
        assertEquals("done", plan.getJSONArray("items").getJSONObject(0).getString("status"))
        assertEquals(
            "先做列表",
            plan.getJSONArray("items").getJSONObject(0).getJSONArray("opinions")
                .getJSONObject(0).getString("label"),
        )
        assertEquals(
            "名称再短一点",
            plan.getJSONArray("opinions").getJSONObject(0).getString("label"),
        )
    }

    @Test
    fun updateTaskBriefWritesCreatePlanWithoutMutating() {
        val workspace = fileWorkspace()
        val brief =
            StudioAgentTools.executeDataTool(
                "update_task_brief",
                """{"brief":"目标：做待办\n待做：列表"}""",
                workspace,
            )
        assertTrue(brief.content, !brief.isError)
        assertFalse(workspace.mutatedThisRun)
        val plan = JSONObject(workspace.createPlanJson!!)
        assertTrue(plan.optJSONArray("items")!!.length() >= 1)
    }

    @Test
    fun updateTaskBriefKeepsUsablePlanWhenBriefIsOneLine() {
        val workspace = fileWorkspace()
        StudioAgentTools.executeDataTool(
            "update_task_brief",
            """{"brief":"目标：做待办\n列表\n勾选完成"}""",
            workspace,
        )
        val before = workspace.createPlanJson
        val kept =
            StudioAgentTools.executeDataTool(
                "update_task_brief",
                """{"brief":"改成只做一行说明"}""",
                workspace,
            )
        assertTrue(kept.content, kept.content.contains("已保留当前计划"))
        assertEquals(before, workspace.createPlanJson)
    }

    @Test
    fun sameNameAndIconDoNotBumpRevision() {
        val workspace = fileWorkspace()
        StudioExtraTools.execute(
            "update_create_plan",
            """{"plan":["记一笔","看合计"],"name":"记花销","icon":{"id":"wallet","color":"#f0f5f2","background":"#0f766e"}}""",
            workspace,
        )
        val once = JSONObject(workspace.createPlanJson!!).getInt("revision")
        StudioExtraTools.execute(
            "update_create_plan",
            """{"plan":["记一笔","看合计"],"name":"记花销","icon":{"id":"wallet","color":"#f0f5f2","background":"#0f766e"}}""",
            workspace,
        )
        assertEquals(once, JSONObject(workspace.createPlanJson!!).getInt("revision"))
    }

    @Test
    fun sealedEditionBumpsWhenItemsChange() {
        val workspace = fileWorkspace()
        workspace.createPlanJson =
            JSONObject()
                .put("goal", "记花销")
                .put("name", "记花销")
                .put(
                    "items",
                    JSONArray().put(
                        JSONObject().put("id", "a").put("label", "记一笔").put("status", "done"),
                    ),
                )
                .put("previewStatus", "dropped")
                .put("edition", 1)
                .put("editionSealedAt", 9L)
                .put("revision", 2)
                .toString()
        StudioExtraTools.execute(
            "update_create_plan",
            """{"plan":["按周统计","导出月报"]}""",
            workspace,
        )
        val next = JSONObject(workspace.createPlanJson!!)
        assertEquals(2, next.getInt("edition"))
        assertEquals(0, next.optLong("editionSealedAt"))
        assertEquals("todo", next.optString("previewStatus"))
        assertEquals("记花销", next.optString("name"))
        val body = workspace.file("plans/2.md")!!
        assertTrue(body.contains("## "))
        assertFalse(body.contains("name:"))
        assertFalse(body.contains("icon:"))
        val first = workspace.file("plans/1.md")!!
        assertTrue(first.contains("记一笔"))
        assertTrue(first.contains("name:"))
    }

    @Test
    fun sealedEditionSnapshotWhenAppFileMutates() {
        val workspace = fileWorkspace()
        workspace.createPlanJson =
            JSONObject()
                .put("goal", "记花销")
                .put("name", "记花销")
                .put(
                    "items",
                    JSONArray()
                        .put(JSONObject().put("id", "a").put("label", "加一笔").put("status", "done"))
                        .put(JSONObject().put("id", "b").put("label", "看合计").put("status", "done")),
                )
                .put("previewStatus", "done")
                .put("edition", 1)
                .put("editionSealedAt", 9L)
                .put("revision", 2)
                .toString()
        val result =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"ok.js","content":"const n = 1;\n"}""",
                workspace,
            )
        assertTrue(result.content, !result.isError)
        val next = JSONObject(workspace.createPlanJson!!)
        assertEquals(2, next.getInt("edition"))
        assertTrue(workspace.file("plans/1.md")!!.contains("加一笔"))
        assertTrue(workspace.file("plans/2.md")!!.contains("加一笔"))
    }

    private fun emptyAppWorkspace(): StudioWorkspace =
        StudioWorkspace(
            files =
                mutableMapOf(
                    "index.html" to
                        """<main id="app" data-pocket-empty-starter="1"><h1>x</h1><p>hint</p></main>""",
                ),
            entry = "index.html",
            name = "t",
            description = "",
            tools = setOf("write_file", "ask_user"),
            maxCheckPreview = 3,
            requirePreview = true,
            requireTests = "never",
            workspaceTag = "app",
        )

    @Test
    fun minicpmFinishRejectsEmptyStarter() {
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
                tools = setOf("finish"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                packId = StudioLoopDecide.MINICPM_PACK_ID,
            )
        val result = StudioAgentTools.executeDataTool("finish", """{"summary":"已完成"}""", workspace)
        assertTrue(result.isError)
        assertTrue(result.content.contains("空白起始页"))
        assertFalse(workspace.finished)
    }

    @Test
    fun officialAppFinishRejectsUnconfirmedEmptyStarterPlan() {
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
                tools = setOf("finish"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                packId = "official.app",
            )
        workspace.createPlanJson =
            JSONObject()
                .put("goal", "记花销")
                .put(
                    "items",
                    JSONArray()
                        .put(JSONObject().put("id", "first").put("label", "记下每一笔花销").put("status", "todo"))
                        .put(JSONObject().put("id", "second").put("label", "按月翻看合计").put("status", "todo")),
                )
                .toString()
        val result = StudioAgentTools.executeDataTool("finish", """{"summary":"已更新计划"}""", workspace)
        assertTrue(result.isError)
        assertTrue(result.content.contains("要做的需求"))
        assertFalse(workspace.finished)
    }

    @Test
    fun officialAppFinishRejectsEmptyStarterOnceMaking() {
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
                tools = setOf("finish"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                packId = "official.app",
            )
        workspace.createPlanJson =
            JSONObject()
                .put("goal", "记花销")
                .put("executeRequestedAt", 9L)
                .toString()
        val result = StudioAgentTools.executeDataTool("finish", """{"summary":"已更新计划"}""", workspace)
        assertTrue(result.isError)
        assertTrue(result.content.contains("空白起始页"))
        assertFalse(workspace.finished)
    }

    @Test
    fun officialAppFinishRejectsUnconfirmedGroupedPlan() {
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
                tools = setOf("finish"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                packId = "official.app",
            )
        workspace.createPlanJson =
            JSONObject()
                .put(
                    "groups",
                    JSONArray().put(
                        JSONObject()
                            .put("id", "g1")
                            .put("kind", "region")
                            .put("title", "功能")
                            .put(
                                "items",
                                JSONArray()
                                    .put(
                                        JSONObject()
                                            .put("id", "first")
                                            .put("label", "记下每一笔花销")
                                            .put("status", "todo"),
                                    )
                                    .put(
                                        JSONObject()
                                            .put("id", "second")
                                            .put("label", "按月翻看合计")
                                            .put("status", "todo"),
                                    ),
                            ),
                    ),
                )
                .toString()
        val result = StudioAgentTools.executeDataTool("finish", """{"summary":"已更新计划"}""", workspace)
        assertTrue(result.isError)
        assertTrue(result.content.contains("要做的需求"))
        assertFalse(workspace.finished)
    }

    @Test
    fun officialAppFinishAllowsQaWithoutPlan() {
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
                tools = setOf("finish"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                packId = "official.app",
            )
        val result = StudioAgentTools.executeDataTool("finish", """{"summary":"仅说明"}""", workspace)
        assertTrue(result.content, !result.isError)
        assertTrue(workspace.finished)
    }

    @Test
    fun minicpmFinishRejectsLinkedStarterAssets() {
        val workspace =
            StudioWorkspace(
                files =
                    mutableMapOf(
                        "index.html" to
                            """<!doctype html><html><head><link href="./styles.css" rel="stylesheet"></head><body><h1>倒数</h1><script src="./main.js"></script></body></html>""",
                        "styles.css" to StudioEmptyStarter.STARTER_CSS,
                        "main.js" to "console.log('Sepzok app ready')",
                    ),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("finish"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                packId = StudioLoopDecide.MINICPM_PACK_ID,
            )
        val result = StudioAgentTools.executeDataTool("finish", """{"summary":"已完成"}""", workspace)
        assertTrue(result.isError)
        assertTrue(result.content.contains("./styles.css"))
        assertFalse(workspace.finished)
    }

    @Test
    fun minicpmWriteAllowsSiblingStyles() {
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
                tools = setOf("read_file", "write_file"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                packId = StudioLoopDecide.MINICPM_PACK_ID,
            )
        StudioAgentTools.executeDataTool("read_file", """{"path":"index.html"}""", workspace)
        val result =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"index.html","contents":"<!doctype html><html><head><link href=\"./styles.css\" rel=\"stylesheet\"></head><body><h1>倒数</h1><script src=\"./main.js\"></script></body></html>"}""",
                workspace,
            )
        assertFalse(result.isError)
        assertTrue(workspace.file("index.html")!!.contains("styles.css"))
    }

    @Test
    fun minicpm2bFinishRejectsEmptyStarterWithFenceCopy() {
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
                tools = setOf("finish"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                packId = StudioLoopDecide.MINICPM2B_PACK_ID,
            )
        val result = StudioAgentTools.executeDataTool("finish", """{"summary":"已完成"}""", workspace)
        assertTrue(result.isError)
        assertTrue(result.content.contains("围栏贴齐"))
        assertFalse(workspace.finished)
    }

    @Test
    fun minicpm2bWriteAllowsSiblingStyles() {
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
                tools = setOf("read_file", "write_file"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                packId = StudioLoopDecide.MINICPM2B_PACK_ID,
            )
        StudioAgentTools.executeDataTool("read_file", """{"path":"index.html"}""", workspace)
        val result =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"index.html","contents":"<!doctype html><html><head><link href=\"./styles.css\" rel=\"stylesheet\"></head><body><h1>倒数</h1><script src=\"./main.js\"></script></body></html>"}""",
                workspace,
            )
        assertFalse(result.isError)
        assertTrue(workspace.file("index.html")!!.contains("styles.css"))
    }

    @Test
    fun slimPackWritesPrefabStarterWithoutRead() {
        val workspace =
            StudioWorkspace(
                files =
                    mutableMapOf(
                        "index.html" to
                            """<main id="app" data-pocket-empty-starter="1"><h1>x</h1><p>hint</p></main>""",
                        "styles.css" to StudioEmptyStarter.STARTER_CSS,
                        "main.js" to "console.log('Sepzok app ready')",
                    ),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("write_file"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                packId = StudioLoopDecide.SUITE_PACK_ID,
            )
        val html =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"index.html","contents":"<!doctype html><html><body><h1>倒数</h1></body></html>"}""",
                workspace,
            )
        assertFalse(html.isError)
        val css =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"styles.css","contents":":root { --primary: #4caf50; }"}""",
                workspace,
            )
        assertFalse(css.isError)
        val js =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"main.js","contents":"function startCountdown() {}"}""",
                workspace,
            )
        assertFalse(js.isError)
    }

    @Test
    fun officialAppAllowsUnreadStarterOverwrite() {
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
                tools = setOf("write_file"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                packId = "official.app",
            )
        val result =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"index.html","contents":"<!doctype html><html><body><h1>倒数</h1></body></html>"}""",
                workspace,
            )
        assertFalse(result.isError)
        assertTrue(workspace.file("index.html")!!.contains("倒数"))
    }

    @Test
    fun officialAppStillRequiresReadAfterRealPage() {
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("index.html" to "<!doctype html><html><body><h1>倒数</h1></body></html>"),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("write_file"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                packId = "official.app",
            )
        val result =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"index.html","contents":"<!doctype html><html><body><h1>二</h1></body></html>"}""",
                workspace,
            )
        assertTrue(result.isError)
        assertTrue(result.content.contains("read_file"))
    }

    @Test
    fun writeTreatsIndexWithoutLoadableBodyAsCreate() {
        val phantom =
            object : StudioFileBackend {
                override fun read(path: String): String? = null

                override fun exists(path: String): Boolean = false

                override fun write(path: String, body: String) {}

                override fun delete(path: String) {}

                override fun list(): List<StudioWorkspaceCrossing.IndexEntry> =
                    listOf(StudioWorkspaceCrossing.IndexEntry("index.html", 466))
            }
        val workspace =
            StudioWorkspace(
                files = mutableMapOf(),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("write_file", "read_file", "list_files"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                packId = "official.app",
            )
        workspace.workingSet.backend = phantom
        val listed = StudioAgentTools.executeDataTool("list_files", "{}", workspace)
        assertFalse(listed.content.contains("index.html"))
        val missing = StudioAgentTools.executeDataTool("read_file", """{"path":"index.html"}""", workspace)
        assertTrue(missing.isError)
        val result =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"index.html","contents":"<!doctype html><html><body><h1>光影</h1></body></html>"}""",
                workspace,
            )
        assertFalse(result.isError)
        assertTrue(workspace.file("index.html")!!.contains("光影"))
    }

    @Test
    fun writeFileRejectsImportmapAndEsmThree() {
        val workspace = fileWorkspace()
        StudioAgentTools.executeDataTool("read_file", """{"path":"index.html"}""", workspace)
        val html =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"index.html","contents":"<script type=\"importmap\">{ \"imports\": { \"three\": \"https://unpkg.com/three@0.160.0/build/three.module.js\" } }</script><script type=\"module\" src=\"./main.js\"></script>"}""",
                workspace,
            )
        assertTrue(html.isError)
        assertTrue(html.content.contains("lib/three.min.js"))
        assertEquals("<!doctype html><title>ok</title>", workspace.files["index.html"])

        val js =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"geom.js","contents":"import * as THREE from 'three'\n"}""",
                workspace,
            )
        assertTrue(js.isError)
        assertTrue(js.content.contains("about:srcdoc"))
        assertNull(workspace.files["geom.js"])

        val classic =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"boot.js","contents":"if (typeof THREE === 'undefined') { throw new Error('Three.js 未加载') }\n"}""",
                workspace,
            )
        assertFalse(classic.isError)
        assertTrue(workspace.files.containsKey("boot.js"))
    }

    @Test
    fun writeFileVoxelRejectsThreeJsWithRuntimeHint() {
        val workspace =
            StudioWorkspace(
                files =
                    mutableMapOf(
                        "index.html" to "<!doctype html><title>ok</title>",
                    ),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("read_file", "write_file"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "voxel",
                packId = "official.voxel",
            )
        StudioAgentTools.executeDataTool("read_file", """{"path":"index.html"}""", workspace)
        val html =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"index.html","contents":"<script type=\"importmap\">{ \"imports\": { \"three\": \"https://unpkg.com/three@0.160.0/build/three.module.js\" } }</script>"}""",
                workspace,
            )
        assertTrue(html.isError)
        assertTrue(html.content.contains("voxel-runtime"))
        assertFalse(html.content.contains("lib/three.min.js"))
    }

    @Test
    fun checkPreviewRejectsImportmapWithoutRunner() {
        val workspace = fileWorkspace()
        workspace.files["index.html"] =
            """<script type="importmap">{ "imports": { "three": "https://unpkg.com/three@0.160.0/build/three.module.js" } }</script><script type="module" src="./main.js"></script>"""
        val result = StudioAgentTools.executeDataTool("check_preview", "{}", workspace)
        assertTrue(result.isError)
        assertTrue(result.content.contains("lib/three.min.js"))
        assertFalse(workspace.lastPreviewCheckOk)
    }

    @Test
    fun checkPreviewRejectsVoxelMarkerWithoutIsland() {
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("voxel.json" to """{"format":"pvox"}"""),
                entry = "voxel.json",
                name = "island",
                description = "",
                tools = setOf("check_preview"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "voxel",
                packId = "official.voxel",
            )
        val result = StudioAgentTools.executeDataTool("check_preview", "{}", workspace)
        assertTrue(result.isError)
        assertTrue(result.content.contains("空白起始世界"))
        assertFalse(workspace.lastPreviewCheckOk)
    }

    @Test
    fun checkPreviewPassesWorldPvoxWithoutOverlay() {
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("world.pvox" to "x"),
                entry = "world.pvox",
                name = "island",
                description = "",
                tools = setOf("check_preview"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "voxel",
                packId = "official.voxel",
            )
        val result = StudioAgentTools.executeDataTool("check_preview", "{}", workspace)
        assertFalse(result.isError)
        assertTrue(result.content.contains("预览通过"))
        assertTrue(workspace.lastPreviewCheckOk)
        assertFalse(workspace.lastPreviewUnsupported)
    }

    @Test
    fun checkPreviewRejectsEmptyStarterOnVoxelPack() {
        val workspace =
            StudioWorkspace(
                files =
                    mutableMapOf(
                        "index.html" to
                            """<main id="app" data-pocket-empty-starter="1"><h1>x</h1><p>hint</p></main>""",
                        "styles.css" to StudioEmptyStarter.STARTER_CSS,
                        "main.js" to "console.log('Sepzok app ready')",
                    ),
                entry = "index.html",
                name = "island",
                description = "",
                tools = setOf("check_preview"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "voxel",
                packId = "official.voxel",
            )
        val result = StudioAgentTools.executeDataTool("check_preview", "{}", workspace)
        assertTrue(result.content, result.isError)
        assertTrue(result.content.contains("空白起始世界"))
        assertFalse(workspace.lastPreviewCheckOk)
    }

    @Test
    fun voxelFinishRejectsEmptyStarterIsland() {
        val workspace =
            StudioWorkspace(
                files =
                    mutableMapOf(
                        "index.html" to
                            """<main id="app" data-pocket-empty-starter="1"><h1>x</h1><p>hint</p></main>""",
                        "styles.css" to StudioEmptyStarter.STARTER_CSS,
                        "main.js" to "console.log('Sepzok app ready')",
                    ),
                entry = "index.html",
                name = "island",
                description = "",
                tools = setOf("finish"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "voxel",
                packId = "official.voxel",
            )
        val blocked =
            StudioAgentTools.executeDataTool("finish", """{"summary":"宫殿小岛搭好了"}""", workspace)
        assertTrue(blocked.isError)
        assertTrue(blocked.content.contains("空白起始世界"))
        assertFalse(workspace.finished)

        workspace.putFile("voxel.json", """{"format":"pvox"}""")
        val markerOnly =
            StudioAgentTools.executeDataTool("finish", """{"summary":"只有标记"}""", workspace)
        assertTrue(markerOnly.isError)
        assertTrue(markerOnly.content.contains("空白起始世界"))
        assertFalse(workspace.finished)

        workspace.putFile("hud.js", """document.body.innerHTML = "<p class='wz-panel'>落叶</p>";""")
        val hudOnly =
            StudioAgentTools.executeDataTool("finish", """{"summary":"只有 HUD"}""", workspace)
        assertTrue(hudOnly.isError)
        assertTrue(hudOnly.content.contains("空白起始世界"))
        assertFalse(workspace.finished)

        workspace.putFile(
            "main.js",
            "(async function () { const world = await sepzok.voxel.current(); await world.placeStamp({ kind: 'tree', style: 'oak', origin: [0, 0, 0] }); })();\n",
        )
        val noLookAt =
            StudioAgentTools.executeDataTool("finish", """{"summary":"没对准"}""", workspace)
        assertTrue(noLookAt.isError)
        assertTrue(noLookAt.content.contains("lookAt"))
        assertFalse(workspace.finished)

        workspace.putFile(
            "main.js",
            "(async function () { const world = await sepzok.voxel.current(); await world.placeStamp({ kind: 'tree', style: 'oak', origin: [0, 0, 0] }); await world.lookAt({ origin: { x: 0, y: 6, z: 0 } }); })();\n",
        )
        workspace.requestedCapabilitiesJson = """[{"connectionId":"sepzok-voxel","capabilities":["world"]}]"""
        workspace.mutatedThisRun = true
        val noIcon =
            StudioAgentTools.executeDataTool("finish", """{"summary":"已搭岛"}""", workspace)
        assertTrue(noIcon.isError)
        assertTrue(noIcon.content.contains("还没勾：图标"))
        assertFalse(workspace.finished)
        workspace.createPlanJson =
            JSONObject()
                .put("goal", "宫殿小岛")
                .put("name", "宫殿小岛")
                .put(
                    "icon",
                    JSONObject()
                        .put("kind", "catalog")
                        .put("id", "home")
                        .put("color", "#f0f5f2")
                        .put("background", "#0f766e"),
                )
                .put(
                    "items",
                    JSONArray()
                        .put(
                            JSONObject()
                                .put("id", "i1")
                                .put("label", "能走上去看风景")
                                .put("status", "done"),
                        ),
                )
                .toString()
        val ok = StudioAgentTools.executeDataTool("finish", """{"summary":"已搭岛"}""", workspace)
        assertFalse(ok.content, ok.isError)
        assertTrue(workspace.finished)
    }

    @Test
    fun writeFileNeverDeclaresHostCapabilities() {
        val workspace = fileWorkspace()
        val written =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"play.js","content":"sepzok.motion.start()\n"}""",
                workspace,
            )
        assertTrue(written.content, !written.isError)
        // Declarations come from set_meta only; the host never infers them from code.
        assertNull(workspace.requestedCapabilitiesJson)
    }

    @Test
    fun setMetaDeclaresRequestedCapabilitiesWithOptional() {
        val workspace = fileWorkspace()
        val ok =
            StudioAgentTools.executeDataTool(
                "set_meta",
                """{"requestedCapabilities":[{"connectionId":"sepzok-speech","capabilities":["speech_synthesis"],"description":"最后十秒报数","optional":true}]}""",
                workspace,
            )
        assertFalse(ok.content, ok.isError)
        val row = org.json.JSONArray(workspace.requestedCapabilitiesJson!!).getJSONObject(0)
        assertEquals("sepzok-speech", row.getString("connectionId"))
        assertTrue(row.getBoolean("optional"))
        val cleared =
            StudioAgentTools.executeDataTool("set_meta", """{"requestedCapabilities":null}""", workspace)
        assertFalse(cleared.content, cleared.isError)
        assertEquals("[]", workspace.requestedCapabilitiesJson)
        val bad =
            StudioAgentTools.executeDataTool("set_meta", """{"requestedCapabilities":[]}""", workspace)
        assertTrue(bad.isError)
    }

    @Test
    fun updateAppSpecStoresPurposeWithoutSourcePaths() {
        val workspace = fileWorkspace()
        val ok =
            StudioExtraTools.execute(
                "update_app_spec",
                """{"purpose":"按住吸气、松开下沉的小游戏","usage":"按住屏幕上浮"}""",
                workspace,
            )
        assertTrue(ok.content, !ok.isError)
        assertTrue(workspace.appSpecJson!!.contains("按住吸气"))
        assertTrue(!workspace.appSpecJson!!.contains("write_file"))
        val empty = fileWorkspace()
        val dump =
            StudioExtraTools.execute(
                "update_app_spec",
                """{"purpose":"write_file index.html"}""",
                empty,
            )
        assertTrue(dump.isError)
    }

    @Test
    fun updateCreatePlanWritesNameOntoWorkspace() {
        val workspace = fileWorkspace()
        val set =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"plan":["按住上浮","松手下落"],"name":"负压气球","icon":{"id":"wallet","color":"#f0f5f2","background":"#0f766e"}}""",
                workspace,
            )
        assertTrue(set.content, !set.isError)
        assertEquals("负压气球", workspace.name)
        assertTrue(workspace.iconJson!!.contains("wallet"))
    }

    @Test
    fun updateCreatePlanCopiesProvideAndInvokeActions() {
        val workspace = fileWorkspace()
        val set =
            StudioExtraTools.execute(
                "update_create_plan",
                """{"plan":["暴露记一笔给其它应用调用","打开就能记"],"name":"随手记","provideActions":true,"invokeActions":[{"connectionId":"pkg:notes","name":"write","label":"记一笔"}]}""",
                workspace,
            )
        assertTrue(set.content, !set.isError)
        val plan = JSONObject(workspace.createPlanJson!!)
        assertTrue(plan.optBoolean("provideActions"))
        val invoke = plan.getJSONArray("invokeActions")
        assertEquals(1, invoke.length())
        assertEquals("pkg:notes", invoke.getJSONObject(0).optString("connectionId"))
        assertEquals("write", invoke.getJSONObject(0).optString("name"))
        assertTrue(set.content.contains("已勾可供调用"))
        assertTrue(set.content.contains("记一笔"))
        val md = workspace.file("plans/1.md")!!
        assertTrue(md.contains("provideActions: true"))
        assertTrue(md.contains("invokeActions:"))
        val parsed = StudioPlanFiles.parseTaskPlan(md, null)
        assertTrue(parsed.optBoolean("provideActions"))
        val parsedInvoke = parsed.getJSONArray("invokeActions")
        assertEquals(1, parsedInvoke.length())
        assertEquals("pkg:notes", parsedInvoke.getJSONObject(0).optString("connectionId"))
        assertEquals("write", parsedInvoke.getJSONObject(0).optString("name"))
        assertEquals("记一笔", parsedInvoke.getJSONObject(0).optString("label"))
    }
}
