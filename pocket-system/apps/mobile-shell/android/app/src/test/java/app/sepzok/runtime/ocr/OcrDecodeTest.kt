package app.sepzok.runtime.ocr

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class OcrDecodeTest {
    @Test
    fun dbFindsAHotBlob() {
        val w = 8
        val h = 8
        val map = FloatArray(w * h)
        for (y in 2..4) {
            for (x in 2..5) {
                map[y * w + x] = 0.9f
            }
        }
        val boxes = OcrDbPostprocess.boxes(map, w, h, 80, 80)
        assertTrue(boxes.isNotEmpty())
        val box = boxes.first()
        assertTrue(box.x2 > box.x1)
        assertTrue(box.y2 > box.y1)
    }

    @Test
    fun ctcCollapsesRepeatsAndSkipsBlank() {
        val keys = listOf("你", "好")
        val time = 4
        val classes = 3
        val logits = FloatArray(time * classes)
        fun set(t: Int, c: Int, v: Float) {
            logits[t * classes + c] = v
        }
        set(0, 1, 2f)
        set(1, 1, 2f)
        set(2, 0, 2f)
        set(3, 2, 2f)
        val decoded = OcrCtcDecode.decode(logits, time, classes, keys)
        assertEquals("你好", decoded.first)
    }
}
