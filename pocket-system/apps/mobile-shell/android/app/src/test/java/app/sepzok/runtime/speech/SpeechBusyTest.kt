package app.sepzok.runtime.speech

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SpeechBusyTest {
    @Test
    fun releaseOnlyOwnGenerationWhenNotStuck() {
        assertTrue(SpeechOnDeviceCore.shouldReleaseBusy(3, 3, false))
        assertFalse(SpeechOnDeviceCore.shouldReleaseBusy(3, 4, false))
        assertFalse(SpeechOnDeviceCore.shouldReleaseBusy(3, 3, true))
    }
}
