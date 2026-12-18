package app.sepzok.runtime.studio

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioLivePreviewCaptureTest {
    @Test
    fun captureWithoutOverlayFailsHonestly() {
        val out = StudioLivePreview.capture()
        assertFalse(out.optBoolean("ok"))
        assertTrue(out.optString("error").isNotBlank())
        assertFalse(out.has("dataUrl") && out.optString("dataUrl").startsWith("data:image/"))
    }
}
