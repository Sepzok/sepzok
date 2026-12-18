package app.sepzok.runtime.speech

import android.content.Context
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.SpeechEngine
import app.sepzok.plugin.sherpa.SherpaEnginePlugin
import java.io.File
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class SpeechPackIntegrityTest {
    @get:Rule
    val tmp = TemporaryFolder()

    @Before
    fun registerSpeechEngine() {
        SherpaEnginePlugin.register(
            object : HostContext {
                override val appContext: Context
                    get() = error("unused")
            },
        )
    }

    @After
    fun clearSpeechEngine() {
        SpeechEngine.resetForTests()
    }

    private val zh = SpeechPackManifest.find("speech-asr-ondevice-zh")!!

    @Test
    fun currentArchiveMarkerAndSherpaFilesPass() {
        val root = tmp.newFolder("speech-asr-ondevice-zh")
        val base = File(root, "sherpa-onnx-paraformer-zh-small-2024-03-09").also { it.mkdirs() }
        File(base, "model.int8.onnx").writeText("onnx")
        File(base, "tokens.txt").writeText("<blank>\n")
        SpeechPackIntegrity.markerFile(root).writeText(zh.sha256)

        assertTrue(SpeechPackIntegrity.isCurrentInstall(root, zh))
    }

    @Test
    fun funasrMarkerIsStaleAgainstArchiveCatalog() {
        val root = tmp.newFolder("speech-asr-ondevice-zh")
        File(root, "model_quant.onnx").writeText("funasr")
        File(root, "tokens.json").writeText("""["a"]""")
        SpeechPackIntegrity.markerFile(root).writeText(
            "c3a06538f867c8e3d9bb9c9e1b44b126a50d732862f6c428b1b5896ee9be65c5",
        )

        assertFalse(SpeechPackIntegrity.isCurrentInstall(root, zh))
    }

    @Test
    fun funasrFilesAreCorruptForArchiveCatalog() {
        val root = tmp.newFolder("speech-asr-ondevice-zh")
        File(root, "model_quant.onnx").writeText("funasr")
        File(root, "tokens.json").writeText("""["a"]""")

        assertTrue(SpeechPackIntegrity.isCorrupt(root, zh))
        assertFalse(SpeechPackIntegrity.isCurrentInstall(root, zh))
    }

    @Test
    fun qualityInt8OnlyIsRetiredAndCorrupt() {
        val quality = SpeechPackManifest.find("speech-tts-ondevice-quality")!!
        val root = tmp.newFolder("speech-tts-ondevice-quality")
        val base = File(root, "kokoro-int8-multi-lang-v1_1").also { it.mkdirs() }
        File(base, "model.int8.onnx").writeText("onnx")
        File(base, "voices.bin").writeText("voices")
        File(base, "tokens.txt").writeText("a\n")
        File(base, "espeak-ng-data").mkdirs()
        SpeechPackIntegrity.markerFile(root).writeText(quality.sha256)

        assertTrue(SpeechPackIntegrity.isRetiredQualityInt8(root, quality))
        assertTrue(SpeechPackIntegrity.isCorrupt(root, quality))
        assertFalse(SpeechPackIntegrity.isCurrentInstall(root, quality))
    }

    @Test
    fun qualityUnquantizedIsNotRetiredEvenWithOldMarker() {
        val quality = SpeechPackManifest.find("speech-tts-ondevice-quality")!!
        val root = tmp.newFolder("speech-tts-ondevice-quality")
        val base = File(root, "kokoro-multi-lang-v1_1").also { it.mkdirs() }
        File(base, "model.onnx").writeText("onnx")
        File(base, "voices.bin").writeText("voices")
        File(base, "tokens.txt").writeText("a\n")
        File(base, "espeak-ng-data").mkdirs()
        SpeechPackIntegrity.markerFile(root).writeText(
            "a1e94694776049035c4f2c6529f003aaece993c76aae9a78995831c3c4dcafc6",
        )

        assertFalse(SpeechPackIntegrity.isRetiredQualityInt8(root, quality))
        assertFalse(SpeechPackIntegrity.isCorrupt(root, quality))
        assertFalse(SpeechPackIntegrity.isCurrentInstall(root, quality))
    }

    @Test
    fun missingMarkerIsNotCurrentEvenWhenSherpaFilesExist() {
        val root = tmp.newFolder("speech-asr-ondevice-zh")
        val base = File(root, "sherpa-onnx-paraformer-zh-small-2024-03-09").also { it.mkdirs() }
        File(base, "model.int8.onnx").writeText("onnx")
        File(base, "tokens.txt").writeText("<blank>\n")

        assertFalse(SpeechPackIntegrity.isCorrupt(root, zh))
        assertFalse(SpeechPackIntegrity.isCurrentInstall(root, zh))
    }
}
