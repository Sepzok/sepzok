package app.sepzok.runtime.studio

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.File

class StudioCreateReplayLabTest {
    private fun promoDoc(id: String = "promo-s1-rest", appId: String = "app-promo-a"): String =
        """
        {"format":"sepzap-studio-loop-fixture","id":"$id","appId":"$appId","phases":{"plan":{"llm":[{"content":"","tool_calls":[{"id":"c1","type":"function","function":{"name":"update_create_plan","arguments":"{}"}}],"finish_reason":"stop"}]},"layout":{"llm":[]},"layoutIterate":{"llm":[]},"fill":{"llm":[]},"fillIterate":{"llm":[]}},"noTools":{"intent":{},"ideas":[{"title":"组间计时","goal":"rest"}],"brief":{"recap":"rest"}}}
        """.trimIndent()

    @Test
    fun releaseBuildPlaysPromoDocumentAndRejectsLab() {
        val boundApp = "app-promo-a"
        StudioCreateReplayLab.setProductDocument(promoDoc(appId = boundApp))
        try {
            assertTrue(StudioCreateReplayLab.allowed(false))
            val chat =
                StudioCreateReplayLab.takeChat(
                    boundApp,
                    listOf(StudioLlmMessage("user", "组间休息一分半")),
                    setOf("update_create_plan"),
                )!!
            assertTrue(chat.toolCalls.any { it.name == "update_create_plan" })
        } finally {
            StudioCreateReplayLab.clear()
        }
        try {
            StudioCreateReplayLab.set("expense-v1", null, debug = false)
            fail("expected debug-only")
        } catch (e: IllegalStateException) {
            assertTrue(e.message!!.contains("debug only"))
        }
    }

    @Test
    fun productDocumentScopedToBoundAppId() {
        val boundApp = "app-promo-a"
        StudioCreateReplayLab.setProductDocument(promoDoc(appId = boundApp))
        try {
            assertNotNull(
                StudioCreateReplayLab.takeChat(
                    boundApp,
                    listOf(StudioLlmMessage("user", "组间休息一分半")),
                    setOf("update_create_plan"),
                ),
            )
            assertNull(
                StudioCreateReplayLab.takeChat(
                    "app-other-b",
                    listOf(StudioLlmMessage("user", "组间休息一分半")),
                    setOf("update_create_plan"),
                ),
            )
            assertNull(
                StudioCreateReplayLab.takeChat(
                    null,
                    listOf(StudioLlmMessage("user", "组间休息一分半")),
                    setOf("update_create_plan"),
                ),
            )
            assertNotNull(
                StudioCreateReplayLab.takeOneshot(
                    boundApp,
                    "你为轻应用想一条可立刻动手做的想法。",
                    "财经",
                ),
            )
            assertNull(
                StudioCreateReplayLab.takeOneshot(
                    "app-other-b",
                    "你为轻应用想一条可立刻动手做的想法。",
                    "财经",
                ),
            )
        } finally {
            StudioCreateReplayLab.clear()
        }
    }

    @Test
    fun promoDocumentWithoutAppIdRejected() {
        val doc =
            promoDoc().replace("\"appId\":\"app-promo-a\",", "")
        try {
            StudioCreateReplayLab.setProductDocument(doc)
            fail("expected missing appId")
        } catch (e: IllegalArgumentException) {
            assertTrue(e.message!!.contains("appId"))
        } finally {
            StudioCreateReplayLab.clear()
        }
        try {
            StudioCreateReplayLab.setProductDocument(promoDoc(appId = "   "))
            fail("expected blank appId")
        } catch (e: IllegalArgumentException) {
            assertTrue(e.message!!.contains("appId"))
        } finally {
            StudioCreateReplayLab.clear()
        }
    }

    @Test
    fun clearStopsReplayForBoundApp() {
        val boundApp = "app-promo-a"
        StudioCreateReplayLab.setProductDocument(promoDoc(appId = boundApp))
        StudioCreateReplayLab.clear()
        assertNull(
            StudioCreateReplayLab.takeChat(
                boundApp,
                listOf(StudioLlmMessage("user", "组间休息一分半")),
                setOf("update_create_plan"),
            ),
        )
    }

    @Test
    fun productReplayActiveWhileBound() {
        val boundApp = "app-promo-a"
        assertTrue(!StudioCreateReplayLab.isProductReplayActive())
        StudioCreateReplayLab.setProductDocument(promoDoc(appId = boundApp))
        try {
            assertTrue(StudioCreateReplayLab.isProductReplayActive())
            assertTrue(StudioCreateReplayLab.servesProductApp(boundApp))
            assertTrue(!StudioCreateReplayLab.servesProductApp("other-app"))
        } finally {
            StudioCreateReplayLab.clear()
        }
        assertTrue(!StudioCreateReplayLab.isProductReplayActive())
    }

