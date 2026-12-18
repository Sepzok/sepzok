package app.sepzok.runtime

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class PricingOverlayTest {
    @Test
    fun backKeyPrefersHistoryThenClose() {
        assertEquals(PricingOverlayBack.Action.GO_BACK, PricingOverlayBack.decide(true, true))
        assertEquals(PricingOverlayBack.Action.CLOSE, PricingOverlayBack.decide(true, false))
        assertNull(PricingOverlayBack.decide(false, true))
    }

    @Test
    fun billingReturnUriMatchesApplicationScheme() {
        val pkg = "com.sepzok.app"
        assertTrue(isBillingReturn(pkg, "billing", "/return", pkg))
        assertTrue(isBillingReturn(pkg, "billing", "/return/ok", pkg))
        assertFalse(isBillingReturn(pkg, "billing", "/returned", pkg))
        assertFalse(isBillingReturn(pkg, "billing", "/checkout", pkg))
        assertFalse(isBillingReturn("https", "example.com", "/billing/return", pkg))
        assertFalse(isBillingReturn("com.other.app", "billing", "/return", pkg))
        assertFalse(isBillingReturn(pkg, "billing", null, pkg))
        assertFalse(isBillingReturn(pkg, "billing", "/return", ""))
        assertFalse(isBillingReturnUri(null, pkg))
    }

    @Test
    fun overlayCloseNotifiesHostBillingReturn() {
        val root = checkNotNull(findAndroidAppSrc()) { "Android app src not found" }
        val src = File(root, "main/java/app/sepzok/runtime/PricingOverlay.kt").readText()
        assertTrue(src.contains("sepzok:billing-return"))
        val main = File(root, "main/java/app/sepzok/runtime/bridge/PocketBridge.kt").readText()
        assertTrue(main.contains("PayFrameChannel"))
        assertFalse(main.contains("PayFrameChannel.install(webView)"))
        assertTrue(src.contains("PayFrameChannel.install(overlay)"))
    }

    private fun findAndroidAppSrc(): File? {
        var dir = File(".").absoluteFile
        repeat(8) {
            val nested = File(dir, "apps/mobile-shell/android/app/src")
            val local = File(dir, "src")
            when {
                File(nested, "main/java/app/sepzok/runtime/PricingOverlay.kt").isFile -> return nested
                File(local, "main/java/app/sepzok/runtime/PricingOverlay.kt").isFile -> return local
            }
            dir = dir.parentFile ?: return null
        }
        return null
    }
}