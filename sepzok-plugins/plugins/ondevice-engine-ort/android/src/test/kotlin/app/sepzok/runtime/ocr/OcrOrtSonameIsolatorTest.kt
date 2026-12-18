package app.sepzok.runtime.ocr

import java.io.File
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class OcrOrtSonameIsolatorTest {
    @get:Rule val tmp = TemporaryFolder()

    @Test
    fun replacesOnlyNulTerminatedArchiveName() {
        val input =
            byteArrayOf(0) +
                "libonnxruntime.so".toByteArray(Charsets.US_ASCII) +
                byteArrayOf(0) +
                "libonnxruntime_providers_dnnl.so".toByteArray(Charsets.US_ASCII) +
                byteArrayOf(0)
        val (out, replaced) = OcrOrtSonameIsolator.replaceNulTerminatedName(input)
        assertEquals(1, replaced)
        assertEquals(
            1,
            OcrOrtSonameIsolator.countNulTerminated(
                out,
                OcrOrtSonameIsolator.ISOLATED_SONAME.toByteArray(Charsets.US_ASCII),
            ),
        )
        assertEquals(
            0,
            OcrOrtSonameIsolator.countNulTerminated(
                out,
                OcrOrtSonameIsolator.ARCHIVE_ORT.toByteArray(Charsets.US_ASCII),
            ),
        )
        assertTrue(String(out, Charsets.US_ASCII).contains("libonnxruntime_providers_dnnl.so"))
        assertFalse(String(out, Charsets.US_ASCII).contains("libonnxrt_ocr1.so_providers"))
    }

    @Test
    fun alreadyIsolatedIsNoop() {
        val input =
            byteArrayOf(0) +
                "libonnxrt_ocr1.so".toByteArray(Charsets.US_ASCII) +
                byteArrayOf(0)
        val (out, replaced) = OcrOrtSonameIsolator.replaceNulTerminatedName(input)
        assertEquals(0, replaced)
        assertArrayEquals(input, out)
    }

    @Test
    fun missingNameThrowsAndDoesNotInvent() {
        val input =
            byteArrayOf(0) +
                "libonnxruntime_providers_dnnl.so".toByteArray(Charsets.US_ASCII) +
                byteArrayOf(0)
        try {
            OcrOrtSonameIsolator.replaceNulTerminatedName(input)
            throw AssertionError("expected isolate failure")
        } catch (e: OcrOnDeviceException) {
            assertEquals("ocr_ort_soname_isolate_failed", e.code)
        }
    }

    @Test
    fun isolatePatchesBothFilesAndKeepsFilenames() {
        val dir = tmp.newFolder("jni")
        val ort = File(dir, OcrOrtSonameIsolator.ARCHIVE_ORT)
        val jni = File(dir, OcrOrtSonameIsolator.JNI_LIB)
        ort.writeBytes(namedBlob(OcrOrtSonameIsolator.ARCHIVE_ORT))
        jni.writeBytes(namedBlob(OcrOrtSonameIsolator.ARCHIVE_ORT))

        OcrOrtSonameIsolator.isolate(dir)

        assertTrue(ort.isFile)
        assertTrue(jni.isFile)
        assertFalse(File(dir, OcrOrtSonameIsolator.ISOLATED_SONAME).isFile)
        assertEquals(
            1,
            OcrOrtSonameIsolator.countNulTerminated(
                ort.readBytes(),
                OcrOrtSonameIsolator.ISOLATED_SONAME.toByteArray(Charsets.US_ASCII),
            ),
        )
        assertEquals(
            1,
            OcrOrtSonameIsolator.countNulTerminated(
                jni.readBytes(),
                OcrOrtSonameIsolator.ISOLATED_SONAME.toByteArray(Charsets.US_ASCII),
            ),
        )
        OcrOrtSonameIsolator.isolate(dir)
        assertTrue(ort.isFile)
        assertTrue(dir.list()?.none { it.endsWith(".isolate.tmp") } == true)
    }

    @Test
    fun installedStillRequiresArchiveFilenames() {
        val root = tmp.newFolder("ocr-engine-1.20.0")
        File(root, ".installed").writeText("ok")
        val libs = File(root, "jni/arm64-v8a")
        libs.mkdirs()
        File(libs, OcrOrtSonameIsolator.JNI_LIB).writeText("jni")
        assertFalse(OcrEngineManifest.isInstalledIn(root))
        File(libs, OcrOrtSonameIsolator.ARCHIVE_ORT).writeText("ort")
        assertTrue(OcrEngineManifest.isInstalledIn(root))
    }

    private fun namedBlob(name: String): ByteArray =
        byteArrayOf(0) + name.toByteArray(Charsets.US_ASCII) + byteArrayOf(0)
}
