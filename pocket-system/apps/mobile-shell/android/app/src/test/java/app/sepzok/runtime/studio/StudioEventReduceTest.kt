package app.sepzok.runtime.studio

import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioEventReduceTest {
    @Test
    fun catalogMatchesSharedJson() {
        val raw = readRepoFile("src/lib/studio/studioEvents/catalog.json")
        val ids = JSONObject(raw).getJSONArray("actions")
        val jsonIds = (0 until ids.length()).map { ids.getJSONObject(it).getString("id") }
        assertEquals(jsonIds, StudioEventCatalog.ACTIONS.map { it.id })
        assertTrue(StudioEventCatalog.isHostEmittable("studio.app.make"))
        assertFalse(StudioEventCatalog.isHostEmittable("studio.ask"))
    }

    @Test
    fun typedExactOptionEqualsChipMake() {
        assertEquals(
            "studio.app.make",
            StudioEventReduce.hostActionForAskChip(
                chipId = null,
                answer = "开始做",
                options = listOf("开始做", "再改改"),
                optionActions = listOf("studio.app.make", "studio.ask.dismiss"),
            ),
        )
        assertEquals(
            "studio.app.make",
            StudioEventReduce.hostActionForAskChip(
                chipId = "resume",
                answer = "开始做",
                options = listOf("开始做", "再改改"),
                optionActions = listOf("studio.app.make", "studio.ask.dismiss"),
            ),
        )
        assertEquals(
            "studio.ask.dismiss",
            StudioEventReduce.hostActionForAskChip(
                chipId = null,
                answer = "再改改",
                options = listOf("开始做", "再改改"),
                optionActions = listOf("studio.app.make", "studio.ask.dismiss"),
            ),
        )
        assertNull(
            StudioEventReduce.hostActionForAskChip(
                chipId = null,
                answer = "把合计放到顶部",
                options = listOf("开始做", "再改改"),
                optionActions = listOf("studio.app.make", "studio.ask.dismiss"),
            ),
        )
        assertNull(
            StudioEventReduce.hostActionForAskChip(
                chipId = "accept",
                answer = "开始做",
                options = listOf("开始做", "再改改"),
                optionActions = listOf("studio.app.make", "studio.ask.dismiss"),
            ),
        )
    }

    @Test
    fun makeOnlyConfirmsWhenPlanIsUsable() {
        val thin =
            JSONObject()
                .put("goal", "排队降噪台")
                .put("items", JSONArray())
                .put("revision", 1)
                .put("updatedAt", 1)
        val thinGot = StudioEventReduce.reduce("studio.app.make", "host", thin.toString(), 9)
        assertEquals(0L, JSONObject(thinGot.createPlanJson).optLong("confirmedAt", 0L))
        assertEquals("make", thinGot.hint)

        val usable =
            JSONObject()
                .put("goal", "排队降噪台")
                .put(
                    "items",
                    JSONArray()
                        .put(JSONObject().put("id", "a").put("label", "选音色").put("status", "todo"))
                        .put(JSONObject().put("id", "b").put("label", "播放暂停").put("status", "todo")),
                )
                .put("revision", 1)
                .put("updatedAt", 1)
        val usableGot = StudioEventReduce.reduce("studio.app.make", "host", usable.toString(), 11)
        assertEquals(11L, JSONObject(usableGot.createPlanJson).optLong("confirmedAt"))
    }

    @Test
    fun modifyOpensExecuteWithoutSecondConfirm() {
        val plan =
            JSONObject()
                .put("goal", "记花销")
                .put(
                    "items",
                    JSONArray().put(JSONObject().put("id", "a").put("label", "记一笔").put("status", "todo")),
                )
                .put("revision", 1)
                .put("updatedAt", 1)
        val got = StudioEventReduce.reduce("studio.app.modify", "host", plan.toString(), 9)
        val next = JSONObject(got.createPlanJson)
        assertEquals(9L, next.optLong("executeRequestedAt"))
        assertEquals("modify", got.hint)
    }

    @Test
    fun remainingCatalogGatesMatchWeb() {
        assertEquals("studio.plan.write", StudioEventCatalog.planGateAction(false))
        assertEquals("studio.plan.revise", StudioEventCatalog.planGateAction(true))
        assertEquals("pause", StudioEventReduce.reduce("studio.ask", "model", null).loop)
        assertEquals("resume", StudioEventReduce.reduce("studio.ask.dismiss", "host", null).loop)
        assertEquals("continue", StudioEventReduce.reduce("studio.run.continue", "host", null).loop)
        StudioEventReduce.emitModelAsk()
        val thin =
            JSONObject()
                .put("goal", "记花销")
                .put(
                    "items",
                    JSONArray()
                        .put(JSONObject().put("id", "a").put("label", "记一笔").put("status", "todo"))
                        .put(JSONObject().put("id", "b").put("label", "看合计").put("status", "todo")),
                )
        StudioEventReduce.emitModelPlan(false, thin.toString())
        try {
            StudioEventReduce.reduce("studio.plan.write", "host", thin.toString())
            throw AssertionError("host must not emit plan.write")
        } catch (err: IllegalArgumentException) {
            assertTrue(err.message!!.contains("cannot be emitted by host"))
        }
        try {
            StudioEventReduce.reduce("studio.idea.adopt", "model", null)
            throw AssertionError("model must not emit idea.adopt")
        } catch (err: IllegalArgumentException) {
            assertTrue(err.message!!.contains("cannot be emitted by model"))
        }
    }

    private fun readRepoFile(relative: String): String {
        var dir = File(".").absoluteFile
        repeat(8) {
            val candidate = File(dir, relative)
            if (candidate.isFile) return candidate.readText()
            dir = dir.parentFile ?: error("missing $relative")
        }
        error("missing $relative")
    }
}
