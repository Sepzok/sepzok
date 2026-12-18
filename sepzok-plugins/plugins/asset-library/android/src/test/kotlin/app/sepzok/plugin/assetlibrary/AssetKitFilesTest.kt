package app.sepzok.plugin.assetlibrary

import app.sepzok.plugin.AssetKitBridge
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class AssetKitFilesTest {
    @get:Rule
    val tmp = TemporaryFolder()

    @Test
    fun servesJsUnderAssetKitsAndRejectsTraversal() {
        val filesDir = tmp.newFolder("files")
        val dest = File(filesDir, "asset-kits/webgl-core/textures-core.js")
        dest.parentFile.mkdirs()
        dest.writeText("ok()")

        val hit = AssetKitFiles.resolve(filesDir, "webgl-core/textures-core.js")
        assertEquals(dest.canonicalFile, hit)

        assertNull(AssetKitFiles.resolve(filesDir, "../textures-core.js"))
        assertNull(
            AssetKitFiles.resolve(
                filesDir,
                "webgl-core/../../asset-kits/webgl-core/textures-core.js",
            ),
        )
        assertNull(AssetKitFiles.resolve(filesDir, "webgl-core/notes.txt"))
        assertNull(AssetKitFiles.resolve(filesDir, "missing/nope.js"))
    }
}

class WebglCorePackManifestTest {
    @Test
    fun filesLayoutMatchesTsTwin() {
        AssetKitBridge.moduleBase = "https://example.test/asset-kits/modules"
        try {
            val spec = WebglCorePackManifest.toSpec()
            assertEquals("webgl-core-ondevice", spec.id)
            assertEquals("asset-kits/webgl-core", spec.installRelDir)
            assertEquals(3, spec.files.size)
            assertEquals(4_091_138L, spec.bytes)
            assertTrue(spec.files.all { it.url.startsWith("https://example.test/asset-kits/modules/") })
            assertTrue(spec.files.all { it.sha256.length == 64 })
        } finally {
            AssetKitBridge.moduleBase = null
        }
    }
}
