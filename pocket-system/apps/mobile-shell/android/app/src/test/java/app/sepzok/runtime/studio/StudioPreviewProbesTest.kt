package app.sepzok.runtime.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioPreviewProbesTest {
  @Test
  fun injectEmptyListLeavesHtmlUnchanged() {
    val html = "<html><body><p>x</p></body></html>"
    assertEquals(html, StudioPreviewProbes.inject(html, emptyList()))
  }

  @Test
  fun injectBeforeClosingBody() {
    val html = "<html><body><p>x</p></body></html>"
    val probes = listOf(StudioPreviewProbes.Probe("a", "console.log(1);"))
    val out = StudioPreviewProbes.inject(html, probes)
    assertTrue(out.contains("<script data-sepzok-probe=\"a\">"))
    assertTrue(out.contains("console.log(1);"))
    assertTrue(out.indexOf("<script data-sepzok-probe") < out.lowercase().lastIndexOf("</body>"))
  }

  @Test
  fun injectBeforeUppercaseBody() {
    val html = "<html><BODY><p>x</p></BODY></html>"
    val probes = listOf(StudioPreviewProbes.Probe("x", "// probe"))
    val out = StudioPreviewProbes.inject(html, probes)
    assertTrue(out.contains("<script data-sepzok-probe=\"x\">"))
    assertTrue(out.indexOf("<script data-sepzok-probe") < out.uppercase().lastIndexOf("</BODY>"))
  }

  @Test
  fun injectAppendsWhenNoBodyTag() {
    val html = "<html><p>only</p>"
    val probes = listOf(StudioPreviewProbes.Probe("tail", "1"))
    val out = StudioPreviewProbes.inject(html, probes)
    assertTrue(out.endsWith("</script>"))
    assertTrue(out.startsWith(html))
  }

  @Test
  fun injectEscapesClosingScriptInSource() {
    val probes =
        listOf(
            StudioPreviewProbes.Probe(
                "esc",
                "var s='</script><img>';",
            ),
        )
    val out = StudioPreviewProbes.inject("<html><body></body></html>", probes)
    assertFalse(out.contains("</script><img>"))
    assertTrue(out.contains("<\\/script"))
  }

  @Test
  fun injectIfHtmlSkipsNonHtml() {
    val css = "body{margin:0}"
    assertEquals(css, StudioPreviewProbes.injectIfHtml("app.css", css, listOf(StudioPreviewProbes.Probe("a", "x"))))
    val js = "export {}"
    assertEquals(js, StudioPreviewProbes.injectIfHtml("main.mjs", js, listOf(StudioPreviewProbes.Probe("a", "x"))))
  }

  @Test
  fun injectIfHtmlTouchesHtmExtension() {
    val html = "<html><body></body></html>"
    val out =
        StudioPreviewProbes.injectIfHtml(
            "page.HTM",
            html,
            listOf(StudioPreviewProbes.Probe("p", "void 0;")),
        )
    assertTrue(out.contains("data-sepzok-probe=\"p\""))
  }
}