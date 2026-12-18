package app.sepzok.plugin

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RewardedAdBridgeTest {
    @After
    fun tearDown() {
        RewardedAdBridge.resetForTests()
    }

    @Test
    fun absentIsNotConfigured() {
        assertFalse(RewardedAdBridge.configured())
        assertEquals("", RewardedAdBridge.provider)
    }

    @Test
    fun blankCredentialsStayAbsent() {
        RewardedAdBridge.install("sample", "", "unit", unusedPlayer)
        assertFalse(RewardedAdBridge.configured())
        RewardedAdBridge.install("sample", "app", "unit", unusedPlayer)
        assertTrue(RewardedAdBridge.configured())
        assertEquals("sample", RewardedAdBridge.provider)
    }

    private val unusedPlayer =
        RewardedAdPlayer { _, _, _, _, _, _ -> }
}
