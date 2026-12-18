package app.sepzok.runtime.llm

import app.sepzok.plugin.ToolModelBridge
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class NeedleEngineManifestTest {
    @get:Rule
    val tmp = TemporaryFolder()

    @Test
    fun packIdMatchesTheHostBridge() {
        assertEquals(ToolModelBridge.PACK_ID, NeedleEngineManifest.PACK_ID)
    }

    @Test
    fun isInstalledInRequiresMarkerAndSo() {
        val root = tmp.newFolder("needle-engine")
        assertFalse(NeedleEngineManifest.isInstalledIn(root))

        File(root, ".installed").writeText("sha")
        assertFalse(NeedleEngineManifest.isInstalledIn(root))

        val libs = File(root, "arm64-v8a")
        libs.mkdirs()
        File(libs, "libsepzok_needle.so").writeText("so")
        assertTrue(NeedleEngineManifest.isInstalledIn(root))
    }

    @Test
    fun isInstalledInRejectsMissingMarker() {
        val root = tmp.newFolder("needle-engine")
        val libs = File(root, "arm64-v8a")
        libs.mkdirs()
        File(libs, "libsepzok_needle.so").writeText("so")
        assertFalse(NeedleEngineManifest.isInstalledIn(root))
    }
}
