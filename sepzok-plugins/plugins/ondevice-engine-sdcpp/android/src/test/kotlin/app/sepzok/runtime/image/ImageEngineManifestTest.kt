package app.sepzok.runtime.image

import java.io.File
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class ImageEngineManifestTest {
    @get:Rule
    val tmp = TemporaryFolder()

    @Test
    fun isInstalledInRequiresMarkerAndSo() {
        val root = tmp.newFolder("image-engine")
        assertFalse(ImageEngineManifest.isInstalledIn(root))

        File(root, ".installed").writeText("sha")
        assertFalse(ImageEngineManifest.isInstalledIn(root))

        val libs = File(root, "arm64-v8a")
        libs.mkdirs()
        File(libs, "libsepzok_image.so").writeText("so")
        assertTrue(ImageEngineManifest.isInstalledIn(root))
    }

    @Test
    fun isInstalledInRejectsMissingMarker() {
        val root = tmp.newFolder("image-engine")
        val libs = File(root, "arm64-v8a")
        libs.mkdirs()
        File(libs, "libsepzok_image.so").writeText("so")
        assertFalse(ImageEngineManifest.isInstalledIn(root))
    }
}
