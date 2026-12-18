package app.sepzok.runtime.laya

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class LayaPackPathTest {
    @Test
    fun multilingualCatalogResolvesEachRoleOnce() {
        val entry = LayaPackManifest.find(LayaPackManifest.MULTILINGUAL_ID)
        requireNotNull(entry)
        assertEquals("model.onnx", entry.path("model"))
        assertEquals("tokenizer_config.json", entry.path("tokenizerConfig"))
        assertEquals("tokenizer.json", entry.path("tokenizer"))
        assertEquals("rl_agent_config.json", entry.path("agent"))
    }

    @Test
    fun zeroOrTwoCatalogMatchesThrow() {
        val none = fixture(emptyList())
        val missing = assertThrows(IllegalStateException::class.java) { none.path("model") }
        assertEquals("决策模型文件列表不完整。", missing.message)
        assertThrows(IllegalStateException::class.java) { none.path("tokenizer") }
        assertThrows(IllegalStateException::class.java) { none.path("tokenizerConfig") }
        assertThrows(IllegalStateException::class.java) { none.path("agent") }
        assertThrows(IllegalStateException::class.java) { none.path("other") }

        val twoModels = assertThrows(IllegalStateException::class.java) {
            fixture(listOf(file("weights.bin", "model"), file("model.onnx", "model"))).path("model")
        }
        assertEquals("决策模型文件列表不完整。", twoModels.message)
        assertThrows(IllegalStateException::class.java) {
            fixture(listOf(file("a.json", "tokenizer"), file("b.json", "tokenizer"))).path("tokenizer")
        }
        assertThrows(IllegalStateException::class.java) {
            fixture(listOf(file("rl_agent_config.json", "agent"), file("extra.json", "agent"))).path("agent")
        }

        val renamed = fixture(
            listOf(
                file("weights.bin", "model"),
                file("tokenizer_config.json", "tokenizerConfig"),
                file("words.json", "tokenizer"),
                file("model.onnx", "agent"),
            ),
        )
        assertEquals("weights.bin", renamed.path("model"))
        assertEquals("tokenizer_config.json", renamed.path("tokenizerConfig"))
        assertEquals("words.json", renamed.path("tokenizer"))
        assertEquals("model.onnx", renamed.path("agent"))

        val configOnly = fixture(
            listOf(
                file("tokenizer_config.json", "tokenizerConfig"),
                file("weights.bin", "model"),
                file("notes.json", "agent"),
            ),
        )
        assertThrows(IllegalStateException::class.java) { configOnly.path("tokenizer") }
        assertEquals("tokenizer_config.json", configOnly.path("tokenizerConfig"))
        assertEquals("weights.bin", configOnly.path("model"))
        assertEquals("notes.json", configOnly.path("agent"))
    }

    @Test
    fun coreDoesNotLiteralizePackFilesAndCatalogKeepsThem() {
        val core = sourceFile("LayaOnDeviceCore.kt").readText()
        val generated = sourceFile("LayaPackManifestGenerated.kt").readText()
        for (name in PACK_FILES) {
            assertFalse(name, core.contains(name))
            assertTrue(name, generated.contains(name))
        }
    }

    private fun file(path: String, role: String) =
        LayaPackManifest.FileEntry(path = path, role = role, sha256 = "0", sizeBytes = 1)

    private fun fixture(files: List<LayaPackManifest.FileEntry>) =
        LayaPackManifest.Entry(
            id = "fixture",
            minAvailMb = 1,
            minTotalRamMb = 1,
            files = files,
            maxLen = 8,
            headMaxLen = 4,
        )

    private fun sourceFile(name: String): File {
        val rel = "src/main/kotlin/app/sepzok/runtime/laya/$name"
        val start = System.getProperty("user.dir") ?: throw IllegalStateException("user.dir is unset")
        var dir: File? = File(start)
        while (dir != null) {
            val direct = File(dir, rel)
            if (direct.isFile) return direct
            val nested = File(dir, "plugins/ondevice-engine-laya/android/$rel")
            if (nested.isFile) return nested
            dir = dir.parentFile
        }
        throw IllegalStateException("missing $name from $start")
    }

    companion object {
        private val PACK_FILES =
            listOf(
                "model.onnx",
                "tokenizer.json",
                "tokenizer_config.json",
                "rl_agent_config.json",
            )
    }
}
