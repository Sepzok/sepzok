package app.sepzok.runtime.speech

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class SherpaPackPathsTest {
    @get:Rule
    val tmp = TemporaryFolder()

    @Test
    fun paraformerResolvesSherpaSmallInt8Layout() {
        val root = tmp.newFolder("speech-asr-ondevice-zh")
        val base = File(root, "sherpa-onnx-paraformer-zh-small-2024-03-09").also { it.mkdirs() }
        File(base, "model.int8.onnx").writeText("onnx")
        File(base, "tokens.txt").writeText("<blank>\na\n")
        File(base, "am.mvn").writeText("mvn")

        val paths = SherpaPackPaths.resolveAsr("speech-asr-ondevice-zh", root)
        assertEquals(SherpaPackPaths.AsrKind.PARAFORMER, paths.kind)
        assertEquals("model.int8.onnx", paths.modelOnnx?.name)
        assertTrue(paths.tokens.isFile)
    }

    @Test
    fun paraformerRejectsFunAsrRootQuantLayout() {
        val root = tmp.newFolder("speech-asr-ondevice-zh")
        File(root, "model_quant.onnx").writeText("funasr")
        File(root, "tokens.json").writeText("""["a","b"]""")
        File(root, "am.mvn").writeText("mvn")

        assertThrows(IllegalStateException::class.java) {
            SherpaPackPaths.resolveAsr("speech-asr-ondevice-zh", root)
        }
    }

    @Test
    fun xiaoyaResolvesLexiconAndRuleFsts() {
        val root = tmp.newFolder("speech-tts-ondevice-xiaoya")
        val base = File(root, "vits-piper-zh_CN-xiao_ya-medium").also { it.mkdirs() }
        File(base, "zh_CN-xiao_ya-medium.onnx").writeText("onnx")
        File(base, "tokens.txt").writeText("a\n")
        File(base, "lexicon.txt").writeText("你 n i3\n")
        File(base, "phone.fst").writeText("fst")
        File(base, "date.fst").writeText("fst")
        File(base, "number.fst").writeText("fst")

        val paths = SherpaPackPaths.resolveTts("speech-tts-ondevice-xiaoya", root)
        assertEquals(SherpaPackPaths.TtsKind.VITS_PIPER, paths.kind)
        assertEquals("zh_CN-xiao_ya-medium.onnx", paths.modelOnnx.name)
        assertTrue(paths.lexicon!!.endsWith("lexicon.txt"))
        assertTrue(paths.ruleFsts!!.contains("phone.fst"))
        assertTrue(paths.ruleFsts!!.contains("date.fst"))
        assertTrue(paths.ruleFsts!!.contains("number.fst"))
        assertEquals(null, paths.espeakDataDir)
    }

    @Test
    fun xiaoyaRejectsMissingLexicon() {
        val root = tmp.newFolder("speech-tts-ondevice-xiaoya-bad")
        val base = File(root, "vits-piper-zh_CN-xiao_ya-medium").also { it.mkdirs() }
        File(base, "zh_CN-xiao_ya-medium.onnx").writeText("onnx")
        File(base, "tokens.txt").writeText("a\n")
        File(base, "phone.fst").writeText("fst")
        File(base, "date.fst").writeText("fst")
        File(base, "number.fst").writeText("fst")

        assertThrows(IllegalStateException::class.java) {
            SherpaPackPaths.resolveTts("speech-tts-ondevice-xiaoya", root)
        }
    }

    @Test
    fun kokoroResolvesUnquantizedModel() {
        val root = tmp.newFolder("speech-tts-ondevice-quality")
        val base = File(root, "kokoro-multi-lang-v1_1").also { it.mkdirs() }
        File(base, "model.onnx").writeText("onnx")
        File(base, "voices.bin").writeText("voices")
        File(base, "tokens.txt").writeText("a\n")
        File(base, "espeak-ng-data").mkdirs()

        val paths = SherpaPackPaths.resolveTts("speech-tts-ondevice-quality", root)
        assertEquals(SherpaPackPaths.TtsKind.KOKORO, paths.kind)
        assertEquals("model.onnx", paths.modelOnnx.name)
    }

    @Test
    fun kokoroRejectsInt8OnlyLayout() {
        val root = tmp.newFolder("speech-tts-ondevice-quality")
        val base = File(root, "kokoro-int8-multi-lang-v1_1").also { it.mkdirs() }
        File(base, "model.int8.onnx").writeText("onnx")
        File(base, "voices.bin").writeText("voices")
        File(base, "tokens.txt").writeText("a\n")
        File(base, "espeak-ng-data").mkdirs()

        assertThrows(IllegalStateException::class.java) {
            SherpaPackPaths.resolveTts("speech-tts-ondevice-quality", root)
        }
    }

    @Test
    fun zipvoiceResolvesRefsAndRejectsMissingPrompt() {
        val root = tmp.newFolder("speech-tts-ondevice-express")
        val base = File(root, "sherpa-onnx-zipvoice-distill-int8-zh-en-emilia").also { it.mkdirs() }
        File(base, "encoder.int8.onnx").writeText("enc")
        File(base, "decoder.int8.onnx").writeText("dec")
        File(base, "vocos_24khz.onnx").writeText("voc")
        File(base, "tokens.txt").writeText("a\n")
        File(base, "lexicon.txt").writeText("a")
        File(base, "espeak-ng-data").mkdirs()
        val wavs = File(base, "test_wavs").also { it.mkdirs() }
        File(wavs, "news-female.wav").writeText("wav")
        File(wavs, "news-female-2.wav").writeText("wav")
        File(wavs, "leijun-1.wav").writeText("wav")
        File(wavs, "prompt.txt").writeText(
            "news-female.wav hello\nnews-female-2.wav world\nleijun-1.wav prompt\n",
        )

        val paths = SherpaPackPaths.resolveTts("speech-tts-ondevice-express", root)
        assertEquals(SherpaPackPaths.TtsKind.ZIPVOICE, paths.kind)
        assertEquals(3, paths.zipvoiceRefs.size)
        assertEquals("news-female", paths.zipvoiceRefs[0].id)

        File(wavs, "prompt.txt").writeText("news-female.wav hello\n")
        File(wavs, "news-female-2.wav").delete()
        File(wavs, "leijun-1.wav").delete()
        val one = SherpaPackPaths.resolveTts("speech-tts-ondevice-express", root)
        assertEquals(1, one.zipvoiceRefs.size)
    }

    @Test
    fun zipvoiceRejectsMissingVocos() {
        val root = tmp.newFolder("speech-tts-ondevice-express")
        val base = File(root, "sherpa-onnx-zipvoice-distill-int8-zh-en-emilia").also { it.mkdirs() }
        File(base, "encoder.int8.onnx").writeText("enc")
        File(base, "decoder.int8.onnx").writeText("dec")
        File(base, "tokens.txt").writeText("a\n")
        File(base, "lexicon.txt").writeText("a")
        File(base, "espeak-ng-data").mkdirs()
        assertThrows(IllegalStateException::class.java) {
            SherpaPackPaths.resolveTts("speech-tts-ondevice-express", root)
        }
    }

    @Test
    fun tokenFileNamesComeFromEveryPack() {
        val names = SpeechPackManifest.tokenFileNames()
        assertTrue(names.contains("tokens.txt"))
        assertTrue(names.contains("tiny-tokens.txt"))
        val kept = tmp.newFolder("user-slot-kept")
        File(kept, "tiny-tokens.txt").writeText("a")
        val plain = tmp.newFolder("user-slot-plain")
        File(plain, "model.onnx").writeText("onnx")
        assertTrue(SpeechPackManifest.directoryHasTokenFile(kept))
        assertTrue(!SpeechPackManifest.directoryHasTokenFile(plain))
    }
}
