package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioStructuredPlanTest {
    private fun rows(plan: Any) = StudioExtraTools.collectPlanRows(JSONObject().put("plan", plan))

    @Test fun objectLabelsAreReadBeforeClipping() {
        val item = JSONObject().put("id", "p1").put("title", "Dice").put("label", "Select dice types").put("status", "todo")
        for (plan in listOf(JSONArray().put(item), JSONArray().put(item.toString()), JSONArray().put(item).toString())) {
            val row = rows(plan).single()
            assertEquals("Select dice types", row.label)
            assertEquals("p1", row.id)
            assertEquals("todo", row.status)
        }
        assertEquals(listOf("Roll", "Show total"), rows(JSONArray().put("Roll").put("Show total")).map { it.label })
        assertEquals("done", rows("- [x] Roll").single().status)
    }

    @Test fun brokenRowsDoNotMakeAPartialPlan() {
        val args = JSONObject("""{"plan":["Roll","{"],"groups":[{"title":"UI","items":[{"label":"Roll"}]}]}""")
        assertTrue(StudioExtraTools.collectPlanRows(args).isEmpty())
        assertTrue(rows("[{").isEmpty())
        assertTrue(rows(JSONArray().put("Roll").put("{")).isEmpty())
        assertTrue(rows(JSONArray().put(JSONObject().put("id", "p1"))).isEmpty())
    }
}
