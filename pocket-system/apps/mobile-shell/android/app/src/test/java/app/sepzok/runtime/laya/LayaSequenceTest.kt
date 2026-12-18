package app.sepzok.runtime.laya

import app.sepzok.plugin.PackHostAllowList
import app.sepzok.plugin.ToolModelBridge
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.json.JSONObject

class LayaSequenceTest {
    private val ids =
        LayaSequence.SpecialIds(cls = 1, sep = 2, mask = 3, pad = 0, maskTok = "<mask>")

    @Test
    fun buildSequencePlacesMaskMarkers() {
        val encode: (String) -> IntArray = { text ->
            text.toByteArray(Charsets.UTF_8).map { (it.toInt() and 0xff) + 10 }.toIntArray()
        }
        val q =
            LayaSequence.toInternal(
                "choice",
                "pick one",
                listOf("yes", "no"),
            )
        val built =
            LayaSequence.buildSequence(
                encode = encode,
                ids = ids,
                state = mapOf("x" to 1),
                q = q,
                maxLen = 256,
                headMaxLen = 128,
            )
        assertEquals(2, built.markers.size)
        assertTrue(built.ids.contains(ids.cls))
        assertTrue(built.ids.contains(ids.sep))
        assertTrue(built.ids.contains(ids.mask))
        for (m in built.markers) {
            assertEquals(ids.mask, built.ids[m])
        }
    }

    @Test
    fun renderOptionsChoiceUsesKeys() {
        val q = LayaSequence.toInternal("choice", "q", listOf("a", "b"))
        val opts = LayaSequence.renderOptions(q)
        assertEquals(listOf("a", "b"), opts)
    }

    @Test
    fun serializeStateKeepsJsonObjectAsObjectNotQuotedString() {
        val obj = JSONObject().put("x", 1).put("y", JSONObject().put("z", true))
        val dumped = LayaSequence.serializeState(obj)
        assertTrue(!dumped.startsWith("\""))
        assertTrue(dumped.contains("\"x\": 1"))
        assertTrue(dumped.contains("\"z\": true"))
        assertTrue(dumped.contains("\"y\": {"))
    }
}

class LayaCalibrateTest {
    @Test
    fun softmaxSumsToOne() {
        val p = LayaCalibrate.softmax(doubleArrayOf(1.0, 2.0, 3.0))
        assertEquals(1.0, p.sum(), 1e-9)
        assertTrue(p[2] > p[1] && p[1] > p[0])
    }

    @Test
    fun temperatureDefaultsToOne() {
        val t = LayaCalibrate.temperatureFor(JSONObject(), 0, 3)
        assertEquals(1.0, t, 0.0)
        val scaled = LayaCalibrate.applyTemperature(doubleArrayOf(2.0, 4.0), 2.0)
        assertArrayEquals(doubleArrayOf(1.0, 2.0), scaled, 1e-9)
    }
}

class LayaPackIntegrityTest {
    @Test
    fun multilingualCatalogPinsShaAndHost() {
        val entry = LayaPackManifest.find(LayaPackManifest.MULTILINGUAL_ID)
        requireNotNull(entry)
        assertEquals(4, entry.files.size)
        assertTrue(entry.files.all { it.sha256.length == 64 })
        assertTrue(entry.bytes > 600_000_000L)
        ToolModelBridge.packHostBase = "https://packs.example.test"
        PackHostAllowList.replace(setOf("packs.example.test"))
        val url = LayaPackManifest.pocketHostedUrl(entry.id, "model.onnx")
        assertTrue(url.contains("/laya-packs/"))
        assertTrue(url.contains(LayaPackManifest.MULTILINGUAL_ID))
        assertTrue(LayaTokenizerEngineManifest.SHA256.length == 64)
        assertTrue(LayaTokenizerEngineManifest.URL.contains("repo1.maven.org"))
    }

    @Test
    fun ramGatesMatchPlan() {
        assertEquals(4500L, LayaPackManifest.MIN_TOTAL_RAM_MB)
        assertEquals(1200L, LayaPackManifest.MIN_AVAIL_MB)
        assertEquals(
            "low_ram",
            LayaPackManifest.loadGateReason(3000, 2000, LayaPackManifest.MULTILINGUAL_ID),
        )
    }
}
