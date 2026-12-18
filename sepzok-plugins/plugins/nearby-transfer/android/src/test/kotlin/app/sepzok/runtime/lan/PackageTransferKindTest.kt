package app.sepzok.runtime.lan

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PackageTransferKindTest {
    @Test
    fun normalizeMapsLegacySepzokAppToPocketApp() {
        assertEquals("pocket-app", PackageTransferCore.normalizeTransferKind("sepzok-app"))
        assertEquals("pocket-app", PackageTransferCore.normalizeTransferKind("pocket-app"))
        assertEquals("file", PackageTransferCore.normalizeTransferKind("file"))
        assertEquals("pick", PackageTransferCore.normalizeTransferKind("pick"))
    }

    @Test
    fun isAppPackageKindAcceptsWireAndLegacy() {
        assertTrue(PackageTransferCore.isAppPackageKind("pocket-app"))
        assertTrue(PackageTransferCore.isAppPackageKind("sepzok-app"))
        assertFalse(PackageTransferCore.isAppPackageKind("file"))
        assertFalse(PackageTransferCore.isAppPackageKind("pick"))
    }
}
