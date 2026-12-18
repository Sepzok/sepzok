package app.sepzok.plugin.alarm

import org.junit.Assert.assertEquals
import org.junit.Test

class RemindCoreTest {
    @Test
    fun fireActionStaysOnTheHostNamespace() {
        assertEquals("app.sepzok.runtime.remind.FIRE", RemindCore.ACTION_FIRE)
    }
}
