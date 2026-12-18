package app.sepzok.runtime

/**
 * Cold-start first frame: show the last host snapshot only when the incoming
 * intent will keep the live host (not open=/share/VIEW).
 *
 * Capture must happen while the UI is still painted (focus loss / foreground
 * tick). Relying only on onPause PixelCopy leaves a stale JPEG whenever the
 * copy fails or the process dies before the async write.
 */
object HostColdStartPolicy {
    const val DISMISS_TIMEOUT_MS: Long = 8_000L
    const val JPEG_QUALITY: Int = 62
    const val MAX_EDGE_PX: Int = 720

    /** While resumed, refresh the cover at most this often. */
    const val FOREGROUND_CAPTURE_MIN_INTERVAL_MS: Long = 20_000L

    /** Older covers are worse than a plain window fill — skip the overlay. */
    const val MAX_FRAME_AGE_MS: Long = 36L * 60L * 60L * 1000L

    fun shouldShowLastFrame(
        hasFrame: Boolean,
        hasOpenParam: Boolean,
        hasSharePayload: Boolean,
        action: String?,
        frameAgeMs: Long? = null,
    ): Boolean {
        if (!hasFrame) return false
        if (frameAgeMs != null && frameAgeMs > MAX_FRAME_AGE_MS) return false
        if (HostStartNavigation.shouldReloadWebView(action, hasOpenParam, hasSharePayload)) {
            return false
        }
        return true
    }

    /**
     * Only the host home surface (JS home/scene) may refresh the cover.
     * Leaving studio/settings/run must not overwrite the last home JPEG.
     */
    fun shouldCaptureLastFrame(
        isFinishing: Boolean,
        overlayVisible: Boolean,
        onHomeSurface: Boolean,
    ): Boolean {
        if (isFinishing) return false
        if (overlayVisible) return false
        if (!onHomeSurface) return false
        return true
    }

    /**
     * Throttled capture while the activity still has a painted frame.
     * [urgent] (focus loss / pause) ignores the interval, but never
     * bypasses the home-surface gate.
     */
    fun shouldAttemptCapture(
        isFinishing: Boolean,
        overlayVisible: Boolean,
        onHomeSurface: Boolean,
        nowMs: Long,
        lastAttemptAtMs: Long,
        urgent: Boolean,
    ): Boolean {
        if (!shouldCaptureLastFrame(isFinishing, overlayVisible, onHomeSurface)) {
            return false
        }
        if (urgent) return true
        if (lastAttemptAtMs <= 0L) return true
        return nowMs - lastAttemptAtMs >= FOREGROUND_CAPTURE_MIN_INTERVAL_MS
    }

    /**
     * Hardware WebView.draw() after pause is often the window fill
     * (#f3f6fb brand / legacy #f2f2f7 / white). Storing that makes the next
     * cold start a blank sheet.
     */
    fun isNearColdStartFill(argb: Int): Boolean {
        val r = (argb shr 16) and 0xFF
        val g = (argb shr 8) and 0xFF
        val b = argb and 0xFF
        return nearChannel(r, g, b, 0xF3, 0xF6, 0xFB) ||
            nearChannel(r, g, b, 0xF2, 0xF2, 0xF7) ||
            nearChannel(r, g, b, 0xFF, 0xFF, 0xFF)
    }

    fun isUsableLastFrame(
        width: Int,
        height: Int,
        sampleCount: Int,
        nearFillCount: Int,
    ): Boolean {
        if (width < 8 || height < 8) return false
        if (sampleCount <= 0) return false
        return nearFillCount * 100 < sampleCount * 92
    }

    private fun nearChannel(
        r: Int,
        g: Int,
        b: Int,
        tr: Int,
        tg: Int,
        tb: Int,
    ): Boolean {
        return kotlin.math.abs(r - tr) <= 18 &&
            kotlin.math.abs(g - tg) <= 18 &&
            kotlin.math.abs(b - tb) <= 18
    }
}
