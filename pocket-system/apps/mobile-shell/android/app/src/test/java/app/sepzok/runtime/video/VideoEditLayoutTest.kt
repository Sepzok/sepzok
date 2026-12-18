package app.sepzok.runtime.video

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class VideoEditLayoutTest {
    @Test
    fun sideBySideCropsLeftAndRightHalvesOnLandscapePair() {
        val plan = VideoEditLayout.sideBySide(
            leftWidth = 1920,
            leftHeight = 1080,
            leftDurationUs = 8_000_000,
            rightWidth = 1920,
            rightHeight = 1080,
            rightDurationUs = 5_000_000,
            leftHasAudio = true,
        )
        assertEquals(VideoEditLayout.LEFT_HALF, plan.leftCrop)
        assertEquals(VideoEditLayout.RIGHT_HALF, plan.rightCrop)
        assertEquals(1080, plan.commonHeight)
        assertEquals(960, plan.leftOutWidth)
        assertEquals(960, plan.rightOutWidth)
        assertEquals(1920, plan.outputWidth)
        assertEquals(1080, plan.outputHeight)
        assertEquals(5_000_000L, plan.durationUs)
        assertEquals("left", plan.audioFrom)
        assertEquals("multiple-input", plan.graph.compositor)
        assertTrue(plan.graph.leftEffects[0].startsWith("Crop(-1.0,0.0"))
        assertTrue(plan.graph.rightEffects[0].startsWith("Crop(0.0,1.0"))
        assertFalse(plan.graph.leftEffects.any { it.contains("scale-full-0.5") })
    }

    @Test
    fun sideBySideAlignsPortraitAndLandscapeToSharedHeight() {
        val plan = VideoEditLayout.sideBySide(
            leftWidth = 1080,
            leftHeight = 1920,
            leftDurationUs = 4_000_000,
            rightWidth = 1920,
            rightHeight = 1080,
            rightDurationUs = 9_000_000,
            leftHasAudio = false,
        )
        assertEquals(VideoEditLayout.LEFT_HALF, plan.leftCrop)
        assertEquals(VideoEditLayout.RIGHT_HALF, plan.rightCrop)
        assertEquals(1080, plan.commonHeight)
        assertEquals(304, plan.leftOutWidth)
        assertEquals(960, plan.rightOutWidth)
        assertEquals(1264, plan.outputWidth)
        assertEquals(4_000_000L, plan.durationUs)
        assertEquals("none", plan.audioFrom)
        assertEquals("multiple-input", plan.graph.compositor)
        assertTrue(plan.leftOverlay.scaleX < 0.3f)
        assertTrue(plan.rightOverlay.scaleX > 0.7f)
        assertEquals(1f, plan.leftOverlay.scaleY, 0.001f)
    }

    @Test
    fun displaySizeSwapsWhenRotated() {
        assertEquals(1080 to 1920, VideoEditLayout.displaySize(1920, 1080, 90))
        assertEquals(1920 to 1080, VideoEditLayout.displaySize(1920, 1080, 0))
    }

    @Test
    fun trimMetaKeepsFrameAndUsesRange() {
        val meta = VideoEditLayout.outputMeta(
            "trim",
            listOf(VideoEditLayout.ClipMeta(1920, 1080, 8_000_000, true)),
            startMs = 1000,
            endMs = 4000,
        )
        assertEquals(1920, meta.width)
        assertEquals(1080, meta.height)
        assertEquals(3000L, meta.durationMs)
    }

    @Test
    fun concatMetaSumsDurationAndKeepsFirstFrame() {
        val meta = VideoEditLayout.outputMeta(
            "concat",
            listOf(
                VideoEditLayout.ClipMeta(1080, 1920, 4_000_000, true),
                VideoEditLayout.ClipMeta(1920, 1080, 9_000_000, true),
            ),
            startMs = null,
            endMs = null,
        )
        assertEquals(1080, meta.width)
        assertEquals(1920, meta.height)
        assertEquals(13_000L, meta.durationMs)
    }

    @Test
    fun media3ExportWiresCropAndHstackNotFullFrameScale() {
        val src = listOf(
            File("../../../../plugins/create-video/android/src/main/kotlin/app/sepzok/runtime/video/Media3VideoEdit.kt"),
            File("../../../plugins/create-video/android/src/main/kotlin/app/sepzok/runtime/video/Media3VideoEdit.kt"),
        ).first { it.isFile }.readText()
        assertTrue(src.contains("Crop("))
        assertTrue(src.contains("plan.leftCrop"))
        assertTrue(src.contains("plan.rightCrop"))
        assertTrue(src.contains("SideBySideCompositor(plan)"))
        assertFalse(src.contains("scale-full-0.5"))
    }
}
