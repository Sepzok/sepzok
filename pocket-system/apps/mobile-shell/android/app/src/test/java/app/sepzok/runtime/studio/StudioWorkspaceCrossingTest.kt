package app.sepzok.runtime.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioWorkspaceCrossingTest {
    private val fixtureA =
        mapOf(
            "index.html" to "<!doctype html><!-- HEAPCOPY_A_TEXT_" + "α".repeat(80) + " -->",
            "assets/photo.bin" to "data:image/png;base64," + "HEAPCOPY_A_BIN_".repeat(20),
        )

    @Test
    fun indexAndDirtyPatchOmitBodies() {
        val index = StudioWorkspaceCrossing.workspaceIndex(fixtureA).toString()
        val patch =
            StudioWorkspaceCrossing.workspaceDirtyPatch(
                fixtureA,
                fixtureA.keys,
                emptyList(),
            ).toString()
        for (body in fixtureA.values) {
            assertFalse(index.contains(body))
            assertFalse(patch.contains(body))
        }
        assertTrue(index.contains("index.html"))
        assertTrue(patch.contains("assets/photo.bin"))
    }

    @Test
    fun crossingBodyStubsDataUrl() {
        val stub = StudioWorkspaceCrossing.crossingBody("x.bin", fixtureA.getValue("assets/photo.bin"))
        assertTrue(stub.startsWith(StudioWorkspaceCrossing.EXTERNAL_BIN_STUB_HEAD))
        assertFalse(stub.contains("HEAPCOPY_A_BIN_"))
    }

    @Test
    fun formatReadIsExcerpt() {
        val long = (1..80).joinToString("\n") { "line-$it-" + "x".repeat(200) }
        val text = StudioAgentTools.formatRead("main.js", long)
        assertTrue(text.contains("// 文件 main.js"))
        assertTrue(text.contains("字符"))
        assertFalse(text.contains(long))
        assertTrue(text.length < long.length)
    }
}

class StudioHeapPressureTest {
    @Test
    fun thresholdIs80Percent() {
        assertEquals(0.80, StudioHeapPressure.JAVA_HEAP_RATIO, 0.0)
        assertFalse(StudioHeapPressure.shouldCompact(79, 100))
        assertTrue(StudioHeapPressure.shouldCompact(80, 100))
        assertTrue(StudioHeapPressure.shouldCompact(90, 100))
        assertFalse(StudioHeapPressure.shouldCompact(10, 0))
    }
}
