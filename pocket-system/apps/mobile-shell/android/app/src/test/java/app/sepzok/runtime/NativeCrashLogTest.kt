package app.sepzok.runtime

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class NativeCrashLogTest {
    @get:Rule
    val tmp = TemporaryFolder()

    @Test
    fun inflightSurvivesAsCrashRow() {
        val files = tmp.newFolder("files")
        NativeCrashLog.noteInflight(files, "llm_chat model=minicpm5-2b")
        NativeCrashLog.noteAbnormalExitIfNeeded(files)
        val raw = NativeCrashLog.peek(files)
        assertTrue(raw.startsWith("{"))
        val doc = JSONObject(raw)
        assertEquals("llm_inflight", doc.optString("kind"))
        assertEquals("本机模型计算中异常退出", doc.optString("message"))
        assertEquals("llm_chat model=minicpm5-2b", doc.optString("op"))
        assertTrue(!java.io.File(files, "pocket-llm-inflight.json").exists())
    }

    @Test
    fun clearInflightLeavesNoCrashRow() {
        val files = tmp.newFolder("files")
        NativeCrashLog.noteInflight(files, "llm_chat model=minicpm5-2b")
        NativeCrashLog.clearInflight(files)
        NativeCrashLog.noteAbnormalExitIfNeeded(files)
        assertEquals("", NativeCrashLog.peek(files))
    }
}
