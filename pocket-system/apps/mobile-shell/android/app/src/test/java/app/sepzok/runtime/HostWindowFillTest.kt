package app.sepzok.runtime

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class HostWindowFillTest {
    @Test
    fun parseThemeColorAcceptsRgbAndRrggbb() {
        assertEquals(0xFFF3F6FB.toInt(), HostWindowFill.parseThemeColor("#f3f6fb"))
        assertEquals(0xFF112233.toInt(), HostWindowFill.parseThemeColor("#123"))
        assertEquals(0xFF0B1220.toInt(), HostWindowFill.parseThemeColor("#0b1220ff"))
    }

    @Test
    fun parseThemeColorRejectsInvalid() {
        assertNull(HostWindowFill.parseThemeColor("red"))
        assertNull(HostWindowFill.parseThemeColor("#gg0000"))
        assertNull(HostWindowFill.parseThemeColor(""))
    }
}
