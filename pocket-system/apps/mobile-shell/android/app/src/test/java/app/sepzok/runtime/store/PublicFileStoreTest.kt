package app.sepzok.runtime.store

import org.junit.Assert.assertEquals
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
}
