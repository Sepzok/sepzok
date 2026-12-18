package app.sepzok.runtime.studio

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioToolCallParseTest {
    @Test
    fun recoverTruncatedWriteFileReadsPathAndContents() {
        val got =
            StudioToolCallParse.recoverTruncatedWriteFile(
                """{"path":"main.js","contents":"function go() {\n  const x = 1;\n""",
            )
        assertEquals("main.js", got!!.path)
        assertEquals("function go() {\n  const x = 1;\n", got.content)
    }

    @Test
    fun recoverTruncatedWriteFileNeedsPathAndBody() {
        assertNull(StudioToolCallParse.recoverTruncatedWriteFile("""{"contents":"x"""))
        assertNull(StudioToolCallParse.recoverTruncatedWriteFile("""{"path":"main.js"}"""))
        assertNull(StudioToolCallParse.recoverTruncatedWriteFile(""))
    }

    @Test
    fun recoverWriteFileCallsRewritesCutWriteAndKeepsOthers() {
        val out =
            StudioToolCallParse.recoverWriteFileCalls(
                listOf(
                    StudioToolCallJson("ok", "list_files", "{}"),
                    StudioToolCallJson(
                        "cut",
                        "write_file",
                        """{"path":"main.js","contents":"/* === 音律方块 — 界面与玩法主控""",
                    ),
                ),
            )
        assertEquals(listOf("cut"), out.recoveredIds)
        assertEquals(listOf("main.js"), out.recoveredPaths)
        assertEquals(2, out.toolCalls.size)
        assertEquals("list_files", out.toolCalls[0].name)
        val recovered = JSONObject(out.toolCalls[1].arguments)
        assertEquals("main.js", recovered.getString("path"))
        assertTrue(recovered.getString("contents").contains("音律方块"))
    }

    @Test
    fun recoverWriteFileCallsLeavesClosedMissingContents() {
        val raw = """{"path":"main.js"}"""
        val out =
            StudioToolCallParse.recoverWriteFileCalls(
                listOf(StudioToolCallJson("closed", "write_file", raw)),
            )
        assertTrue(out.recoveredIds.isEmpty())
        assertEquals(raw, out.toolCalls[0].arguments)
    }
}
