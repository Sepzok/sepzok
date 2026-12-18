package app.sepzok.runtime.store

import org.junit.Assert.assertEquals
import org.junit.Test

class UserFileStoreTest {
    @Test
    fun destForMimeRoutesImageVideoAndFiles() {
        assertEquals("pictures", UserFileStore.destForMime("image/jpeg"))
        assertEquals("pictures", UserFileStore.destForMime("IMAGE/PNG"))
        assertEquals("movies", UserFileStore.destForMime("video/mp4"))
        assertEquals("downloads", UserFileStore.destForMime("application/pdf"))
        assertEquals("downloads", UserFileStore.destForMime("audio/mpeg"))
    }

    @Test
    fun sanitizeFileNameStripsTraversalAndCapsLength() {
        assertEquals("file", UserFileStore.sanitizeFileName("   "))
        assertEquals("a_b.png", UserFileStore.sanitizeFileName("a/b.png"))
        assertEquals("x_y.png", UserFileStore.sanitizeFileName("x..y.png"))
        val longName = "n".repeat(200) + ".png"
        assertEquals(120, UserFileStore.sanitizeFileName(longName).length)
    }
}
