package app.sepzok.runtime.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioWorkingSetTest {
    @Test
    fun evictsColdBodiesAndKeepsIndex() {
        val disk =
            MemoryFileBackend(
                linkedMapOf(
                    "index.html" to "<p>small</p>",
                    "assets/photo.bin" to "data:image/png;base64," + "HEAPCOPY_A_BIN_".repeat(80),
                ),
            )
        val hot =
            linkedMapOf(
                "index.html" to "<p>small</p>",
                "assets/photo.bin" to disk.read("assets/photo.bin")!!,
            )
        val set = StudioWorkingSet(hot, disk)
        set.evictCold(setOf("index.html"))
        assertTrue(set.hotSnapshot().containsKey("index.html"))
        assertFalse(set.hotSnapshot().containsKey("assets/photo.bin"))
        assertTrue(set.contains("assets/photo.bin"))
        assertEquals(2, set.allPaths().size)
        val cold = set.file("assets/photo.bin", markHot = false)
        assertTrue(cold!!.startsWith("data:image/png"))
        assertFalse(set.hotSnapshot().containsKey("assets/photo.bin"))
    }

    @Test
    fun subdirectoryFixtureStaysOnDiskUntilMarkedHot() {
        val disk =
            MemoryFileBackend(
                linkedMapOf(
                    "pages/home.html" to "<p>home</p>",
                    "media/cover.bin" to "data:image/jpeg;base64," + "HEAPCOPY_B_BIN_".repeat(40),
                ),
            )
        val set = StudioWorkingSet(linkedMapOf(), disk)
        assertNull(set.hotSnapshot()["pages/home.html"])
        val body = set.file("pages/home.html", markHot = true)
        assertEquals("<p>home</p>", body)
        assertTrue(set.hotSnapshot().containsKey("pages/home.html"))
        set.evictCold(emptySet())
        assertFalse(set.hotSnapshot().containsKey("pages/home.html"))
        assertTrue(set.contains("media/cover.bin"))
    }

    @Test
    fun indexDropsBackendPathsThatCannotLoad() {
        val phantom =
            object : StudioFileBackend {
                override fun read(path: String): String? = null

                override fun exists(path: String): Boolean = false

                override fun write(path: String, body: String) {}

                override fun delete(path: String) {}

                override fun list(): List<StudioWorkspaceCrossing.IndexEntry> =
                    listOf(StudioWorkspaceCrossing.IndexEntry("index.html", 466))
            }
        val set = StudioWorkingSet(linkedMapOf(), phantom)
        assertFalse(set.contains("index.html"))
        assertTrue(set.index().isEmpty())
        assertTrue(set.allPaths().isEmpty())
    }

    @Test
    fun takeDirtyOnlyReportsWrites() {
        val disk =
            MemoryFileBackend(
                linkedMapOf(
                    "index.html" to "<p>small</p>",
                    "assets/photo.bin" to "data:image/png;base64," + "HEAPCOPY_A_BIN_".repeat(40),
                ),
            )
        val set = StudioWorkingSet(linkedMapOf(), disk)
        set.file("assets/photo.bin", markHot = true)
        val unread = set.takeDirty()
        assertTrue(unread.files == null || unread.files!!.isEmpty())
        set.put("pages/extra.html", "<p>new</p>")
        val dirty = set.takeDirty()
        assertEquals(setOf("pages/extra.html"), dirty.files!!.keys)
        assertFalse(dirty.files!!.values.any { it.contains("HEAPCOPY_A_BIN_") })
    }
}
