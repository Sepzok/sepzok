package app.sepzok.runtime.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioSandboxStorageTest {
    @Test
    fun wrapHtmlInjectsBridgeAfterHead() {
        val out =
            StudioSandboxStorage.wrapHtml(
                "<!doctype html><html><head><title>每日花销</title></head><body></body></html>",
            )
        assertTrue(out.contains(StudioSandboxStorage.MARK))
        assertTrue(out.contains(StudioSandboxStorage.CAMERA_MARK))
        assertTrue(out.contains("sepzap-storage"))
        assertTrue(out.contains("rejectStoredValue"))
        assertTrue(out.contains("base64"))
        assertTrue(out.contains("sepzok-camera"))
        assertTrue(out.contains("sepzok.camera"))
        assertFalse(out.contains("failingStub"))
        assertFalse(out.contains("allow-same-origin"))
        assertFalse(out.contains("allow=\"camera\""))
        val headAt = out.indexOf("<head>")
        val markAt = out.indexOf(StudioSandboxStorage.MARK)
        val titleAt = out.indexOf("<title>")
        assertTrue(headAt in 0 until markAt)
        assertTrue(markAt in 0 until titleAt)
    }

    @Test
    fun wrapHtmlIsIdempotent() {
        val once = StudioSandboxStorage.wrapHtml("<html><head></head><body></body></html>")
        val twice = StudioSandboxStorage.wrapHtml(once)
        assertEquals(once, twice)
        assertEquals(2, Regex(Regex.escape("<script>")).findAll(twice).count())
    }

    @Test
    fun wrapIfHtmlOnlyTouchesHtml() {
        val css = "body{margin:0}"
        assertEquals(css, StudioSandboxStorage.wrapIfHtml("styles.css", css))
        val html = StudioSandboxStorage.wrapIfHtml("index.html", "<html><head></head></html>")
        assertTrue(html.contains(StudioSandboxStorage.MARK))
        assertTrue(html.contains(StudioSandboxStorage.CAMERA_MARK))
        val htm = StudioSandboxStorage.wrapIfHtml("page.HTM", "<html><head></head></html>")
        assertTrue(htm.contains(StudioSandboxStorage.MARK))
        assertTrue(htm.contains(StudioSandboxStorage.CAMERA_MARK))
    }

    @Test
    fun wrapHtmlPrependsWhenThereIsNoHead() {
        val out = StudioSandboxStorage.wrapHtml("<p>x</p>")
        assertTrue(out.startsWith("<script>"))
        assertTrue(out.contains(StudioSandboxStorage.MARK))
        assertTrue(out.contains(StudioSandboxStorage.CAMERA_MARK))
        assertTrue(out.contains("<p>x</p>"))
    }
}
