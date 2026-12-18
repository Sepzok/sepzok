package app.sepzok.runtime.image

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import app.sepzok.plugin.OnDevicePackHostGate
import app.sepzok.runtime.ondevice.OnDevicePackHosts

class ImageModelManifestTest {
    @Before
    fun installHosts() {
        OnDevicePackHostGate.allowed = { OnDevicePackHosts.ALLOWED }
        OnDevicePackHostGate.allowedUrl = { url -> OnDevicePackHosts.isAllowedUrl(url) }
    }
    @Test
    fun sdTurboMatchesSpaCatalog() {
        val entry = ImageModelManifest.find("image-ondevice-fast")
        assertNotNull(entry)
        assertEquals("sd_turbo.safetensors", entry!!.fileName)
        assertEquals(5_214_561_328L, entry.sizeBytes)
        assertEquals(
            "3f067a1b943cf162f2b8f8588f6cf5824bd5b4c7d1d88d87164b9ca123616549",
            entry.sha256,
        )
        assertEquals("AI-ModelScope/sd-turbo", entry.modelScopeId)
        assertEquals(6144L, entry.minTotalRamMb)
        assertEquals(null, entry.toSpec().shareKind)
    }

    @Test
    fun downloadUrlsAreModelScopeOnly() {
        val entry = ImageModelManifest.find("image-ondevice-fast")!!
        val urls = entry.downloadUrls()
        assertEquals(1, urls.size)
        assertEquals(
            "https://www.modelscope.cn/models/AI-ModelScope/sd-turbo/resolve/master/sd_turbo.safetensors",
            urls[0],
        )
        assertTrue(ImageModelManifest.isAllowedUrl(urls[0]))
        assertTrue(urls.none { it.contains("huggingface.co") })
    }

    @Test
    fun rejectsHuggingFaceAndEmptyPocketHost() {
        assertFalse(
            ImageModelManifest.isAllowedUrl(
                "https://huggingface.co/stabilityai/sd-turbo/resolve/main/sd_turbo.safetensors",
            ),
        )
        assertFalse(ImageModelManifest.isAllowedUrl(""))
        assertFalse(ImageModelManifest.isAllowedUrl("https://example.com/sd_turbo.safetensors"))
    }
}
