package app.sepzok.runtime.studio

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CloudSessionPersistTest {
    @Test
    fun chromeScriptCallsApplyNativeSession() {
        val refresh = "R".repeat(32)
        val script = CloudSessionPersist.chromeApplyScript("access-2", refresh)
        assertTrue(script.contains("__sepzokApplyNativeSession"))
        assertTrue(script.contains("\"sessionToken\":\"access-2\""))
        assertTrue(script.contains(refresh))
        assertFalse(script.contains("hostProbe"))
        assertFalse(script.contains("adoptSession"))
    }

    @Test
    fun chromeScriptOmitsBlankRefresh() {
        val script = CloudSessionPersist.chromeApplyScript("access-2", "  ")
        assertTrue(script.contains("\"refreshToken\":\"\""))
    }
}
