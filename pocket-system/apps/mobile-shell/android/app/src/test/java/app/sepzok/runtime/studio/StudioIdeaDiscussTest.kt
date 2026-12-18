package app.sepzok.runtime.studio

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioIdeaDiscussTest {
    @Test
    fun updateIdeaReturnsTitleAndGoal() {
        val workspace = discussWorkspace()
        val result =
            StudioExtraTools.execute(
                "update_idea",
                """{"title":"喝水倒计时","goal":"到点提醒并倒数"}""",
                workspace,
            )
        assertFalse(result.isError)
        val card = JSONObject(result.content)
        assertEquals("喝水倒计时", card.getString("title"))
        assertEquals("到点提醒并倒数", card.getString("goal"))
    }

    @Test
    fun updateIdeaNeedsTitleAndGoal() {
        val workspace = discussWorkspace()
        val result = StudioExtraTools.execute("update_idea", "{}", workspace)
        assertTrue(result.isError)
        assertTrue(result.content.contains("title"))
    }

    @Test
    fun writeFileBlockedUntilPlanConfirmed() {
        val workspace = discussWorkspace(active = true)
        workspace.createPlanJson =
            JSONObject()
                .put("goal", "喝水提醒")
                .put("revision", 1)
                .toString()
        val blocked =
            StudioAgentTools.dispatch(
                "write_file",
                """{"path":"notes.js","contents":"const n = 1\n"}""",
                workspace,
            )
        assertTrue(blocked.isError)
        assertTrue(blocked.content.contains("update_create_plan"))
        assertFalse(workspace.hasFile("notes.js"))

        val adopted = StudioExtraTools.execute("adopt_idea", "{}", workspace)
        assertFalse(adopted.isError)
        assertTrue(JSONObject(adopted.content).getBoolean("adopted"))
        assertFalse(JSONObject(adopted.content).optBoolean("writesUnlocked", true))
        assertTrue(workspace.ideaDiscussAdopted)
        assertFalse(workspace.ideaDiscussActive)

        val stillBlocked =
            StudioAgentTools.dispatch(
                "write_file",
                """{"path":"notes.js","contents":"const n = 1\n"}""",
                workspace,
            )
        assertTrue(stillBlocked.isError)
        assertFalse(workspace.hasFile("notes.js"))

        workspace.createPlanJson =
            JSONObject()
                .put("goal", "喝水提醒")
                .put("confirmedAt", 9L)
                .put("revision", 1)
                .toString()
        val stillBlockedAfterBareConfirm =
            StudioAgentTools.dispatch(
                "write_file",
                """{"path":"notes.js","contents":"const n = 1\n"}""",
                workspace,
            )
        assertTrue(stillBlockedAfterBareConfirm.isError)

        workspace.createPlanJson =
            JSONObject()
                .put("goal", "喝水提醒")
                .put("confirmedAt", 9L)
                .put("revision", 1)
                .put(
                    "items",
                    org.json.JSONArray()
                        .put(JSONObject().put("id", "a").put("label", "到点提醒"))
                        .put(JSONObject().put("id", "b").put("label", "倒数")),
                )
                .toString()
        val written =
            StudioAgentTools.dispatch(
                "write_file",
                """{"path":"notes.js","contents":"const n = 1\n"}""",
                workspace,
            )
        assertFalse(written.isError)
        assertEquals("const n = 1\n", workspace.file("notes.js"))
    }

    @Test
    fun hydratesUsablePlanFromPlansFileWhenMetaIsThin() {
        val workspace = discussWorkspace()
        workspace.createPlanJson =
            JSONObject()
                .put("goal", "记花销")
                .put("executeRequestedAt", 9L)
                .put("revision", 1)
                .toString()
        workspace.putFile(
            "plans/1.md",
            "- [ ] 记一笔\n- [ ] 看合计\n",
        )
        val written =
            StudioAgentTools.dispatch(
                "write_file",
                """{"path":"notes.js","contents":"const n = 1\n"}""",
                workspace,
            )
        assertFalse(written.isError)
        assertEquals("const n = 1\n", workspace.file("notes.js"))
    }

    @Test
    fun thinPlanFileDoesNotCloseWriteGateOnUsableStampedMeta() {
        val workspace = discussWorkspace()
        workspace.createPlanJson =
            JSONObject()
                .put("goal", "记花销")
                .put("executeRequestedAt", 9L)
                .put("revision", 2)
                .put(
                    "items",
                    org.json.JSONArray()
                        .put(JSONObject().put("id", "a").put("label", "记一笔").put("status", "todo"))
                        .put(JSONObject().put("id", "b").put("label", "看合计").put("status", "todo")),
                )
                .toString()
        workspace.putFile("plans/1.md", "- [ ] 做出可玩的第一版\n")
        assertEquals(
            StudioIdeaDiscuss.CreateMakePhase.making,
            StudioIdeaDiscuss.phase(workspace),
        )
        val written =
            StudioAgentTools.dispatch(
                "write_file",
                """{"path":"index.html","contents":"<html><body>ok</body></html>"}""",
                workspace,
            )
        assertFalse(written.isError)
        assertTrue(workspace.file("index.html")!!.contains("ok"))
    }

    @Test
    fun fileYamlConfirmStampOpensWriteGateWhenMetaHasNoStamp() {
        val workspace = discussWorkspace()
        workspace.createPlanJson = JSONObject().put("goal", "记花销").toString()
        workspace.putFile(
            "plans/1.md",
            """
            ---
            name: 记花销
            confirmedAt: 9
            ---
            - [ ] 记一笔
            - [ ] 看合计
            """.trimIndent(),
        )
        assertEquals(
            StudioIdeaDiscuss.CreateMakePhase.making,
            StudioIdeaDiscuss.phase(workspace),
        )
        val written =
            StudioAgentTools.dispatch(
                "write_file",
                """{"path":"index.html","contents":"<html><body>ok</body></html>"}""",
                workspace,
            )
        assertFalse(written.isError)
    }

    @Test
    fun emptyStarterUnconfirmedPlanBlocksWritesUntilConfirmed() {
        val workspace = discussWorkspace()
        workspace.createPlanJson =
            JSONObject()
                .put("goal", "记花销")
                .put("name", "随手账")
                .put("items", org.json.JSONArray().put(JSONObject().put("id", "a").put("label", "记一笔")))
                .put("revision", 1)
                .toString()
        val blocked =
            StudioAgentTools.dispatch(
                "write_file",
                """{"path":"index.html","contents":"<html><body>ok</body></html>"}""",
                workspace,
            )
        assertTrue(blocked.isError)
        assertFalse(workspace.hasFile("notes.js"))

        workspace.createPlanJson =
            JSONObject(workspace.createPlanJson!!)
                .put("executeRequestedAt", 9L)
                .toString()
        val stillBlocked =
            StudioAgentTools.dispatch(
                "write_file",
                """{"path":"index.html","contents":"<html><body>ok</body></html>"}""",
                workspace,
            )
        assertTrue(stillBlocked.isError)

        workspace.createPlanJson =
            JSONObject(workspace.createPlanJson!!)
                .put(
                    "items",
                    org.json.JSONArray()
                        .put(JSONObject().put("id", "a").put("label", "记一笔"))
                        .put(JSONObject().put("id", "b").put("label", "看合计")),
                )
                .put("confirmedAt", 9L)
                .toString()
        val written =
            StudioAgentTools.dispatch(
                "write_file",
                """{"path":"notes.js","contents":"const n = 1\n"}""",
                workspace,
            )
        assertFalse(written.isError)
        assertEquals("const n = 1\n", workspace.file("notes.js"))
    }

    @Test
    fun runnableAppDoesNotLockWritesForUnconfirmedPlan() {
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("index.html" to "<html><body><h1>记一笔</h1></body></html>"),
                entry = "index.html",
                name = "记花销",
                description = "",
                tools = setOf("write_file"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
            )
        workspace.createPlanJson =
            JSONObject()
                .put("goal", "再加一项")
                .put("items", org.json.JSONArray().put(JSONObject().put("id", "a").put("label", "分类")))
                .put("revision", 2)
                .toString()
        val written =
            StudioAgentTools.dispatch(
                "write_file",
                """{"path":"notes.js","contents":"const n = 1\n"}""",
                workspace,
            )
        assertFalse(written.isError)
        assertEquals("const n = 1\n", workspace.file("notes.js"))
    }

    @Test
    fun voxelPackAllowsSetMetaWhileDiscussing() {
        val workspace = discussWorkspace(active = true)
        workspace.createPlanJson =
            JSONObject()
                .put("goal", "宫殿小岛")
                .put("revision", 1)
                .toString()
        val blocked =
            StudioAgentTools.dispatch(
                "set_meta",
                """{"requestedCapabilities":[{"connectionId":"sepzok-voxel","capabilities":["world"]}]}""",
                workspace,
            )
        assertTrue(blocked.isError)

        val voxel = discussWorkspace(active = true, packId = "official.voxel")
        voxel.createPlanJson = workspace.createPlanJson
        val allowed =
            StudioAgentTools.dispatch(
                "set_meta",
                """{"requestedCapabilities":[{"connectionId":"sepzok-voxel","capabilities":["world"]}]}""",
                voxel,
            )
        assertFalse(allowed.content, allowed.isError)
        val writeAllowed =
            StudioAgentTools.dispatch(
                "write_file",
                """{"path":"main.js","contents":"const n = 1\n"}""",
                voxel,
            )
        assertFalse(writeAllowed.content, writeAllowed.isError)
        assertTrue(voxel.hasFile("main.js"))
    }

    @Test
    fun setIconAndCheckPreviewStayBlockedWhileDiscussing() {
        val workspace = discussWorkspace(active = true)
        val icon = StudioAgentTools.dispatch("set_icon", """{"id":"clock"}""", workspace)
        assertTrue(icon.isError)
        assertTrue(icon.content.contains("update_create_plan"))
        val preview = StudioAgentTools.dispatch("check_preview", "{}", workspace)
        assertTrue(preview.isError)
        assertTrue(preview.content.contains("update_create_plan"))
    }

    private fun discussWorkspace(
        active: Boolean = false,
        packId: String = "",
    ): StudioWorkspace {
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
                tools =
                    setOf(
                        "write_file",
                        "update_idea",
                        "adopt_idea",
                        "set_icon",
                        "set_meta",
                        "check_preview",
                        "ask_user",
                    ),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                packId = packId,
            )
        workspace.ideaDiscussActive = active
        return workspace
    }

    @Test
    fun planDocWritesAreAllowedBeforeConfirm() {
        val workspace = discussWorkspace()
        val html =
            StudioAgentTools.dispatch(
                "write_file",
                """{"path":"index.html","contents":"<html><body>ok</body></html>\n"}""",
                workspace,
            )
        assertTrue(html.isError)
        val body =
            listOf(
                "---",
                "name: 记花销",
                "---",
                "",
                "- [ ] 加一笔 <!-- id:i1 -->",
                "- [ ] 看合计 <!-- id:i2 -->",
                "",
            ).joinToString("\n")
        val written =
            StudioAgentTools.dispatch(
                "write_file",
                JSONObject().put("path", "plans/1.md").put("contents", body).toString(),
                workspace,
            )
        assertFalse(written.content, written.isError)
        assertTrue(workspace.hasFile("plans/1.md"))
        assertFalse(workspace.mutatedThisRun)
        assertTrue(StudioIdeaDiscuss.hasUsablePlan(workspace))
        val stillHtml =
            StudioAgentTools.dispatch(
                "write_file",
                """{"path":"index.html","contents":"<html><body>ok</body></html>\n"}""",
                workspace,
            )
        assertFalse(stillHtml.content, stillHtml.isError)
        assertTrue(stillHtml.content.contains("暂缓"))
        assertTrue(workspace.writeHeldForPlanStart)
        assertTrue(workspace.file("index.html")!!.contains("data-pocket-empty-starter"))
    }

    @Test
    fun sealExecuteIfReadySetsConfirmedAtOnlyWhenPlanIsUsable() {
        val thin =
            JSONObject()
                .put("goal", "记花销")
                .put("executeRequestedAt", 9L)
                .put(
                    "items",
                    org.json.JSONArray().put(JSONObject().put("id", "a").put("label", "记一笔")),
                )
        assertEquals(0L, StudioCreatePlan.sealExecuteIfReady(JSONObject(thin.toString())).optLong("confirmedAt", 0L))
        thin.put(
            "items",
            org.json.JSONArray()
                .put(JSONObject().put("id", "a").put("label", "记一笔"))
                .put(JSONObject().put("id", "b").put("label", "看合计")),
        )
        val sealed = StudioCreatePlan.sealExecuteIfReady(thin)
        assertTrue(sealed.optLong("confirmedAt", 0L) > 0L)
    }

    @Test
    fun askUserBlockedWhileUnconfirmedPlanWaits() {
        val workspace = discussWorkspace()
        workspace.createPlanJson =
            JSONObject()
                .put("name", "倒数计时贴")
                .put(
                    "items",
                    org.json.JSONArray()
                        .put(JSONObject().put("id", "i1").put("label", "输入分钟数"))
                        .put(JSONObject().put("id", "i2").put("label", "大号数字")),
                )
                .toString()
        assertTrue(StudioIdeaDiscuss.shouldBlockAskWhileWaiting(workspace))
        val started =
            StudioAgentTools.dispatch(
                "ask_user",
                """{"question":"按这份计划开始做？","options":["开始做","再改改"],"purpose":"choice","then":["studio.app.make","studio.ask.dismiss"]}""",
                workspace,
            )
        assertTrue(started.isError)
        assertTrue(
            started.content.contains("倒计时") ||
                started.content.contains("countdown"),
        )
        assertEquals(null, workspace.awaitingQuestion)
        val nag =
            StudioAgentTools.dispatch(
                "ask_user",
                """{"question":"要不要再加一项？","options":["要","不要"],"purpose":"choice"}""",
                workspace,
            )
        assertTrue(nag.isError)
        assertTrue(
            nag.content.contains("倒计时") || nag.content.contains("countdown"),
        )
        workspace.createPlanJson =
            JSONObject(workspace.createPlanJson!!).put("confirmedAt", 9L).toString()
        assertFalse(StudioIdeaDiscuss.shouldBlockAskWhileWaiting(workspace))
    }

    @Test
    fun modifyAskAllowedAfterConfirmOnEmptyStarter() {
        val workspace = discussWorkspace()
        workspace.createPlanJson =
            JSONObject()
                .put("name", "倒数计时贴")
                .put(
                    "items",
                    org.json.JSONArray()
                        .put(JSONObject().put("id", "i1").put("label", "输入分钟数"))
                        .put(JSONObject().put("id", "i2").put("label", "大号数字")),
                )
                .put("confirmedAt", 9L)
                .toString()
        assertTrue(StudioIdeaDiscuss.shouldBlockAskAfterConfirm(workspace))
        val started =
            StudioAgentTools.dispatch(
                "ask_user",
                """{"question":"还按这份开始？","options":["开始做","再改改"],"purpose":"choice","then":["studio.app.make","studio.ask.dismiss"]}""",
                workspace,
            )
        assertTrue(started.isError)
        val redirect =
            StudioAgentTools.dispatch(
                "ask_user",
                """{"question":"改成记体重，按这个做？","options":["按这个改","先不要"],"purpose":"choice","then":["studio.app.modify","studio.ask.dismiss"]}""",
                workspace,
            )
        assertFalse(redirect.isError)
        assertEquals(
            listOf("studio.app.modify", "studio.ask.dismiss"),
            workspace.awaitingOptionActions,
        )
    }

    @Test
    fun hostMakePromptIgnoresWorkspaceHintAndUnusablePlan() {
        assertTrue(
            StudioIdeaDiscuss.hostMakePrompt(
                "按这份计划开始做。立刻写应用文件。\n【工作区提示】先写 plans/1.md",
            ),
        )
        assertFalse(
            StudioIdeaDiscuss.hostMakePrompt(
                "用户要开始做，但任务计划还不能勾。\n先写 plans/1.md",
            ),
        )
    }

    @Test
    fun createMakePhaseMatchesWebGates() {
        val workspace = discussWorkspace()
        workspace.createPlanJson =
            JSONObject()
                .put("goal", "记花销")
                .put("revision", 1)
                .toString()
        assertEquals(StudioIdeaDiscuss.CreateMakePhase.draft, StudioIdeaDiscuss.phase(workspace))
        assertTrue(StudioIdeaDiscuss.shouldBlock("write_file", workspace, "index.html"))
        assertFalse(StudioIdeaDiscuss.shouldBlock("write_file", workspace, "plans/1.md"))
        assertFalse(StudioIdeaDiscuss.shouldBlockAskAfterConfirm(workspace))
        assertEquals(null, StudioEmptyStarter.unconfirmedPlanFinishGate(workspace))

        workspace.createPlanJson =
            JSONObject()
                .put("goal", "记花销")
                .put("revision", 1)
                .put(
                    "items",
                    org.json.JSONArray()
                        .put(JSONObject().put("id", "a").put("label", "加一笔"))
                        .put(JSONObject().put("id", "b").put("label", "看合计")),
                )
                .toString()
        assertEquals(StudioIdeaDiscuss.CreateMakePhase.ready, StudioIdeaDiscuss.phase(workspace))
        assertTrue(StudioIdeaDiscuss.shouldBlock("write_file", workspace, "index.html"))
        assertFalse(StudioIdeaDiscuss.shouldBlockAskAfterConfirm(workspace))
        assertTrue(StudioEmptyStarter.unconfirmedPlanFinishGate(workspace)!!.contains("要做的需求"))

        workspace.hostMakeFromPrompt = true
        assertEquals(StudioIdeaDiscuss.CreateMakePhase.making, StudioIdeaDiscuss.phase(workspace))
        assertFalse(StudioIdeaDiscuss.shouldBlock("write_file", workspace, "index.html"))
        workspace.hostMakeFromPrompt = false
        assertEquals(StudioIdeaDiscuss.CreateMakePhase.ready, StudioIdeaDiscuss.phase(workspace))

        workspace.createPlanJson =
            JSONObject(workspace.createPlanJson!!).put("confirmedAt", 9L).toString()
        assertEquals(StudioIdeaDiscuss.CreateMakePhase.making, StudioIdeaDiscuss.phase(workspace))
        assertFalse(StudioIdeaDiscuss.shouldBlock("write_file", workspace, "index.html"))
        assertTrue(StudioIdeaDiscuss.shouldBlockAskAfterConfirm(workspace))
        assertEquals(null, StudioEmptyStarter.unconfirmedPlanFinishGate(workspace))

        workspace.putFile(
            "index.html",
            """<main id="app"><h1>记花销</h1><p>合计</p></main>""",
        )
        assertEquals(StudioIdeaDiscuss.CreateMakePhase.built, StudioIdeaDiscuss.phase(workspace))
        assertFalse(StudioIdeaDiscuss.shouldBlock("write_file", workspace, "index.html"))
        assertFalse(StudioIdeaDiscuss.shouldBlockAskAfterConfirm(workspace))
    }

    @Test
    fun planOnlyMapStaysEmptyUntilAppFilesLand() {
        val workspace = discussWorkspace()
        workspace.files.clear()
        workspace.putFile("plans/1.md", "- [ ] 加一笔\n- [ ] 看合计\n")
        assertTrue(StudioEmptyStarter.isEmpty(workspace))
        assertEquals(StudioIdeaDiscuss.CreateMakePhase.ready, StudioIdeaDiscuss.phase(workspace))
        assertTrue(StudioIdeaDiscuss.shouldBlock("write_file", workspace, "index.html"))
    }
}
