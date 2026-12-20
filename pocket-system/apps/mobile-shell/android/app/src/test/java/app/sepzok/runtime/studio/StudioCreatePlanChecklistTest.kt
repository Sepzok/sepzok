package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioCreatePlanChecklistTest {
    @Test
    fun numberedTasksSurviveMetadataTypoAndEmptyPlanOnUpdate() {
        val items = JSONArray()
            .put(JSONObject().put("id", "i1").put("label", "Add an expense").put("status", "todo"))
            .put(JSONObject().put("id", "i2").put("label", "Show the total").put("status", "todo"))
        val group = JSONObject().put("id", "g1").put("kind", "meta").put("items", items)
        val args = JSONObject().put("groups", JSONArray().put(group))
        fun workspace() = StudioWorkspace(
            files = mutableMapOf(), entry = "index.html", name = "Expenses", description = "",
            tools = setOf("update_create_plan"), maxCheckPreview = 3, requirePreview = true,
            requireTests = "never", workspaceTag = "app",
        )
        val duplicate = JSONObject(args.toString()).put("plan", JSONArray().put("Add an expense").put("Show the total"))
        assertFalse(StudioExtraPlanTools.normalizeChecklistArgs(duplicate).has("plan"))
        duplicate.getJSONArray("plan").put(0, "different")
        assertTrue(StudioExtraPlanTools.normalizeChecklistArgs(duplicate) === duplicate)
        val initial = workspace()
        val result = StudioExtraPlanTools.updateCreatePlan(args, initial)
        assertFalse(result.isError)
        assertEquals("meta", group.getString("kind"))
        val saved = JSONObject(initial.createPlanJson!!)
        assertEquals("region", saved.getJSONArray("groups").getJSONObject(0).getString("kind"))
        val next = workspace().apply { createPlanJson = saved.toString() }
        for (i in 0..1) items.getJSONObject(i).put("status", "done")
        val update = JSONObject().put("plan", JSONArray()).put("items", items)
        assertFalse(StudioExtraPlanTools.updateCreatePlan(update, next).isError)
        val restored = JSONObject(next.createPlanJson!!).getJSONArray("items")
        assertEquals(2, restored.length())
        for (i in 0..1) assertEquals("done", restored.getJSONObject(i).getString("status"))
        group.put("id", "meta")
        assertTrue(StudioExtraPlanTools.normalizeChecklistArgs(args) === args)
        group.put("id", "g1")
        items.getJSONObject(1).put("id", "i1")
        assertTrue(StudioExtraPlanTools.normalizeChecklistArgs(args) === args)
        assertTrue(StudioExtraPlanTools.updateCreatePlan(JSONObject().put("plan", JSONArray()), workspace()).isError)
    }

    @Test
    fun explicitTitleSurvivesPlanWorkspaceAndReveal() {
        val workspace = StudioWorkspace(
            files = mutableMapOf(),
            entry = "index.html",
            name = "Untitled app",
            description = "",
            tools = setOf("update_create_plan", "write_file"),
            maxCheckPreview = 3,
            requirePreview = true,
            requireTests = "never",
            workspaceTag = "app",
        )
        val name = "Garden Tap Counter"
        val result = StudioExtraPlanTools.updateCreatePlan(JSONObject().put("name", name), workspace)
        assertFalse(result.isError)
        assertEquals(name, workspace.name)
        assertEquals(name, JSONObject(workspace.createPlanJson!!).getString("name"))
        assertEquals(name, StudioFileToolShape.resolveFirstWriteName(workspace.createPlanJson))
        assertEquals(name, StudioFileToolShape.applyAgentSetMetaName("", "", name).first)
        val prefix = "Garden Tap Counter for Sunny Weekend"
        val longTitle = "$prefix Adventures"
        assertEquals(prefix, StudioFileToolShape.clipShortAppName(longTitle))
        assertEquals(prefix, StudioAppSpec.mergeFromRun(null, null, longTitle, null)?.getString("name"))
        assertEquals(prefix, StudioPlanFiles.parseTaskPlan("---\nname: $longTitle\n---\nTap", null).getString("name"))
        assertEquals("$prefix Fun", StudioFileToolShape.clipShortAppName("$prefix Fun"))
        assertEquals("X".repeat(40), StudioFileToolShape.clipShortAppName("X".repeat(42)))
        assertEquals("用麦克风节拍点亮客厅色块的节奏灯", StudioFileToolShape.clipShortAppName("用麦克风节拍点亮客厅色块的节奏灯，打开就变色"))
    }

    private fun usable(status: String, extraItem: JSONObject? = null): JSONObject {
        val items =
            JSONArray()
                .put(
                    JSONObject()
                        .put("id", "a")
                        .put("label", "呼吸页圆圈随呼吸缩放")
                        .put("status", status),
                )
                .put(
                    extraItem
                        ?: JSONObject()
                            .put("id", "b")
                            .put("label", "节奏与时长可选")
                            .put("status", status),
                )
        return JSONObject()
            .put("goal", "桌面呼吸钟")
            .put("confirmedAt", 9L)
            .put(
                "icon",
                JSONObject()
                    .put("kind", "catalog")
                    .put("id", "wallet")
                    .put("color", "#f0f5f2")
                    .put("background", "#0f766e"),
            )
            .put("items", items)
    }

    @Test
    fun openChecklistIsConfirmedUsableItemsNotPreviewSmoke() {
        assertFalse(StudioCreatePlan.hasOpenChecklist(null))
        val unconfirmed = usable("todo")
        unconfirmed.remove("confirmedAt")
        assertFalse(StudioCreatePlan.hasOpenChecklist(unconfirmed))
        assertTrue(StudioCreatePlan.hasOpenChecklist(usable("todo")))
        assertTrue(StudioCreatePlan.hasOpenChecklist(usable("doing")))
        assertFalse(StudioCreatePlan.hasOpenChecklist(usable("done")))
        assertTrue(
            StudioCreatePlan.hasOpenChecklist(
                usable(
                    "done",
                    JSONObject()
                        .put("id", "b")
                        .put("label", "节奏与时长可选")
                        .put("status", "dropped"),
                ),
            ),
        )
        assertFalse(
            StudioCreatePlan.hasOpenChecklist(
                usable(
                    "done",
                    JSONObject()
                        .put("id", "b")
                        .put("label", "节奏与时长可选")
                        .put("status", "dropped")
                        .put("skipReason", "本版不做"),
                ),
            ),
        )
    }

    @Test
    fun iconTickNeedsPaintsAndIgnoresSkip() {
        val plan =
            JSONObject()
                .put("icon", JSONObject().put("kind", "catalog").put("id", "wallet"))
                .put("iconStatus", "dropped")
        org.junit.Assert.assertEquals("todo", StudioCreatePlan.iconTick(plan))
        plan.getJSONObject("icon").put("color", "#f0f5f2").put("background", "#0f766e")
        org.junit.Assert.assertEquals("done", StudioCreatePlan.iconTick(plan))
    }

    @Test
    fun readyIconChangeBlockedUnlessUserAsked() {
        val locked =
            JSONObject()
                .put("kind", "catalog")
                .put("id", "wallet")
                .put("color", "#f0f5f2")
                .put("background", "#0f766e")
        val next =
            JSONObject()
                .put("kind", "catalog")
                .put("id", "calendar")
                .put("color", "#111111")
                .put("background", "#eeeeee")
        assertFalse(StudioCreatePlan.userPromptAllowsIconChange("加删除"))
        assertTrue(StudioCreatePlan.userPromptAllowsIconChange("换个图标"))
        val blocked =
            StudioCreatePlan.iconChangeBlockedMessage(
                locked,
                next,
                allow = false,
                locale = "zh-CN",
            )
        assertNotNull(blocked)
        assertTrue(blocked!!.contains("目录图标"))
        assertNull(
            StudioCreatePlan.iconChangeBlockedMessage(
                locked,
                next,
                allow = true,
                locale = "zh-CN",
            ),
        )
        assertNull(
            StudioCreatePlan.iconChangeBlockedMessage(
                locked,
                locked,
                allow = false,
                locale = "zh-CN",
            ),
        )
    }

    @Test
    fun finishItemsBlockWhenUsablePlanHasNoPaintedIcon() {
        val done = usable("done")
        assertFalse(StudioCreatePlan.finishItemsBlock(done))
        done.remove("icon")
        assertTrue(StudioCreatePlan.finishItemsBlock(done))
        done.put("icon", JSONObject().put("kind", "catalog").put("id", "wallet"))
        assertTrue(StudioCreatePlan.finishItemsBlock(done))
    }

    @Test
    fun voxelOneItemPlanStillNeedsPaintedIcon() {
        val one =
            JSONObject()
                .put("goal", "宫殿小岛")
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
        assertFalse(StudioCreatePlan.hasUsable(one))
        assertFalse(StudioCreatePlan.finishItemsBlock(one))
        org.junit.Assert.assertEquals("todo", StudioCreatePlan.iconTick(one))
        one.put(
            "icon",
            JSONObject()
                .put("kind", "catalog")
                .put("id", "home")
                .put("color", "#f0f5f2")
                .put("background", "#0f766e"),
        )
        org.junit.Assert.assertEquals("done", StudioCreatePlan.iconTick(one))
        assertEquals(
            "还没勾：图标。",
            StudioCreatePlan.iconRequiredMessage("zh-CN"),
        )
    }

    @Test
    fun mergePreservedRejectsThinIncomingAndKeepsUsable() {
        val usable =
            JSONObject()
                .put("goal", "记花销")
                .put("revision", 1)
                .put("updatedAt", 1L)
                .put(
                    "items",
                    JSONArray()
                        .put(
                            JSONObject()
                                .put("id", "a")
                                .put("label", "记一笔")
                                .put("status", "todo"),
                        )
                        .put(
                            JSONObject()
                                .put("id", "b")
                                .put("label", "看合计")
                                .put("status", "todo"),
                        ),
                )
        val thin =
            JSONObject()
                .put("goal", "记花销")
                .put("name", "记花销")
                .put("revision", 9)
                .put("updatedAt", 9L)
                .put("items", JSONArray())
        assertFalse(StudioCreatePlan.shouldReplace(usable, thin))
        assertTrue(StudioCreatePlan.shouldReplace(null, usable))
        assertNull(StudioCreatePlan.mergePreserved(null, thin))
        val kept = StudioCreatePlan.mergePreserved(usable, thin)!!
        assertTrue(StudioCreatePlan.hasUsable(kept))
        assertEquals("记花销", kept.optString("name"))
        assertEquals(9, kept.optInt("revision"))
        assertEquals(2, kept.getJSONArray("items").length())
        val thinKeep =
            JSONObject()
                .put("goal", "旧")
                .put("revision", 1)
                .put("updatedAt", 1L)
                .put("executeRequestedAt", 9L)
                .put("items", JSONArray())
        val thinIncoming =
            JSONObject()
                .put("goal", "记花销")
                .put("revision", 2)
                .put("updatedAt", 2L)
                .put("items", JSONArray())
        val thinMerged = StudioCreatePlan.mergePreserved(thinKeep, thinIncoming)!!
        assertEquals("记花销", thinMerged.optString("goal"))
        assertEquals(9L, thinMerged.optLong("executeRequestedAt"))
        assertFalse(StudioCreatePlan.hasUsable(thinMerged))
    }

    @Test
    fun openNextEditionCopiesChecklistAndKeepsIdentity() {
        val items =
            JSONArray()
                .put(
                    JSONObject()
                        .put("id", "a")
                        .put("label", "加一笔")
                        .put("status", "done"),
                )
                .put(
                    JSONObject()
                        .put("id", "b")
                        .put("label", "看合计")
                        .put("status", "done"),
                )
        val sealed =
            JSONObject()
                .put("goal", "记花销")
                .put("name", "记花销")
                .put("description", "简介")
                .put(
                    "icon",
                    JSONObject()
                        .put("kind", "catalog")
                        .put("id", "wallet")
                        .put("color", "#f0f5f2")
                        .put("background", "#0f766e"),
                )
                .put("edition", 1)
                .put("editionSealedAt", 9L)
                .put("revision", 2)
                .put("previewStatus", "done")
                .put("items", items)
        val next = StudioCreatePlan.openNextEdition(sealed)
        assertEquals(2, StudioCreatePlan.edition(next))
        assertFalse(StudioCreatePlan.isSealed(next))
        assertEquals("todo", next.optString("previewStatus"))
        assertEquals(2, next.optJSONArray("items")!!.length())
        assertTrue(next.optBoolean("editionRewritePending"))
        assertTrue(StudioCreatePlan.hasUsable(next))
        assertEquals("记花销", next.optString("name"))
        assertEquals("简介", next.optString("description"))
        assertEquals("wallet", next.optJSONObject("icon")!!.optString("id"))
    }

    @Test
    fun sameLabelFullPlanClearsRewriteHoldStatusTicksDoNot() {
        val items =
            JSONArray()
                .put(
                    JSONObject()
                        .put("id", "a")
                        .put("label", "加一笔")
                        .put("status", "done"),
                )
                .put(
                    JSONObject()
                        .put("id", "b")
                        .put("label", "看合计")
                        .put("status", "done"),
                )
        val sealed =
            JSONObject()
                .put("goal", "记花销")
                .put("name", "记花销")
                .put("edition", 1)
                .put("editionSealedAt", 9L)
                .put("revision", 2)
                .put("previewStatus", "done")
                .put("items", items)
        val opened = StudioCreatePlan.openNextEdition(sealed)
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("index.html" to "<!doctype html><title>记花销</title><main>合计</main>"),
                entry = "index.html",
                name = "记花销",
                description = "",
                tools = setOf("update_create_plan", "write_file", "edit_file", "delete_file"),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
            )
        workspace.createPlanJson = opened.toString()
        val write = """{"path":"ok.js","contents":"const n = 1;"}"""
        StudioAgentTools.dispatch("write_file", write, workspace)
        assertFalse(workspace.hasFile("ok.js"))
        for (path in listOf("./tests/ui.js", "/tests/ui.js", "./ok.js", "/style.css", "../bad", "")) {
            val held = StudioAgentTools.dispatch("write_file", JSONObject().put("path", path).put("contents", "body {}").toString(), workspace)
            if (path.isEmpty() || path == "../bad") assertTrue(held.isError)
        }
        for (name in listOf("edit_file", "delete_file")) {
            val result = StudioAgentTools.dispatch(name, """{"path":"typo.js"}""", workspace)
            assertTrue(result.isError)
            assertTrue(result.content.contains("typo.js"))
        }
        assertEquals(setOf("ok.js", "style.css"), workspace.pendingEditionWrites)
        val ticked =
            StudioExtraPlanTools.updateCreatePlan(
                JSONObject()
                    .put(
                        "items",
                        JSONArray()
                            .put(JSONObject().put("id", "a").put("status", "done"))
                            .put(JSONObject().put("id", "b").put("status", "done")),
                    ),
                workspace,
            )
        assertFalse(ticked.isError)
        assertTrue(JSONObject(workspace.createPlanJson!!).optBoolean("editionRewritePending"))
        workspace.createPlanJson = opened.toString()
        val rewritten =
            StudioExtraPlanTools.updateCreatePlan(
                JSONObject().put("plan", JSONArray().put("加一笔").put("看合计")),
                workspace,
            )
        assertFalse(rewritten.content, rewritten.isError)
        val next = JSONObject(workspace.createPlanJson!!)
        assertFalse(next.optBoolean("editionRewritePending"))
        assertTrue(StudioCreatePlan.hasUsable(next))
        assertEquals(2, StudioCreatePlan.edition(next))
        assertTrue(StudioCreatePlan.finishBlockReason(workspace) != null)
        StudioCreatePlan.markMutated(workspace, "tests/ui.js")
        assertFalse(StudioCreatePlan.previewPassed(workspace))
        val retried = StudioAgentTools.dispatch("write_file", write, workspace)
        assertFalse(retried.content, retried.isError)
        assertTrue(retried.content, workspace.hasFile("ok.js"))
        assertEquals(setOf("style.css"), workspace.pendingEditionWrites)
        assertTrue(StudioCreatePlan.finishBlockReason(workspace) != null)
        val css = StudioAgentTools.dispatch("write_file", """{"path":"./style.css","contents":"body {}"}""", workspace)
        assertFalse(css.content, css.isError)
        assertTrue(StudioCreatePlan.finishBlockReason(workspace) == null)
    }
}
