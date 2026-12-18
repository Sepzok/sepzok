package app.sepzok.runtime.studio

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Test

class ToolScheduleParityTest {
    @Test
    fun sharedCasesMatchTsRules() {
        val stream =
            javaClass.classLoader!!.getResourceAsStream("studio/toolSchedule.cases.json")
                ?: error("missing studio/toolSchedule.cases.json")
        val text = stream.bufferedReader().readText()
        val cases = JSONArray(text)
        for (i in 0 until cases.length()) {
            val row = cases.getJSONObject(i)
            val name = row.getString("name")
            val arguments = row.optString("arguments", "{}")
            val flying = linkedSetOf<String>()
            val paths = row.optJSONArray("inFlightPaths")
            if (paths != null) {
                for (j in 0 until paths.length()) flying.add(paths.getString(j))
            }
            val safe =
                ToolSchedule.isConcurrencySafe(
                    name,
                    arguments,
                    inFlightPaths = flying,
                )
            assertEquals(name, row.getBoolean("expectSafe"), safe)
        }
        assertEquals(10, cases.length())
    }
}
