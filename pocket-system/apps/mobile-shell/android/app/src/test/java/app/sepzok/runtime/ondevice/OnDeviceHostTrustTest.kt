package app.sepzok.runtime.ondevice

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class OnDeviceHostTrustTest {
    @Test
    fun officialPackagesOnly() {
        assertTrue(OnDeviceHostTrust.isOfficialHostPackage("com.sepzok.app.oss.x"))
        assertTrue(OnDeviceHostTrust.isOfficialHostPackage("com.sepzok.app.oss.x.dev"))
        assertFalse(OnDeviceHostTrust.isOfficialHostPackage("com.sepzok.app.oss"))
        assertFalse(OnDeviceHostTrust.isOfficialHostPackage("com.sepzok.app.oss.dev"))
        assertFalse(OnDeviceHostTrust.isOfficialHostPackage("com.sepzok.app"))
        assertFalse(OnDeviceHostTrust.isOfficialHostPackage("com.example.store"))
        assertFalse(OnDeviceHostTrust.isOfficialHostPackage("com.example.legacy"))
        assertFalse(OnDeviceHostTrust.isOfficialHostPackage("com.example.preview"))
        assertFalse(OnDeviceHostTrust.isOfficialHostPackage("com.example.preview.extra"))
        assertFalse(OnDeviceHostTrust.isOfficialHostPackage("com.example.legacy.dev"))
        assertFalse(OnDeviceHostTrust.isOfficialHostPackage("app.example.runtime"))
        assertFalse(OnDeviceHostTrust.isOfficialHostPackage("app.example.runtime.dev"))
        assertFalse(OnDeviceHostTrust.isOfficialHostPackage("com.example.lite"))
        assertFalse(OnDeviceHostTrust.isOfficialHostPackage("com.example.lite.extra"))
        assertFalse(OnDeviceHostTrust.isOfficialHostPackage("app.abcdefgh.play.x0123456789a"))
        assertFalse(OnDeviceHostTrust.isOfficialHostPackage(null))
    }

    @Test
    fun playPackagesNeverCountAsLibrary() {
        assertTrue(OnDeviceHostTrust.isPlayPackage("app.abcdefgh.play.x0123456789a"))
        assertFalse(OnDeviceHostTrust.isOfficialHostPackage("app.abcdefgh.play.x0123456789a"))
    }

    @Test
    fun certPinMustMatchExactly() {
        val actual = setOf("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
        val pinned = setOf("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
        val other = setOf("bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb")
        assertTrue(OnDeviceHostTrust.certMatches(actual, pinned))
        assertFalse(OnDeviceHostTrust.certMatches(actual, other))
        assertFalse(OnDeviceHostTrust.certMatches(actual, emptySet()))
        assertFalse(OnDeviceHostTrust.certMatches(emptySet(), pinned))
    }
}
