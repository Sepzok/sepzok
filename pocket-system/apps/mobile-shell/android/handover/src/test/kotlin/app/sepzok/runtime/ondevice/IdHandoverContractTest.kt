package app.sepzok.runtime.ondevice

import java.io.File
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class IdHandoverContractTest {
    @get:Rule
    val tmp = TemporaryFolder()

    private val legacy = "com.example.legacy"
    private val current = "com.example.current"
    private val legacyDev = "com.example.legacy.dev"
    private val currentDev = "com.example.current.dev"

    @Before
    fun installPairings() {
        IdHandoverContract.install(
            listOf(legacy to current, legacyDev to currentDev),
        )
    }

    @After
    fun clearPairings() {
        IdHandoverContract.install(emptyList())
    }

    @Test
    fun authoritiesFollowApplicationIdAndDoNotCollide() {
        assertEquals(
            "$legacy.handover",
            IdHandoverContract.handoverAuthorityFor(legacy),
        )
        assertEquals(
            "$current.handover",
            IdHandoverContract.handoverAuthorityFor(current),
        )
        assertFalse(
            IdHandoverContract.handoverAuthorityFor(current) ==
                IdHandoverContract.handoverAuthorityFor(legacy),
        )
    }

    @Test
    fun onlyNewHostMayReadLegacyHandover() {
        assertTrue(IdHandoverContract.isAllowedHandoverCaller(legacy, current))
        assertTrue(IdHandoverContract.isAllowedHandoverCaller(legacyDev, currentDev))
        assertFalse(IdHandoverContract.isAllowedHandoverCaller(legacy, legacy))
        assertFalse(IdHandoverContract.isAllowedHandoverCaller(legacy, "com.example.other"))
        assertTrue(IdHandoverContract.allowsCrossInstall(legacy, current))
        assertFalse(IdHandoverContract.allowsCrossInstall(current, legacy))
        assertFalse(IdHandoverContract.isAllowedHandoverCaller(current, legacy))
        assertFalse(IdHandoverContract.isAllowedHandoverCaller(null, current))
        assertEquals(legacy, IdHandoverContract.legacyCounterpart(current))
        assertEquals(current, IdHandoverContract.counterpartPackage(legacy))
    }

    @Test
    fun emptyPairingsAllowNoCrossInstall() {
        IdHandoverContract.install(emptyList())
        assertFalse(IdHandoverContract.isLegacyHost(legacy))
        assertFalse(IdHandoverContract.isNewHost(current))
        assertFalse(IdHandoverContract.isAllowedHandoverCaller(legacy, current))
        assertFalse(IdHandoverContract.allowsCrossInstall(legacy, current))
        assertEquals("", IdHandoverContract.legacyHandoverAuthority(current))
    }

    @Test
    fun outgoingPathStaysUnderHandoverDir() {
        val filesDir = tmp.newFolder("files")
        val missing = IdHandoverContract.resolveOutgoingFile(filesDir)
        assertNull(missing)
        val dest = IdHandoverContract.outgoingFile(filesDir)
        dest.parentFile?.mkdirs()
        dest.writeText("gz")
        val found = IdHandoverContract.resolveOutgoingFile(filesDir)
        assertNotNull(found)
        assertEquals(dest.canonicalFile, found!!.canonicalFile)
        assertTrue(found.path.startsWith(filesDir.canonicalPath))
    }
}
