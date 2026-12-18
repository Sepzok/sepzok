package app.sepzok.plugin.pack

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PackSignerNameTest {
    @Test
    fun usesLightAppName() {
        assertEquals("记账", PackSignerName.commonName("记账"))
    }

    @Test
    fun dropsPublisherBrand() {
        assertEquals("应用", PackSignerName.commonName("随造"))
        assertEquals("记账", PackSignerName.commonName("随造记账"))
        assertEquals("Player", PackSignerName.commonName("Sepzok Player"))
        assertEquals("Notes", PackSignerName.commonName("SEPZOK Notes"))
        assertTrue(PackSignerName.claimsPublisher("CN=Sepzok Player"))
        assertFalse(PackSignerName.claimsPublisher("CN=记账"))
        assertFalse(PackSignerName.claimsPublisher("CN=应用"))
    }

    @Test
    fun capsCommonNameAt64Utf8Bytes() {
        val name = PackSignerName.commonName("记".repeat(40))
        assertTrue(name.toByteArray(Charsets.UTF_8).size <= 64)
        assertEquals(21, name.length)
    }
}
