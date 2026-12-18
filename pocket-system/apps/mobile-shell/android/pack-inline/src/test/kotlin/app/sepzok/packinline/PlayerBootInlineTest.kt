package app.sepzok.packinline

import org.junit.Assert.assertTrue
import org.junit.Test

class PlayerBootInlineTest {
    @Test
    fun injectsInlineJsonBeforeHeadClose() {
        val html =
            """
            <!doctype html>
            <html><head><meta name="theme-color" content="#f2f2f7"></head><body></body></html>
            """.trimIndent()
        val bundled =
            """{"format":"pocket-app","version":1,"app":{"name":"试玩","themeColor":"#112233","files":{"index.html":"<p>ok</p>"}}}"""
        val out = String(PlayerBootInline.inject(html.toByteArray(), bundled))
        assertTrue(out.contains("""id="${PlayerBootInline.INLINE_ID}""""))
        assertTrue(out.contains("""themeColor":"#112233"""))
        assertTrue(out.contains("document.documentElement.style.backgroundColor=tc"))
        assertTrue(out.indexOf(PlayerBootInline.INLINE_ID) < out.indexOf("</head>"))
    }

    @Test
    fun escapesScriptCloseInJson() {
        val html = "<html><head></head></html>"
        val bundled = """{"app":{"files":{"x":"</script>"}}}"""
        val out = String(PlayerBootInline.inject(html.toByteArray(), bundled))
        assertTrue(out.contains("<\\/script>"))
    }

    @Test
    fun skipsWhenInlineAlreadyPresent() {
        val html =
            """<html><head><script id="${PlayerBootInline.INLINE_ID}">{}</script></head></html>"""
        val out = PlayerBootInline.inject(html.toByteArray(), """{"app":{}}""")
        assertTrue(String(out) == html)
    }
}
