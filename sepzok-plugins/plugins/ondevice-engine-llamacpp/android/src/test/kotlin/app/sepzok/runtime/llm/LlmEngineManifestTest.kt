package app.sepzok.runtime.llm

import app.sepzok.plugin.ChatEngine
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class LlmEngineManifestTest {
    @get:Rule
    val tmp = TemporaryFolder()

    @Test
    fun packIdMatchesTheBridge() {
        assertEquals(ChatEngine.PACK_ID, LlmEngineManifest.PACK_ID)
    }

    @Test
    fun isInstalledInRequiresMarkerAndSo() {
        val root = tmp.newFolder("llm-engine")
        assertFalse(LlmEngineManifest.isInstalledIn(root))

        File(root, ".installed").writeText("sha")
        assertFalse(LlmEngineManifest.isInstalledIn(root))

        val libs = File(root, "arm64-v8a")
        libs.mkdirs()
        File(libs, "libsepzok_llm.so").writeText("so")
        assertFalse(LlmEngineManifest.isInstalledIn(root))

        File(root, ".installed").writeText(LlmEngineManifest.SHA256)
        assertTrue(LlmEngineManifest.isInstalledIn(root))
    }

    @Test
    fun isInstalledInRejectsStaleMarker() {
        val root = tmp.newFolder("llm-engine")
        val libs = File(root, "arm64-v8a")
        libs.mkdirs()
        File(libs, "libsepzok_llm.so").writeText("so")
        File(root, ".installed").writeText("eaf5e24b0ef8258f12b914aaaa349f3c9604e922c9edb4fcc6c40a3e31c1e66a")
        assertFalse(LlmEngineManifest.isInstalledIn(root))
    }

    @Test
    fun isInstalledInRejectsMissingMarker() {
        val root = tmp.newFolder("llm-engine")
        val libs = File(root, "arm64-v8a")
        libs.mkdirs()
        File(libs, "libsepzok_llm.so").writeText("so")
        assertFalse(LlmEngineManifest.isInstalledIn(root))
    }
}
