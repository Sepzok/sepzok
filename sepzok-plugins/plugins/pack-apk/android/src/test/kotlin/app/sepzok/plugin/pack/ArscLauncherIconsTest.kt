package app.sepzok.plugin.pack

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.File
import java.util.zip.ZipFile

class ArscLauncherIconsTest {
    @Test
    fun readsShortenedLauncherPathFromSampleArsc() {
        val arsc =
            javaClass.getResourceAsStream("/arsc-launcher-sample.bin")!!.use { it.readBytes() }
        assertEquals(setOf("res/AB.png"), ArscLauncherIcons.zipPaths(arsc))
    }

    @Test
    fun emptyWhenArscMissing() {
        assertEquals(emptySet<String>(), ArscLauncherIcons.zipPaths(null))
        assertEquals(emptySet<String>(), ArscLauncherIcons.zipPaths(ByteArray(0)))
    }

    @Test
    fun readsFifteenLauncherPathsFromPlayerTemplate() {
        val template = File("src/main/assets/player-template.apk")
        assumeTrue("player-template.apk is a local embed, not committed", template.isFile)
        ZipFile(template).use { zip ->
            val arsc =
                zip.getInputStream(zip.getEntry("resources.arsc")).use { it.readBytes() }
            val paths = ArscLauncherIcons.zipPaths(arsc)
            assertEquals(15, paths.size)
            assertTrue(paths.all { it.startsWith("res/") && it.endsWith(".png") })
            assertTrue(paths.none { it.contains("ic_launcher") })
        }
    }
}
