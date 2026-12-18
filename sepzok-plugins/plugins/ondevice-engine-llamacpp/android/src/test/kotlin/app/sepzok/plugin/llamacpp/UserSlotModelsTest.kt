package app.sepzok.plugin.llamacpp

import app.sepzok.runtime.ondevice.UserSlotArch
import org.junit.After
import app.sepzok.runtime.llm.LlmOnDeviceException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class UserSlotModelsTest {
    @After
    fun reset() {
        UserSlotArch.resetForTests()
    }

    @Test
    fun importedArchitecturesStayOffUntilTheEngineInstalls() {
        assertFalse(UserSlotArch.allowText("qwen35"))
        assertFalse(UserSlotArch.allowVision("qwen35"))
        assertEquals("user-slot", UserSlotArch.profile("qwen35"))
        UserSlotModels.install()
        assertTrue(UserSlotArch.allowText("qwen35"))
        assertTrue(UserSlotArch.allowText("llama"))
        assertTrue(UserSlotArch.allowVision("qwen2vl"))
        assertFalse(UserSlotArch.allowVision("llama"))
        assertFalse(UserSlotArch.allowText("unknown"))
        assertEquals("qwen35", UserSlotArch.profile("qwen35"))
        assertEquals("minicpm5", UserSlotArch.profile("minicpm"))
        assertEquals("user-slot", UserSlotArch.profile("llama"))
        assertEquals(1024, UserSlotArch.contextWindow(9000, false))
        assertEquals(512, UserSlotArch.contextWindow(4000, false))
        assertEquals(512, UserSlotArch.contextWindow(4000, true))
    }

    @Test
    fun importedContextStaysOffUntilTheEngineInstalls() {
        try {
            UserSlotArch.contextWindow(8000, false)
            throw AssertionError("missing engine should refuse a context window")
        } catch (error: LlmOnDeviceException) {
            assertEquals("engine_not_installed", error.code)
        }
    }
}
