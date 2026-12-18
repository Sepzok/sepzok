package app.sepzok.runtime.ondevice

import app.sepzok.plugin.ChatEngine
import app.sepzok.plugin.ImageEngine
import app.sepzok.plugin.SpeechEngine
import app.sepzok.plugin.ToolModelBridge
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class OnDeviceStorageInventoryTest {
    @get:Rule
    val tmp = TemporaryFolder()

    @Test
    fun aggregatesBytesByKindIncludingImagePacksAndNotShareCatalog() {
        val filesDir = tmp.newFolder("files")
        writeInstalled(File(filesDir, "ondevice-models/qwen35-08b"), "llm", 40)
        writeInstalled(File(filesDir, "speech-packs/speech-asr-ondevice-zh"), "asr", 10)
        writeInstalled(
            File(filesDir, "speech-packs/${OnDeviceStorageInventory.EMOTION_ENGINE_PACK_ID}"),
            "emo",
            8,
        )
        writeInstalled(File(filesDir, "speech-engine/1.13.5"), "eng", 12)
        writeInstalled(File(filesDir, "ondevice-image-packs/image-ondevice-fast"), "img", 80)
        writeInstalled(File(filesDir, "image-engine/be0e34480dad-p4"), "ieng", 18)
        writeInstalled(File(filesDir, "llm-engine/b9222"), "leng", 6)
        writeInstalled(File(filesDir, "needle-engine/needle2"), "neng", 19)
        writeInstalled(File(filesDir, "asset-kits/webgl-core"), "tex", 41)

        val items = OnDeviceStorageInventory.listItems(filesDir)
        assertEquals(40, items.single { it.kind == "llm-pack" && it.id == "qwen35-08b" }.bytes)
        assertEquals(
            10,
            items.single { it.kind == "speech-pack" && it.id == "speech-asr-ondevice-zh" }.bytes,
        )
        assertEquals(
            8,
            items.single {
                it.kind == "emotion-engine" &&
                    it.id == OnDeviceStorageInventory.EMOTION_ENGINE_PACK_ID
            }.bytes,
        )
        assertEquals(
            12,
            items.single {
                it.kind == "speech-engine" && it.id == SpeechEngine.PACK_ID
            }.bytes,
        )
        assertEquals(
            80,
            items.single { it.kind == "image-pack" && it.id == "image-ondevice-fast" }.bytes,
        )
        assertEquals(
            18,
            items.single {
                it.kind == "image-engine" && it.id == ImageEngine.PACK_ID
            }.bytes,
        )
        assertEquals(
            6,
            items.single {
                it.kind == "llm-engine" && it.id == ChatEngine.PACK_ID
            }.bytes,
        )
        assertEquals(
            19,
            items.single {
                it.kind == "needle-engine" && it.id == ToolModelBridge.PACK_ID
            }.bytes,
        )
        assertEquals(
            41,
            items.single {
                it.kind == "asset-kit-core" && it.id == "webgl-core-ondevice"
            }.bytes,
        )

        val catalog =
            OnDeviceShareContract.listCatalog(
                filesDir,
                "1.13.5",
                SpeechEngine.PACK_ID,
                listOf(
                    "libonnxruntime.so",
                    "libsherpa-onnx-c-api.so",
                    "libsherpa-onnx-cxx-api.so",
                    "libsherpa-onnx-jni.so",
                ),
                "be0e34480dad-p4",
                ImageEngine.PACK_ID,
                listOf("libsepzok_image.so"),
            )
        assertTrue(catalog.none { it.relPath.contains("ondevice-image-packs") })
        assertTrue(catalog.none { it.id == "image-ondevice-fast" })
    }

    @Test
    fun skipsDownloadTempDirs() {
        val filesDir = tmp.newFolder("files")
        writeInstalled(File(filesDir, "ondevice-models/qwen35-08b.download"), "tmp", 99)
        val items = OnDeviceStorageInventory.listItems(filesDir)
        assertTrue(items.none { it.id.endsWith(".download") })
    }

    private fun writeInstalled(dir: File, name: String, bytes: Int) {
        dir.mkdirs()
        File(dir, ".installed").writeText("ok")
        File(dir, name).writeBytes(ByteArray(bytes))
    }
}
