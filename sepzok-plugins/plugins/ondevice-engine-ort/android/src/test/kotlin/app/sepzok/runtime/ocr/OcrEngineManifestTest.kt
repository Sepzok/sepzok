package app.sepzok.runtime.ocr

import app.sepzok.plugin.OrtEngine
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class OcrEngineManifestTest {
    @Test
    fun engineIsMavenAarNotPlaceholder() {
        assertEquals(OrtEngine.PACK_ID, OcrEngineManifest.PACK_ID)
        assertEquals("ocr-engine-ondevice", OrtEngine.PACK_ID)
        assertTrue(OcrEngineManifest.URL.contains("repo1.maven.org/maven2/com/microsoft/onnxruntime"))
        assertEquals(64, OcrEngineManifest.SHA256.length)
        assertFalse(OcrEngineManifest.SHA256.startsWith("7e0d0d0d"))
        assertTrue(OcrEngineManifest.BYTES > 1_000_000L)
        val spec = OcrEngineManifest.toPack()
        assertTrue(spec.extractKeepPrefixes.contains("jni/arm64-v8a"))
        assertTrue(spec.requiredAfterExtract.contains("jni/arm64-v8a/${OcrOrtSonameIsolator.ARCHIVE_ORT}"))
        assertFalse(spec.requiredAfterExtract.any { it.contains(OcrOrtSonameIsolator.ISOLATED_SONAME) })
        assertEquals(
            listOf(OcrOrtSonameIsolator.ARCHIVE_ORT, OcrOrtSonameIsolator.JNI_LIB),
            OcrEngineManifest.LIB_NAMES,
        )
    }
}
