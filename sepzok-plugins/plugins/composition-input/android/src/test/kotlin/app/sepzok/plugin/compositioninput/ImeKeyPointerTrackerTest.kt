package app.sepzok.plugin.compositioninput

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ImeKeyPointerTrackerTest {
    private val tracker = ImeKeyPointerTracker<String>()

    @Test
    fun twoPointersPressTwoKeys() {
        assertEquals(listOf(press("t")), tracker.down(0, "t"))
        assertEquals(listOf(press("h")), tracker.down(1, "h"))
        assertEquals(listOf(release("t")), tracker.up(0))
        assertEquals(listOf(release("h")), tracker.up(1))
        assertTrue(tracker.isEmpty)
    }

    @Test
    fun secondFingerStillRegistersIfFirstIsHeld() {
        tracker.down(0, "n")
        assertEquals(listOf(press("i")), tracker.down(1, "i"))
        assertEquals(listOf(release("i")), tracker.up(1))
        assertEquals(listOf(release("n")), tracker.up(0))
    }

    @Test
    fun missDoesNotPress() {
        assertEquals(emptyList<ImeKeyPointerTracker.Effect<String>>(), tracker.down(0, null))
        assertTrue(tracker.isEmpty)
    }

    @Test
    fun samePointerDownTwiceIsIgnored() {
        assertEquals(listOf(press("a")), tracker.down(0, "a"))
        assertEquals(emptyList<ImeKeyPointerTracker.Effect<String>>(), tracker.down(0, "a"))
        assertEquals(listOf(release("a")), tracker.up(0))
    }

    @Test
    fun twoPointersOnSameKeyPressOnce() {
        assertEquals(listOf(press("space")), tracker.down(0, "space"))
        assertEquals(emptyList<ImeKeyPointerTracker.Effect<String>>(), tracker.down(1, "space"))
        assertEquals(emptyList<ImeKeyPointerTracker.Effect<String>>(), tracker.up(0))
        assertEquals(listOf(release("space")), tracker.up(1))
    }

    @Test
    fun upWithoutDownIsNoop() {
        assertEquals(emptyList<ImeKeyPointerTracker.Effect<String>>(), tracker.up(3))
    }

    @Test
    fun cancelAllReleasesEveryHeldKey() {
        tracker.down(0, "q")
        tracker.down(1, "w")
        assertEquals(listOf(release("q"), release("w")), tracker.cancelAll())
        assertTrue(tracker.isEmpty)
        assertEquals(emptyList<ImeKeyPointerTracker.Effect<String>>(), tracker.cancelAll())
    }

    @Test
    fun rebuildCancelDoesNotBlockANewDown() {
        tracker.down(0, "old-shift")
        tracker.cancelAll()
        assertEquals(listOf(press("e")), tracker.down(1, "e"))
    }

    private fun press(key: String) = ImeKeyPointerTracker.Effect.Press(key)

    private fun release(key: String) = ImeKeyPointerTracker.Effect.Release(key)
}
