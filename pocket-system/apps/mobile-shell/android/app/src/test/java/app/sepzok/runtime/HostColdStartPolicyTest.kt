package app.sepzok.runtime

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class HostColdStartPolicyTest {
    @Test
    fun launcherWithFrameShowsOverlay() {
        assertTrue(
            HostColdStartPolicy.shouldShowLastFrame(
                hasFrame = true,
                hasOpenParam = false,
                hasSharePayload = false,
                action = HostStartNavigation.ACTION_MAIN,
            ),
        )
    }

    @Test
    fun missingFrameDoesNotShow() {
        assertFalse(
            HostColdStartPolicy.shouldShowLastFrame(
                hasFrame = false,
                hasOpenParam = false,
                hasSharePayload = false,
                action = HostStartNavigation.ACTION_MAIN,
            ),
        )
    }

    @Test
    fun openAndShareSkipOverlay() {
        assertFalse(
            HostColdStartPolicy.shouldShowLastFrame(
                hasFrame = true,
                hasOpenParam = true,
                hasSharePayload = false,
                action = HostStartNavigation.ACTION_MAIN,
            ),
        )
        assertFalse(
            HostColdStartPolicy.shouldShowLastFrame(
                hasFrame = true,
                hasOpenParam = false,
                hasSharePayload = true,
                action = HostStartNavigation.ACTION_SEND,
            ),
        )
        assertFalse(
            HostColdStartPolicy.shouldShowLastFrame(
                hasFrame = true,
                hasOpenParam = false,
                hasSharePayload = false,
                action = HostStartNavigation.ACTION_VIEW,
            ),
        )
    }

    @Test
    fun staleFrameDoesNotShow() {
        assertFalse(
            HostColdStartPolicy.shouldShowLastFrame(
                hasFrame = true,
                hasOpenParam = false,
                hasSharePayload = false,
                action = HostStartNavigation.ACTION_MAIN,
                frameAgeMs = HostColdStartPolicy.MAX_FRAME_AGE_MS + 1L,
            ),
        )
        assertTrue(
            HostColdStartPolicy.shouldShowLastFrame(
                hasFrame = true,
                hasOpenParam = false,
                hasSharePayload = false,
                action = HostStartNavigation.ACTION_MAIN,
                frameAgeMs = HostColdStartPolicy.MAX_FRAME_AGE_MS / 2L,
            ),
        )
    }

    @Test
    fun captureSkipsFinishingOverlayAndNonHome() {
        assertTrue(HostColdStartPolicy.shouldCaptureLastFrame(false, false, true))
        assertFalse(HostColdStartPolicy.shouldCaptureLastFrame(true, false, true))
        assertFalse(HostColdStartPolicy.shouldCaptureLastFrame(false, true, true))
        assertFalse(HostColdStartPolicy.shouldCaptureLastFrame(false, false, false))
        assertFalse(
            HostColdStartPolicy.shouldAttemptCapture(
                isFinishing = false,
                overlayVisible = false,
                onHomeSurface = false,
                nowMs = 100_000L,
                lastAttemptAtMs = 0L,
                urgent = true,
            ),
        )
    }

    @Test
    fun foregroundCaptureRespectsThrottleUnlessUrgent() {
        val now = 100_000L
        assertTrue(
            HostColdStartPolicy.shouldAttemptCapture(
                isFinishing = false,
                overlayVisible = false,
                onHomeSurface = true,
                nowMs = now,
                lastAttemptAtMs = 0L,
                urgent = false,
            ),
        )
        assertFalse(
            HostColdStartPolicy.shouldAttemptCapture(
                isFinishing = false,
                overlayVisible = false,
                onHomeSurface = true,
                nowMs = now,
                lastAttemptAtMs = now - 1_000L,
                urgent = false,
            ),
        )
        assertTrue(
            HostColdStartPolicy.shouldAttemptCapture(
                isFinishing = false,
                overlayVisible = false,
                onHomeSurface = true,
                nowMs = now,
                lastAttemptAtMs = now - 1_000L,
                urgent = true,
            ),
        )
        assertTrue(
            HostColdStartPolicy.shouldAttemptCapture(
                isFinishing = false,
                overlayVisible = false,
                onHomeSurface = true,
                nowMs = now,
                lastAttemptAtMs = now - HostColdStartPolicy.FOREGROUND_CAPTURE_MIN_INTERVAL_MS,
                urgent = false,
            ),
        )
    }

    @Test
    fun dismissTimeoutIsBounded() {
        assertTrue(HostColdStartPolicy.DISMISS_TIMEOUT_MS in 2_000L..12_000L)
        assertTrue(HostColdStartPolicy.MAX_EDGE_PX in 360..1080)
        assertTrue(HostColdStartPolicy.FOREGROUND_CAPTURE_MIN_INTERVAL_MS in 10_000L..60_000L)
        assertTrue(HostColdStartPolicy.MAX_FRAME_AGE_MS in 12L * 3_600_000L..72L * 3_600_000L)
    }

    @Test
    fun blankFillIsNotAUsableLastFrame() {
        assertTrue(HostColdStartPolicy.isNearColdStartFill(0xFFF3F6FB.toInt()))
        assertTrue(HostColdStartPolicy.isNearColdStartFill(0xFFF2F2F7.toInt()))
        assertTrue(HostColdStartPolicy.isNearColdStartFill(0xFFFFFFFF.toInt()))
        assertFalse(HostColdStartPolicy.isNearColdStartFill(0xFF5C3A24.toInt()))
        assertFalse(HostColdStartPolicy.isUsableLastFrame(720, 1280, 9, 9))
        assertFalse(HostColdStartPolicy.isUsableLastFrame(4, 4, 9, 0))
        assertTrue(HostColdStartPolicy.isUsableLastFrame(720, 1280, 9, 1))
        assertTrue(HostColdStartPolicy.isUsableLastFrame(844, 390, 9, 2))
    }
}
