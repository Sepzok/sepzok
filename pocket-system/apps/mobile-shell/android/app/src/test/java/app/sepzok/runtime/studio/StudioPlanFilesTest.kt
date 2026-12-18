package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioPlanFilesTest {
    @Test
    fun shouldEmitOnUpdateCreatePlanAndPlanDocWrites() {
        assertTrue(StudioPlanFiles.shouldEmit("update_create_plan", ""))
        assertTrue(StudioPlanFiles.shouldEmit("write_file", "plans/1.md"))
        assertTrue(StudioPlanFiles.shouldEmit("edit_file", "plan.md"))
        assertFalse(StudioPlanFiles.shouldEmit("write_file", "index.html"))
        assertFalse(StudioPlanFiles.shouldEmit("read_file", "plans/1.md"))
    }

    @Test
    fun serializeTaskPlanOmitsAppInfoAfterFirstEdition() {
        val groups =
            JSONArray()
                .put(
                    JSONObject()
                        .put("id", "g1")
                        .put("kind", "region")
                        .put("title", "记一笔")
                        .put(
                            "items",
                            JSONArray().put(
                                JSONObject().put("id", "i1").put("label", "加一笔").put("status", "todo"),
                            ),
                        ),
                )
                .put(
                    JSONObject()
                        .put("id", "g2")
                        .put("kind", "region")
                        .put("title", "报表")
                        .put(
                            "items",
                            JSONArray().put(
                                JSONObject().put("id", "i2").put("label", "看合计").put("status", "todo"),
                            ),
                        ),
                )
        val plan =
            JSONObject()
                .put("name", "记花销")
                .put("description", "随手记下花销")
                .put("icon", JSONObject().put("id", "wallet"))
                .put("edition", 2)
                .put("groups", groups)
                .put(
                    "items",
                    JSONArray()
                        .put(JSONObject().put("id", "i1").put("label", "加一笔").put("status", "todo"))
                        .put(JSONObject().put("id", "i2").put("label", "看合计").put("status", "todo")),
                )
        val later = StudioPlanFiles.serializeTaskPlan(plan)
        assertTrue(later.contains("edition: 2"))
        assertTrue(later.contains("## 记一笔"))
        assertTrue(later.contains("## 报表"))
        assertTrue(later.contains("- [ ] 加一笔"))
        assertFalse(later.contains("name:"))
        assertFalse(later.contains("icon:"))
        assertFalse(later.contains("description:"))
        plan.put("edition", 1)
        val first = StudioPlanFiles.serializeTaskPlan(plan)
        assertTrue(first.contains("name: 记花销"))
        assertTrue(first.contains("icon: wallet"))
        assertTrue(first.contains("## 记一笔"))
    }
}
