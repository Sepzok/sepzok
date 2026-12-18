package app.sepzok.runtime

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AppLogDumpTest {
    @Test
    fun logcatCommandStaysOnOwnPid() {
        val cmd = AppLogDump.logcatCommand(4242, 100)
        assertEquals(listOf("logcat", "-d", "--pid", "4242", "-t", "100"), cmd)
    }

    @Test
    fun trimDumpKeepsTheTail() {
        val raw = (1..6).joinToString("\n") { "line $it" }
        val out = AppLogDump.trimDump(raw, maxLines = 3, maxChars = 80_000)
        assertEquals("line 4\nline 5\nline 6", out.text)
        assertTrue(out.truncated)
        assertEquals(3, out.lineCount)
    }

    @Test
    fun trimDumpCapsCharacters() {
        val out = AppLogDump.trimDump("abcdefghij", maxLines = 10, maxChars = 4)
        assertEquals("ghij", out.text)
        assertTrue(out.truncated)
    }

    @Test
    fun emptyDumpIsNotTruncated() {
        val out = AppLogDump.trimDump("", maxLines = 10, maxChars = 100)
        assertEquals("", out.text)
        assertFalse(out.truncated)
        assertEquals(0, out.lineCount)
    }
}
