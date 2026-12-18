package app.sepzok.plugin.llamacpp

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class OnDeviceChatVisionTest {
    @Test
    fun visionFollowsTheFamilyCatalog() {
        assertTrue(OnDeviceChatVision.matches("qwen35-08b"))
        assertTrue(OnDeviceChatVision.matches("qwen35-9b"))
        assertFalse(OnDeviceChatVision.matches("minicpm5-2b"))
        assertFalse(OnDeviceChatVision.matches("smollm-135m"))
        assertFalse(OnDeviceChatVision.matches("needle2"))
        assertFalse(OnDeviceChatVision.matches("MiniCPM"))
        assertFalse(OnDeviceChatVision.matches("qwen25-vl-3b"))
    }
}
