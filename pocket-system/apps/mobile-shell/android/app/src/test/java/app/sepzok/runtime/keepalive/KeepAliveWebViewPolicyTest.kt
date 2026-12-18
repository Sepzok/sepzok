package app.sepzok.runtime.keepalive

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class KeepAliveWebViewPolicyTest {
    @Test
    fun idleKeepsRendererAndSkipsResumeTimers() {
        assertFalse(KeepAliveWebViewPolicy.waivedWhenNotVisible(0))
        assertFalse(KeepAliveWebViewPolicy.shouldResumeTimersOnPause(0))
        assertTrue(KeepAliveWebViewPolicy.shouldPinRenderer(0))
    }

    @Test
    fun oneLeasePinsRendererAndResumesTimers() {
        assertFalse(KeepAliveWebViewPolicy.waivedWhenNotVisible(1))
        assertTrue(KeepAliveWebViewPolicy.shouldResumeTimersOnPause(1))
        assertTrue(KeepAliveWebViewPolicy.shouldPinRenderer(1))
        assertTrue(KeepAliveWebViewPolicy.shouldTickResume(1))
    }

    @Test
    fun manyLeasesStayPinned() {
        assertFalse(KeepAliveWebViewPolicy.waivedWhenNotVisible(3))
        assertTrue(KeepAliveWebViewPolicy.shouldResumeTimersOnPause(3))
        assertTrue(KeepAliveWebViewPolicy.shouldPinRenderer(3))
        assertTrue(KeepAliveWebViewPolicy.shouldTickResume(3))
    }

    @Test
    fun idleDoesNotTickResume() {
        assertFalse(KeepAliveWebViewPolicy.shouldTickResume(0))
        assertTrue(KeepAliveWebViewPolicy.RESUME_TICK_MS > 0L)
        assertTrue(KeepAliveWebViewPolicy.RESUME_TICK_MS <= 5_000L)
    }
}
