package app.sepzok.runtime.ocr

import app.sepzok.runtime.ondevice.OnDevicePackHosts
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class OcrPackIntegrityTest {
    @Test
    fun catalogHasDetRecClsDict() {
        val zh = OcrPackManifest.find("ocr-ondevice-zh")
        requireNotNull(zh)
        assertEquals(4, zh.files.size)
        assertTrue(zh.files.any { it.path.contains("det") })
        assertTrue(zh.files.any { it.path.contains("rec") && it.path.endsWith(".onnx") })
        assertTrue(zh.files.any { it.path.contains("cls") })
        assertTrue(zh.files.any { it.path.endsWith("ppocr_keys_v1.txt") })
        assertTrue(zh.files.all { it.sha256.length == 64 })
        assertTrue(zh.files.all { OnDevicePackHosts.isAllowedUrl(OcrPackManifest.modelScopeUrl(it.sourcePath)) })
        assertTrue(zh.files.all { OcrPackManifest.modelScopeUrl(it.sourcePath).contains("/v3.4.0/") })
        assertFalse(zh.files.any { OcrPackManifest.modelScopeUrl(it.sourcePath).contains("master") })
    }

    @Test
    fun longEdgeIs960() {
        assertEquals(960, OcrPackManifest.MAX_LONG_EDGE)
    }

    @Test
    fun mavenOnnxRuntimeHostStaysAllowed() {
        assertTrue(
            OnDevicePackHosts.isAllowedUrl(
                "https://repo1.maven.org/maven2/com/microsoft/onnxruntime/onnxruntime-android/1.20.0/onnxruntime-android-1.20.0.aar",
            ),
        )
    }
}
