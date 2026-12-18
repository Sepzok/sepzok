package app.sepzok.plugin

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class RuntimePermissionGateTest {
    private val granted = mutableSetOf<String>()
    private val launches = mutableListOf<List<String>>()
    private val gate =
        RuntimePermissionGate(
            isGranted = { it in granted },
            launch = { launches.add(it.toList()) },
        )

    @Test
    fun grantedPermissionsCompleteWithoutDialog() {
        granted.add(MIC)
        var result: Map<String, Boolean>? = null
        gate.request(arrayOf(MIC)) { result = it }
        assertEquals(emptyMap<String, Boolean>(), result)
        assertTrue(launches.isEmpty())
    }

    @Test
    fun sameMissingPermissionFromTwoPluginsSharesOneDialog() {
        val calls = mutableListOf<String>()
        gate.request(arrayOf(MIC)) { calls.add("web") }
        gate.request(arrayOf(MIC)) { calls.add("speech") }
        assertEquals(listOf(listOf(MIC)), launches)

        gate.onLaunchResult(mapOf(MIC to true))
        assertEquals(listOf("web", "speech"), calls)
        assertEquals(1, launches.size)
    }

    @Test
    fun requestWhileDialogOpenWaitsInsteadOfLaunchingAgain() {
        gate.request(arrayOf(MIC)) {}
        gate.request(arrayOf(WIFI)) {}
        assertEquals(listOf(listOf(MIC)), launches)

        gate.onLaunchResult(mapOf(MIC to false))
        assertEquals(listOf(listOf(MIC), listOf(WIFI)), launches)
    }

    @Test
    fun queuedRequestForPermissionGrantedMeanwhileDoesNotPromptAgain() {
        val calls = mutableListOf<Map<String, Boolean>>()
        gate.request(arrayOf(MIC)) {}
        gate.request(arrayOf(WIFI, LOC)) { calls.add(it) }
        granted.add(WIFI)
        gate.onLaunchResult(mapOf(MIC to true))
        assertEquals(listOf(listOf(MIC), listOf(LOC)), launches)
        assertTrue(calls.isEmpty())
        gate.onLaunchResult(mapOf(LOC to false))
        assertEquals(listOf(mapOf(LOC to false)), calls)
    }

    @Test
    fun partialOverlapAsksOnlyForMissingPermissions() {
        gate.request(arrayOf(MIC)) {}
        gate.request(arrayOf(MIC, LOC)) {}
        granted.add(MIC)
        gate.onLaunchResult(mapOf(MIC to true))
        assertEquals(listOf(listOf(MIC), listOf(LOC)), launches)
    }

    @Test
    fun callbackCanRequestAgainWithoutLosingTheNextResult() {
        var second: Map<String, Boolean>? = null
        gate.request(arrayOf(MIC)) {
            gate.request(arrayOf(LOC)) { second = it }
        }
        gate.onLaunchResult(mapOf(MIC to true))
        assertEquals(listOf(listOf(MIC), listOf(LOC)), launches)
        gate.onLaunchResult(mapOf(LOC to true))
        assertEquals(mapOf(LOC to true), second)
    }

    private companion object {
        const val MIC = "android.permission.RECORD_AUDIO"
        const val WIFI = "android.permission.NEARBY_WIFI_DEVICES"
        const val LOC = "android.permission.ACCESS_FINE_LOCATION"
    }
}
