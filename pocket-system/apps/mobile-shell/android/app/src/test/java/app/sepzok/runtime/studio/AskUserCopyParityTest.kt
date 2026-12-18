package app.sepzok.runtime.studio

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class AskUserCopyParityTest {
    @Test
    fun sharedCasesMatchTsRules() {
        val stream =
            javaClass.classLoader!!.getResourceAsStream("studio/askUserCopy.cases.json")
                ?: error("missing studio/askUserCopy.cases.json")
        val text = stream.bufferedReader().readText()
        val cases = JSONArray(text)
        for (i in 0 until cases.length()) {
            val row = cases.getJSONObject(i)
            val question = row.getString("question")
            val options = mutableListOf<String>()
            val opts = row.optJSONArray("options")
            if (opts != null) {
                for (j in 0 until opts.length()) options.add(opts.getString(j))
            }
            val rewrite = StudioAskUserCopy.needsRewrite(question, options)
            if (row.getBoolean("expectRewrite")) {
                assertNotNull(question, rewrite)
            } else {
                assertNull(question, rewrite)
            }
        }
        assertEquals(5, cases.length())
    }
}