    @Test
    fun pickToolPhaseMapsEditedPlanConfirmToLayout() {
        val boundApp = "app-promo-a"
        StudioCreateReplayLab.setProductDocument(promoDoc(appId = boundApp))
        try {
            val phaseMethod =
                StudioCreateReplayLab::class.java.getDeclaredMethod(
                    "pickToolPhase",
                    String::class.java,
                )
            phaseMethod.isAccessible = true
            assertEquals("layout", phaseMethod.invoke(StudioCreateReplayLab, "按改过的清单继续做"))
            assertEquals("layout", phaseMethod.invoke(StudioCreateReplayLab, "Apply this plan"))
        } finally {
            StudioCreateReplayLab.clear()
        }
    }

    @Test
    fun productReplayRejectsEmptyWriteAndEditLikeLiveRun() {
        val boundApp = "app-promo-empty"
        StudioCreateReplayLab.setProductDocument(promoDoc(appId = boundApp))
        val workspace =
            StudioWorkspace(
                files =
                    mutableMapOf(
                        "index.html" to
                            """<main id="app" data-pocket-empty-starter="1"><h1>x</h1></main>""",
                    ),
                entry = "index.html",
                name = "t",
                description = "",
                tools = setOf("write_file", "edit_file"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
            )
        try {
            val emptyWrite =
                StudioAgentTools.executeDataTool(
                    "write_file",
                    """{"path":"","contents":""}""",
                    workspace,
                )
            assertTrue(emptyWrite.isError)
            val missingPair =
                StudioAgentTools.executeDataTool(
                    "edit_file",
                    """{"path":"index.html"}""",
                    workspace,
                )
            assertTrue(missingPair.isError)
        } finally {
            StudioCreateReplayLab.clear()
        }
    }

    @Test
    fun productReplayPreservesLengthAndContinuesAfterRejectedFinish() {
        val boundApp = "app-promo-faithful"
        val doc =
            """
            {"format":"sepzap-studio-loop-fixture","id":"promo-s1-rest","appId":"$boundApp","phases":{"plan":{"llm":[]},"layout":{"llm":[
              {"content":"","tool_calls":[{"id":"c1","type":"function","function":{"name":"write_file","arguments":"{\"path\":\"a.js\""}}],"finish_reason":"length"},
              {"content":"","tool_calls":[{"id":"c2","type":"function","function":{"name":"finish","arguments":"{\"summary\":\"early\"}"}}],"finish_reason":"tool_calls"},
              {"content":"","tool_calls":[{"id":"c3","type":"function","function":{"name":"finish","arguments":"{\"summary\":\"done\"}"}}],"finish_reason":"tool_calls"}
            ]},"layoutIterate":{"llm":[]},"fill":{"llm":[]},"fillIterate":{"llm":[]}},"noTools":{"intent":{},"ideas":[{"title":"组间计时","goal":"rest"}],"brief":{"recap":"rest"}}}
            """.trimIndent()
        StudioCreateReplayLab.setProductDocument(doc)
        try {
            val msgs = listOf(StudioLlmMessage("user", "按这份计划开始做。"))
            val tools = setOf("write_file", "finish")
            val first = StudioCreateReplayLab.takeChat(boundApp, msgs, tools)!!
            assertEquals("length", first.finishReason)
            val second = StudioCreateReplayLab.takeChat(boundApp, msgs, tools)!!
            assertEquals("finish", second.toolCalls.first().name)
            val third = StudioCreateReplayLab.takeChat(boundApp, msgs, tools)!!
            assertEquals("finish", third.toolCalls.first().name)
            assertTrue(third.toolCalls.first().arguments.contains("done"))
        } finally {
            StudioCreateReplayLab.clear()
        }
    }

    @Test
    fun productReplayKeepsRunPhaseAcrossMidRunLengthContinuationNudge() {
        val boundApp = "app-promo-nudge"
        val doc =
            """
            {"format":"sepzap-studio-loop-fixture","id":"promo-s3-ledger","appId":"$boundApp","phases":{"plan":{"llm":[]},"layout":{"llm":[]},"layoutIterate":{"llm":[
              {"content":"","tool_calls":[],"finish_reason":"length"},
              {"content":"","tool_calls":[{"id":"c2","type":"function","function":{"name":"finish","arguments":"{\"summary\":\"ok\"}"}}],"finish_reason":"tool_calls"}
            ]},"fill":{"llm":[]},"fillIterate":{"llm":[]}},"noTools":{"intent":{},"ideas":[{"title":"记花销","goal":"spend"}],"brief":{"recap":"spend"}}}
            """.trimIndent()
        StudioCreateReplayLab.setProductDocument(doc)
        try {
            val tools = setOf("finish")
            val opening = StudioLlmMessage("user", "请按这些意见改：加一个咖啡分类。\n\n【工作区提示】\nindex.html")
            val first = StudioCreateReplayLab.takeChat(boundApp, listOf(opening), tools)!!
            assertEquals("length", first.finishReason)
            val withNudge =
                listOf(
                    opening,
                    StudioLlmMessage("user", "上一轮输出因过长被截断，请继续。"),
                )
            val second = StudioCreateReplayLab.takeChat(boundApp, withNudge, tools)!!
            assertEquals("finish", second.toolCalls.first().name)
        } finally {
            StudioCreateReplayLab.clear()
        }
    }

    @Test
    fun productReplayWrapsHostRunnersOnlyForBoundApp() {
        val boundApp = "app-promo-runners"
        StudioCreateReplayLab.setProductDocument(promoDoc(appId = boundApp))
        val basePreview =
            object : StudioPreviewRunner {
                override fun run(
                    workspace: StudioWorkspace,
                    entry: String,
                    waitMs: Int,
                ): StudioPreviewResult = StudioPreviewResult(ok = false, errors = listOf("base"))
            }
        try {
            assertTrue(StudioCreateReplayLab.previewRunner(boundApp, basePreview) !== basePreview)
            assertTrue(StudioCreateReplayLab.previewRunner("other-app", basePreview) === basePreview)
            assertTrue(StudioCreateReplayLab.previewRunner(null, basePreview) === basePreview)
        } finally {
            StudioCreateReplayLab.clear()
        }
    }

    @Test
    fun releaseBuildCannotInstall() {
        try {
            StudioCreateReplayLab.set("expense-v1", null, debug = false)
            fail("expected debug-only")
        } catch (e: IllegalStateException) {
            assertTrue(e.message!!.contains("debug only"))
        } finally {
            StudioCreateReplayLab.clear()
        }
    }

    @Test
    fun oneshotAndLayoutTurnsComeFromReplayJson() {
        StudioCreateReplayLab.set("expense-v1", null, debug = true)
        try {
            val idea =
                StudioCreateReplayLab.takeOneshot(
                    null,
                    "你为随造轻应用想一条可立刻动手做的想法。",
                    "财经",
                )
            assertTrue(idea!!.contains("记花销"))
            val chat =
                StudioCreateReplayLab.takeChat(
                    null,
                    listOf(StudioLlmMessage("user", "记花销，能加一笔和看合计")),
                    setOf("update_create_plan", "write_file"),
                )!!
            assertTrue(chat.toolCalls.any { it.name == "update_create_plan" })
            assertTrue(chat.toolCalls.none { it.name == "write_file" })
            val again =
                StudioCreateReplayLab.takeChat(
                    null,
                    listOf(StudioLlmMessage("user", "记花销，能加一笔和看合计")),
                    setOf("read_file", "write_file"),
                )!!
            assertTrue(again.toolCalls.any { it.name == "write_file" })
            val layout =
                StudioCreateReplayLab.takeChat(
                    null,
                    listOf(
                        StudioLlmMessage(
                            "user",
                            "The user changed direction.\n按这份计划开始做。立刻写应用文件。",
                        ),
                    ),
                    setOf("read_file", "write_file"),
                )!!
            assertTrue(layout.toolCalls.isEmpty())
        } finally {
            StudioCreateReplayLab.clear()
        }
    }

    @Test
    fun debugLabReplayIgnoresWrongAppId() {
        StudioCreateReplayLab.set("expense-v1", null, debug = true)
        try {
            val chat =
                StudioCreateReplayLab.takeChat(
                    "unrelated-app",
                    listOf(StudioLlmMessage("user", "记花销，能加一笔和看合计")),
                    setOf("update_create_plan", "write_file"),
                )
            assertNotNull(chat)
            assertTrue(chat!!.toolCalls.any { it.name == "update_create_plan" })
        } finally {
            StudioCreateReplayLab.clear()
        }
    }

    @Test
    fun inactiveLabDoesNotIntercept() {
        StudioCreateReplayLab.clear()
        assertEquals(
            null,
            StudioCreateReplayLab.takeChat(
                null,
                listOf(StudioLlmMessage("user", "hi")),
                setOf("read_file"),
            ),
        )
        assertEquals(null, StudioCreateReplayLab.takeOneshot(null, "sys", "user"))
    }

    @Test
    fun fillIterateBeatsWorkspaceHintSubstring() {
        StudioCreateReplayLab.set("expense-v1", null, debug = true)
        try {
            val user =
                """请据此继续修改应用，不要当作全新需求。合计大一点

【工作区提示】当前文件：index.html；入口：index.html。
若要改应用：用工具读写。空应用一轮做完可用的第一版，不要先只做版面再停下来问。"""
            val chat =
                StudioCreateReplayLab.takeChat(
                    null,
                    listOf(StudioLlmMessage("user", user)),
                    setOf("read_file", "write_file"),
                )!!
            val write =
                chat.toolCalls.firstOrNull { it.name == "write_file" }
                    ?: error("expected write_file")
            val args = JSONObject(write.arguments)
            assertEquals("styles.css", args.getString("path"))
            val css = args.getString("contents")
            // The edit enlarges the total while preserving the preceding title edit.
            fun fontSize(selector: String): String? =
                Regex("""(?m)^\s*${Regex.escape(selector)}\s*\{[^}]*?font-size:\s*([^;\s}]+)""")
                    .find(css)?.groupValues?.get(1)
            assertEquals("1.65rem", fontSize(".sum"))
            assertEquals("1.75rem", fontSize("h1"))
        } finally {
            StudioCreateReplayLab.clear()
        }
    }

    @Test
    fun unusablePlanStartPromptStaysOnPlanNotLayoutIterate() {
        StudioCreateReplayLab.set("expense-v1", null, debug = true)
        try {
            val user =
                """用户要开始做，但任务计划还不能勾。
先写 plans/1.md（或 update_create_plan）至少两条能勾的步骤，加上名称/图标，然后停下。宿主接着发出开工提示，不要再写第二份计划。不要 ask_user 问要不要开始。先不要写应用文件。"""
            val chat =
                StudioCreateReplayLab.takeChat(
                    null,
                    listOf(StudioLlmMessage("user", user)),
                    setOf("update_create_plan", "write_file"),
                )!!
            assertTrue(chat.toolCalls.any { it.name == "update_create_plan" })
            assertTrue(chat.toolCalls.none { it.name == "write_file" })
        } finally {
            StudioCreateReplayLab.clear()
        }
    }

    @Test
    fun planQueueExhaustedAdvancesToLayoutOnSameUserTurn() {
        StudioCreateReplayLab.set("expense-v1", null, debug = true)
        try {
            val user = "记花销，能加一笔和看合计"
            val tools = setOf("update_create_plan", "read_file", "write_file")
            val first =
                StudioCreateReplayLab.takeChat(
                    null,
                    listOf(StudioLlmMessage("user", user)),
                    tools,
                )!!
            assertTrue(first.toolCalls.any { it.name == "update_create_plan" })
            val second =
                StudioCreateReplayLab.takeChat(
                    null,
                    listOf(StudioLlmMessage("user", user)),
                    tools,
                )!!
            assertTrue(second.toolCalls.any { it.name == "write_file" })
        } finally {
            StudioCreateReplayLab.clear()
        }
    }

    @Test
    fun confirmedPlanStartUsesLayoutEvenIfWorkspaceHintRepeats() {
        StudioCreateReplayLab.set("expense-v1", null, debug = true)
        try {
            val chat =
                StudioCreateReplayLab.takeChat(
                    null,
                    listOf(StudioLlmMessage("user", "按这份计划开始做。立刻写应用文件。")),
                    setOf("read_file", "write_file"),
                )!!
            assertTrue(chat.toolCalls.any { it.name == "read_file" || it.name == "write_file" })
            val hinted =
                StudioCreateReplayLab.takeChat(
                    null,
                    listOf(
                        StudioLlmMessage(
                            "user",
                            """记花销，能加一笔和看合计

【工作区提示】按这份计划开始做。立刻写应用文件。""",
                        ),
                    ),
                    setOf("update_create_plan", "write_file"),
                )!!
            assertTrue(hinted.toolCalls.any { it.name == "update_create_plan" })
        } finally {
            StudioCreateReplayLab.clear()
        }
    }

    @Test
    fun studioAgentLlmPassesAppIdIntoReplayLab() {
        val root = findAndroidAppSrc() ?: error("Android app src not found")
        val llm = File(root, "main/java/app/sepzok/runtime/studio/StudioAgentLlm.kt").readText()
        assertTrue(llm.contains("takeChat(appId"))
        assertTrue(llm.contains("takeOneshot(appId"))
        val core = File(root, "main/java/app/sepzok/runtime/studio/StudioAgentCore.kt").readText()
        assertTrue(core.contains("appId = state.appId"))
        assertTrue(core.contains("syntaxChecker = toolHost"))
    }

    @Test
    fun writeAndEditEnforceSyntaxGateAndUnreadAppendRule() {
        val fakeChecker =
            StudioScriptSyntaxChecker { source, _ ->
                if (source.contains("BROKEN_SYNTAX")) "Unexpected identifier 'save'" else null
            }
        val workspace =
            StudioWorkspace(
                files =
                    mutableMapOf(
                        "index.html" to "<!doctype html><html><body></body></html>",
                        "styles.css" to "body{margin:0}\n",
                        "render.js" to "function render() { return 1; }\n",
                    ),
                entry = "index.html",
                name = "记花销",
                description = "",
                tools = setOf("read_file", "write_file", "edit_file"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
            )

        // 1. Unread append on existing file must be rejected (parity with JS assertReadBeforeModify).
        val unreadAppend =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"styles.css","append":true,"contents":".extra{color:red}\n"}""",
                workspace,
                syntaxChecker = fakeChecker,
            )
        assertTrue(unreadAppend.isError)
        assertTrue(unreadAppend.content.contains("read_file"))
        assertEquals("body{margin:0}\n", workspace.file("styles.css"))

        // After read_file, append succeeds.
        assertTrue(!StudioAgentTools.executeDataTool("read_file", """{"path":"styles.css"}""", workspace).isError)
        val okAppend =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"styles.css","append":true,"contents":".extra{color:red}\n"}""",
                workspace,
                syntaxChecker = fakeChecker,
            )
        assertTrue(!okAppend.isError)
        assertEquals("body{margin:0}\n.extra{color:red}\n", workspace.file("styles.css"))

        // 2. edit_file with broken JS syntax must be rejected and preserve original render.js.
        assertTrue(!StudioAgentTools.executeDataTool("read_file", """{"path":"render.js"}""", workspace).isError)
        val badEdit =
            StudioAgentTools.executeDataTool(
                "edit_file",
                """{"path":"render.js","old_string":"return 1;","new_string":"BROKEN_SYNTAX"}""",
                workspace,
                syntaxChecker = fakeChecker,
            )
        assertTrue(badEdit.isError)
        assertTrue(badEdit.content.contains("语法错误"))
        assertEquals("function render() { return 1; }\n", workspace.file("render.js"))

        // 3. write_file (non-append) with broken JS syntax is rejected; append=true lands chunk with continuation receipt.
        val badWrite =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"bad.js","contents":"BROKEN_SYNTAX"}""",
                workspace,
                syntaxChecker = fakeChecker,
            )
        assertTrue(badWrite.isError)
        assertNull(workspace.file("bad.js"))

        val partialAppend =
            StudioAgentTools.executeDataTool(
                "write_file",
                """{"path":"render.js","append":true,"contents":"// BROKEN_SYNTAX"}""",
                workspace,
                syntaxChecker = fakeChecker,
            )
        assertTrue(!partialAppend.isError)
        assertTrue(partialAppend.content.contains("语法尚未通过"))

        // 4. StudioScriptSyntaxGate checks classic inline <script> in .html and skips application/json.
        StudioScriptSyntaxGate.assertFile(
            "index.html",
            """<script type="application/json">BROKEN_SYNTAX</script><script>var ok = 1;</script>""",
            fakeChecker,
        )
        try {
            StudioScriptSyntaxGate.assertFile(
                "index.html",
                """<script>BROKEN_SYNTAX</script>""",
                fakeChecker,
            )
            fail("expected syntax error on classic inline script")
        } catch (e: IllegalStateException) {
            assertTrue(e.message!!.contains("语法错误"))
        }
    }

    private fun findAndroidAppSrc(): File? {
        var dir = File(".").absoluteFile
        repeat(8) {
            val nested = File(dir, "apps/mobile-shell/android/app/src")
            val local = File(dir, "src")
            when {
                File(nested, "main/java/app/sepzok/runtime/MainActivity.kt").isFile -> return nested
                File(local, "main/java/app/sepzok/runtime/MainActivity.kt").isFile -> return local
            }
            dir = dir.parentFile ?: return null
        }
        return null
    }
}