package app.sepzok.runtime

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ShareTextTest {
    @Test
    fun httpUrlKeepsOnlyHttpSchemes() {
        assertEquals("https://a.example/x", ShareText.httpUrl("  https://a.example/x \n"))
        assertEquals("http://a.example", ShareText.httpUrl("http://a.example"))
        assertNull(ShareText.httpUrl("ftp://a.example"))
        assertNull(ShareText.httpUrl("see https://a.example"))
        assertNull(ShareText.httpUrl(""))
    }

    @Test
    fun safeFileNameBlocksPathParts() {
        assertEquals("share.bin", ShareText.safeFileName("   "))
        assertEquals("_", ShareText.safeFileName(".."))
        assertEquals("a_b_c.txt", ShareText.safeFileName("a/b\\c.txt"))
        assertEquals(120, ShareText.safeFileName("x".repeat(300)).length)
    }
}
