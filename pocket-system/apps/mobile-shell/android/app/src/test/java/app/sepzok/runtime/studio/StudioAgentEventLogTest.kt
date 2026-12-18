package app.sepzok.runtime.studio

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class StudioAgentEventLogTest {
    @Test
    fun putCreatePlanFieldOnlyForUpdateCreatePlan() {
        val json = JSONObject()
        StudioAgentEventLog.putCreatePlanField(
            json,
            "update_create_plan",
            """{"goal":"记一笔","items":[],"revision":1,"updatedAt":9,"name":"每日花销"}""",
        )
        assertEquals("每日花销", json.getJSONObject("createPlan").getString("name"))

        val skipped = JSONObject()
        StudioAgentEventLog.putCreatePlanField(skipped, "write_file", null)
        assertFalse(skipped.has("createPlan"))

        val fromPlanDoc = JSONObject()
        StudioAgentEventLog.putCreatePlanField(
            fromPlanDoc,
            "write_file",
            """{"goal":"x","items":[],"revision":1,"updatedAt":9}""",
        )
        assertEquals("x", fromPlanDoc.getJSONObject("createPlan").getString("goal"))
    }

    @Test
    fun putCreatePlanFieldOmitsWhenMissing() {
        val json = JSONObject()
        StudioAgentEventLog.putCreatePlanField(json, "update_create_plan", null)
        assertFalse(json.has("createPlan"))
    }
}
