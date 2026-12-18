package app.sepzok.runtime.device

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class MotionMathTest {
    @Test
    fun clampHzCapsAtSixty() {
        assertEquals(15, MotionMath.clampHz(10))
        assertEquals(15, MotionMath.clampHz(15))
        assertEquals(30, MotionMath.clampHz(20))
        assertEquals(30, MotionMath.clampHz(30))
        assertEquals(60, MotionMath.clampHz(60))
        assertEquals(60, MotionMath.clampHz(120))
        assertEquals(60, MotionMath.MAX_HZ)
    }

    @Test
    fun periodUsMatchesClampedHz() {
        assertEquals(1_000_000 / 15, MotionMath.periodUs(15))
        assertEquals(1_000_000 / 60, MotionMath.periodUs(120))
    }

    @Test
    fun wrapDegStaysInZeroTo360() {
        assertEquals(10.0, MotionMath.wrapDeg(10.0), 1e-6)
        assertEquals(10.0, MotionMath.wrapDeg(370.0), 1e-6)
        assertTrue(MotionMath.wrapDeg(-10.0) > 0)
    }
}
