package app.sepzok.runtime.store

import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.io.path.createTempDirectory
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PublicFileStoreTest {
    @Test
    fun sanitizeFileNameStripsTraversalAndCapsLength() {
        assertEquals(
            "pocket-backup.gz",
            PublicFileStore.sanitizeFileName("   "),
        )
        assertEquals(
            "a_b.gz",
            PublicFileStore.sanitizeFileName("a/b.gz"),
        )
        assertEquals(
            "x_y.gz",
            PublicFileStore.sanitizeFileName("x..y.gz"),
        )
        val longName = "n".repeat(200) + ".gz"
        assertEquals(120, PublicFileStore.sanitizeFileName(longName).length)
    }

    @Test fun reservesSpaceForPublicationAndKeepsOrdinaryLimit() {
        val cap = PublicFileStore.MAX_TOTAL_BYTES
        assertTrue(PublicFileStore.fits(cap, false, cap, 1))
        assertFalse(PublicFileStore.fits(cap + 1, false, cap * 4, 1))
        assertTrue(PublicFileStore.fits(cap + 1, true, cap + 2, 1))
        assertFalse(PublicFileStore.fits(cap + 1, true, cap + 1, 1))
        assertFalse(PublicFileStore.fits(0xffffffffL, true, Long.MAX_VALUE, 1))
    }

    @Test fun newSessionDoesNotRemovePublishingFile() {
        val dir = createTempDirectory().toFile()
        try {
            val stale = File(dir, "stale").apply { writeText("old") }
            val downloads = File(dir, "published").apply { mkdirs() }
            val temp = File(downloads, ".sepzok-123.tmp").apply { writeText("partial") }
            val complete = File(downloads, "keep.zip").apply { writeText("keep") }
            PublicFileStore.prepareDirectory(dir, downloads)
            assertFalse(stale.exists())
            assertFalse(temp.exists())
            assertTrue(complete.exists())
            val active = File(dir, "active").apply { writeText("backup") }
            val sink = object : ByteArrayOutputStream() {
                override fun write(b: ByteArray, off: Int, len: Int) {
                    PublicFileStore.prepareDirectory(dir, downloads)
                    assertTrue(active.exists())
                    super.write(b, off, len)
                }
            }
            PublicFileStore.copyChecked(active, 6, sink)
            assertTrue(sink.size() == 6)
            assertTrue(runCatching { PublicFileStore.copyChecked(active, 9, sink) }.isFailure)
        } finally {
            dir.deleteRecursively()
        }
    }
}
