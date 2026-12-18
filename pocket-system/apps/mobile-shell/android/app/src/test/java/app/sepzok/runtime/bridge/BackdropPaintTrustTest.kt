package app.sepzok.runtime.bridge

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BackdropPaintTrustTest {
    @Test
    fun vivoAndIqooBrandOrManufacturerTrustCss() {
        assertEquals(BackdropPaintTrust.MODE_CSS, BackdropPaintTrust.modeFor("vivo", "vivo"))
        assertEquals(BackdropPaintTrust.MODE_CSS, BackdropPaintTrust.modeFor("iQOO", "vivo"))
        assertEquals(BackdropPaintTrust.MODE_CSS, BackdropPaintTrust.modeFor("vivo", "iQOO"))
        assertEquals(BackdropPaintTrust.MODE_CSS, BackdropPaintTrust.modeFor("  VIVO ", null))
        assertEquals(BackdropPaintTrust.MODE_CSS, BackdropPaintTrust.modeFor(null, " iqoo\t"))
    }

    @Test
    fun otherDevicesKeepTheProbe() {
        assertEquals(BackdropPaintTrust.MODE_PROBE, BackdropPaintTrust.modeFor("Redmi", "Xiaomi"))
        assertEquals(BackdropPaintTrust.MODE_PROBE, BackdropPaintTrust.modeFor("google", "Google"))
        assertEquals(BackdropPaintTrust.MODE_PROBE, BackdropPaintTrust.modeFor(null, null))
        assertEquals(BackdropPaintTrust.MODE_PROBE, BackdropPaintTrust.modeFor("", ""))
    }

    @Test
    fun matchIsExactNameNotSubstring() {
        assertFalse(BackdropPaintTrust.isTrustedName("vivox"))
        assertFalse(BackdropPaintTrust.isTrustedName("iqoo-pro-like"))
        assertFalse(BackdropPaintTrust.isTrustedName("vivo-clone"))
        assertTrue(BackdropPaintTrust.isTrustedName("vivo"))
    }

    @Test
    fun replyCarriesBrandAndModelVerbatim() {
        assertEquals(
            "{\"mode\":\"css\",\"brand\":\"vivo\",\"model\":\"V2145A\"}",
            BackdropPaintTrust.replyJson("css", "vivo", "V2145A"),
        )
        assertEquals(
            "{\"mode\":\"probe\",\"brand\":null,\"model\":null}",
            BackdropPaintTrust.replyJson("probe", null, null),
        )
    }

    @Test
    fun replyEscapesQuotesBackslashesAndControlChars() {
        assertEquals(
            "{\"mode\":\"probe\",\"brand\":\"a\\\"b\\\\c\",\"model\":\"x\\u0001\"}",
            BackdropPaintTrust.replyJson("probe", "a\"b\\c", "x\u0001"),
        )
    }
}
