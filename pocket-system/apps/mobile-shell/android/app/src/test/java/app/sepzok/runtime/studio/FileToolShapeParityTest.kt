package app.sepzok.runtime.studio

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class FileToolShapeParityTest {
    @Test
    fun sharedCasesMatchTsRules() {
        val stream =
            javaClass.classLoader!!.getResourceAsStream("studio/fileToolShape.cases.json")
                ?: error("missing studio/fileToolShape.cases.json")
        val text = stream.bufferedReader().readText()
        val cases = JSONArray(text)
        for (i in 0 until cases.length()) {
            val row = cases.getJSONObject(i)
            val arguments = row.getString("arguments")
            val shape = StudioFileToolShape.inspectWriteFileArgs(arguments)
            if (row.isNull("expectRejectKind")) {
                assertNull(arguments, shape.rejectKind)
            } else {
                assertEquals(arguments, row.getString("expectRejectKind"), shape.rejectKind)
            }
        }
        assertEquals(6, cases.length())
    }
}
