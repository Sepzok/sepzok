package app.sepzok.runtime.studio

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class StudioFinishNextStepsTest {
    @Test
    fun normalize_drops_tool_names_and_caps_count() {
        val raw =
            JSONArray()
                .put("改一下配色")
                .put("check_preview")
                .put("继续优化")
                .put("调整字体")
                .put("超出上限")
        val out =
            StudioFinishNextSteps.normalize(raw, summary = "记账页已就绪", locale = "zh-CN")
        assertEquals(listOf("改一下配色", "继续优化", "调整字体"), out)
    }

    @Test
    fun containsToolOrPath_matches_ts_contract() {
        assertEquals(true, StudioFinishNextSteps.containsToolOrPath("改 index.html"))
        assertEquals(false, StudioFinishNextSteps.containsToolOrPath("换配色"))
    }

    @Test
    fun normalize_returns_null_when_everything_filtered() {
        assertNull(
            StudioFinishNextSteps.normalize(JSONArray().put(""), summary = "", locale = "zh-CN"),
        )
    }
}