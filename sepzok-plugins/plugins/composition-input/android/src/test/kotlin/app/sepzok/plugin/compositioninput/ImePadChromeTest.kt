package app.sepzok.plugin.compositioninput

import app.sepzok.plugin.compositioninput.R
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ImePadChromeTest {
    @Test
    fun everydayUsesDoughDrawables() {
        val everyday = ImePadChrome.Appearance.EVERYDAY
        val secret = ImePadChrome.Appearance.SECRET
        assertEquals(R.drawable.ime_qwerty_panel_bg, ImePadChrome.panelBg(everyday))
        assertEquals(R.drawable.ime_qwerty_key, ImePadChrome.letterKey(everyday))
        assertEquals(R.drawable.ime_qwerty_key_special, ImePadChrome.specialKey(everyday))
        assertEquals(R.drawable.ime_qwerty_key_enter, ImePadChrome.enterKey(everyday))
        assertTrue(ImePadChrome.showsPopalMark(everyday))
        assertEquals(R.drawable.ime_panel_bg, ImePadChrome.panelBg(secret))
        assertEquals(R.drawable.ime_key, ImePadChrome.letterKey(secret))
        assertFalse(ImePadChrome.showsPopalMark(secret))
        assertNotEquals(ImePadChrome.inkRes(everyday), ImePadChrome.inkRes(secret))
        assertNotEquals(ImePadChrome.enterInkRes(everyday), ImePadChrome.enterInkRes(secret))
    }
}
