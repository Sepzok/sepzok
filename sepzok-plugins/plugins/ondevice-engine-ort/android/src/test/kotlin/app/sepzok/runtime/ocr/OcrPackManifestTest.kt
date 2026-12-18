package app.sepzok.runtime.ocr

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class OcrPackManifestTest {
    @Test
    fun coreLoadsPackFilesFromCatalogMarkers() {
        val core = sourceText("OcrOnDeviceCore.kt")
        for (needle in listOf("ch_PP-OCRv4", "ch_ppocr_mobile", "ppocr_keys")) {
            assertFalse(needle, core.contains(needle))
        }
        assertTrue(core.contains("OcrPackManifest.filePath"))
        assertTrue(core.contains("尚未安装文字识别模型。"))
        assertTrue(core.contains("\"need_engine\""))

        val names = listOf(
            "ch_PP-OCRv4_det_infer.onnx",
            "ch_PP-OCRv4_rec_infer.onnx",
            "ch_ppocr_mobile_v2.0_cls_infer.onnx",
            "ppocr_keys_v1.txt",
        )
        val generated = sourceText("OcrPackManifestGenerated.kt")
        val manifest = sourceText("OcrPackManifest.kt")
        for (needle in listOf("_det_", "_rec_", "_cls_", "ppocr_keys")) {
            assertFalse(needle, manifest.contains(needle))
            assertFalse(needle, core.contains(needle))
        }
        val zh = requireNotNull(OcrPackManifest.find("ocr-ondevice-zh"))
        assertEquals(names, zh.files.map { it.path })
        for (name in names) {
            assertTrue(generated.contains("path = \"$name\""))
        }
        assertEquals(names[0], OcrPackManifest.filePath(zh, "det"))
        assertEquals(names[1], OcrPackManifest.filePath(zh, "rec"))
        assertEquals(names[2], OcrPackManifest.filePath(zh, "cls"))
        assertEquals(names[3], OcrPackManifest.filePath(zh, "keys"))
    }

    @Test
    fun filePathRejectsZeroOrMany() {
        val zero = assertThrows(IllegalStateException::class.java) {
            OcrPackManifest.filePath(entry(emptyList()), "det")
        }
        assertEquals("文字识别模型文件列表不完整。", zero.message)

        val two = assertThrows(IllegalStateException::class.java) {
            OcrPackManifest.filePath(
                entry(listOf(file("left.bin", "det"), file("right.bin", "det"))),
                "det",
            )
        }
        assertEquals("文字识别模型文件列表不完整。", two.message)

        val renamed = entry(
            listOf(
                file("box.bin", "det"),
                file("read.bin", "rec"),
                file("angle.bin", "cls"),
                file("dict.txt", "keys"),
            ),
        )
        assertEquals("box.bin", OcrPackManifest.filePath(renamed, "det"))
        assertEquals("dict.txt", OcrPackManifest.filePath(renamed, "keys"))
        assertThrows(IllegalStateException::class.java) {
            OcrPackManifest.filePath(renamed, "other")
        }
    }

    private fun entry(files: List<OcrPackManifest.FileEntry>) =
        OcrPackManifest.Entry(id = "probe", minAvailMb = 1, files = files)

    private fun file(path: String, role: String) =
        OcrPackManifest.FileEntry(
            path = path,
            role = role,
            sha256 = "ab",
            sizeBytes = 1,
            sourcePath = "src/$path",
        )

    private fun sourceText(name: String): String {
        val rel = "src/main/kotlin/app/sepzok/runtime/ocr/$name"
        val userDir = System.getProperty("user.dir") ?: error("user.dir is unset")
        var dir: File? = File(userDir).absoluteFile
        while (dir != null) {
            val direct = File(dir, rel)
            if (direct.isFile) return direct.readText()
            val nested = File(dir, "plugins/ondevice-engine-ort/android/$rel")
            if (nested.isFile) return nested.readText()
            dir = dir.parentFile
        }
        error("missing $name from ${System.getProperty("user.dir")}")
    }
}
