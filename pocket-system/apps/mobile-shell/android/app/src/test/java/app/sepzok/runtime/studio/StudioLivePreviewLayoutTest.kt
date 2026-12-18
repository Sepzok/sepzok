package app.sepzok.runtime.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioLivePreviewLayoutTest {
    @Test
    fun emulatorDpr2625MapsVisualCssToChromePx() {
        val layout =
            StudioLivePreviewLayout.overlayLayoutPx(
                visualLeft = 25.0,
                visualTop = 92.0,
                visualWidth = 293.0,
                visualHeight = 634.0,
                viewportWidth = 412.0,
                viewportHeight = 915.0,
                chromeLeftPx = 0,
                chromeTopPx = 0,
                chromeWidthPx = 1082,
                chromeHeightPx = 2402,
                cssWidth = 390.0,
                cssHeight = 844.0,
            )
        assertNotNull(layout)
        assertEquals(66, layout!!.left)
        assertEquals(242, layout.top)
        assertEquals(769, layout.width)
        assertEquals(1664, layout.height)
        assertEquals(75, layout.initialScalePercent)
        assertEquals(0, layout.cornerRadiusPx)
    }

    @Test
    fun density2UsesTheSameCssSlot() {
        val layout =
            StudioLivePreviewLayout.overlayLayoutPx(
                visualLeft = 25.0,
                visualTop = 92.0,
                visualWidth = 293.0,
                visualHeight = 634.0,
                viewportWidth = 412.0,
                viewportHeight = 915.0,
                chromeLeftPx = 0,
                chromeTopPx = 0,
                chromeWidthPx = 824,
                chromeHeightPx = 1830,
                cssWidth = 390.0,
                cssHeight = 844.0,
            )
        assertNotNull(layout)
        assertEquals(50, layout!!.left)
        assertEquals(184, layout.top)
        assertEquals(586, layout.width)
        assertEquals(1268, layout.height)
        assertEquals(75, layout.initialScalePercent)
        assertEquals(0, layout.cornerRadiusPx)
    }

    @Test
    fun imeShorterChromeKeepsPhoneAspect() {
        val plain =
            StudioLivePreviewLayout.overlayLayoutPx(
                visualLeft = 25.0,
                visualTop = 92.0,
                visualWidth = 293.0,
                visualHeight = 634.0,
                viewportWidth = 412.0,
                viewportHeight = 915.0,
                chromeLeftPx = 0,
                chromeTopPx = 0,
                chromeWidthPx = 1082,
                chromeHeightPx = 1400,
                cssWidth = 390.0,
                cssHeight = 844.0,
            )
        assertNotNull(plain)
        assertEquals(66, plain!!.left)
        assertEquals(242, plain.top)
        assertEquals(769, plain.width)
        assertEquals(1665, plain.height)
        assertTrue(plain.height > 1600)
        val bezel =
            StudioLivePreviewLayout.overlayLayoutPx(
                visualLeft = 25.0,
                visualTop = 92.0,
                visualWidth = 293.0,
                visualHeight = 634.0,
                viewportWidth = 412.0,
                viewportHeight = 915.0,
                chromeLeftPx = 0,
                chromeTopPx = 0,
                chromeWidthPx = 1082,
                chromeHeightPx = 1400,
                cssWidth = 390.0,
                cssHeight = 844.0,
                bezel = true,
            )
        assertNotNull(bezel)
        assertEquals(833, bezel!!.width)
        assertEquals(1728, bezel.height)
        assertEquals(
            2402.0 / 915.0,
            StudioLivePreviewLayout.verticalScale(1082.0 / 412.0, 2402.0 / 915.0),
            0.0,
        )
    }

    @Test
    fun bezelCornerFollowsVisualScale() {
        val layout =
            StudioLivePreviewLayout.overlayLayoutPx(
                visualLeft = 25.0,
                visualTop = 92.0,
                visualWidth = 293.0,
                visualHeight = 634.0,
                viewportWidth = 412.0,
                viewportHeight = 915.0,
                chromeLeftPx = 0,
                chromeTopPx = 0,
                chromeWidthPx = 1082,
                chromeHeightPx = 2402,
                cssWidth = 390.0,
                cssHeight = 844.0,
                bezel = true,
            )
        assertNotNull(layout)
        assertEquals(34, layout!!.left)
        assertEquals(211, layout.top)
        assertEquals(833, layout.width)
        assertEquals(1727, layout.height)
        assertEquals(124, layout.cornerRadiusPx)
        assertEquals(75, layout.initialScalePercent)
    }

    @Test
    fun alreadyPhysicalVisualMustNotBeFedIn() {
        val wrong =
            StudioLivePreviewLayout.overlayLayoutPx(
                visualLeft = 25.0 * 2.625,
                visualTop = 92.0 * 2.625,
                visualWidth = 293.0 * 2.625,
                visualHeight = 634.0 * 2.625,
                viewportWidth = 412.0,
                viewportHeight = 915.0,
                chromeLeftPx = 0,
                chromeTopPx = 0,
                chromeWidthPx = 1082,
                chromeHeightPx = 2402,
                cssWidth = 390.0,
                cssHeight = 844.0,
            )
        assertNotNull(wrong)
        assertTrue(wrong!!.width > 1500)
        assertTrue(wrong.width != 769)
    }

    @Test
    fun missingChromeOrViewportReturnsNull() {
        assertNull(
            StudioLivePreviewLayout.overlayLayoutPx(
                25.0, 92.0, 293.0, 634.0,
                412.0, 915.0,
                0, 0, 0, 2402,
                390.0, 844.0,
            ),
        )
        assertNull(
            StudioLivePreviewLayout.overlayLayoutPx(
                25.0, 92.0, 1.0, 634.0,
                412.0, 915.0,
                0, 0, 1082, 2402,
                390.0, 844.0,
            ),
        )
        assertNull(
            StudioLivePreviewLayout.overlayLayoutPx(
                Double.NaN, 92.0, 293.0, 634.0,
                412.0, 915.0,
                0, 0, 1082, 2402,
                390.0, 844.0,
            ),
        )
    }

    @Test
    fun sameAppEntryDoesNotReload() {
        assertFalse(
            StudioLivePreviewLayout.shouldLoadDocument("a", "index.html", "a", "index.html"),
        )
        assertTrue(
            StudioLivePreviewLayout.shouldLoadDocument("a", "index.html", "a", "page.html"),
        )
        assertTrue(
            StudioLivePreviewLayout.shouldLoadDocument("", "", "a", "index.html"),
        )
    }

    @Test
    fun reloadKeepsLastCssBox() {
        val last =
            org.json.JSONObject()
                .put("left", 25)
                .put("top", 92)
                .put("width", 293)
                .put("height", 634)
                .put("cssWidth", 390)
                .put("viewportWidth", 412)
        val next = org.json.JSONObject().put("appId", "a").put("entry", "index.html")
        val merged = StudioLivePreviewLayout.mergeShowBody(last, next)
        assertEquals(293, merged.getInt("width"))
        assertEquals(412, merged.getInt("viewportWidth"))
        assertEquals("a", merged.getString("appId"))
    }

    @Test
    fun mergeOverwritesTrialHint() {
        val last =
            org.json.JSONObject()
                .put("cssWidth", 390)
                .put("trialHint", "现在是测试，填的内容不会带到正式使用")
        val next = org.json.JSONObject().put("trialHint", "")
        val merged = StudioLivePreviewLayout.mergeShowBody(last, next)
        assertEquals("", merged.getString("trialHint"))
        assertEquals(390, merged.getInt("cssWidth"))
    }
}
