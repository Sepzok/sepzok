package app.sepzok.runtime.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioHtmlIdPreserveTest {
    @Test
    fun collectsQuotedIdsAndLiteralRefs() {
        val ids =
            StudioHtmlIdPreserve.collectHtmlIds(
                "<button id=\"btnPlay\"></button><div id='ideaStrip'></div>",
            )
        assertTrue(ids.contains("btnPlay"))
        assertTrue(ids.contains("ideaStrip"))
        val refs =
            StudioHtmlIdPreserve.collectLiteralIdRefs(
                """
                byId('ideaStrip').onclick = open
                document.getElementById("btnPlay")
                await page.click('#ideaDrawer')
                byId(id)
                el.style.color = '#eef1f4'
                """.trimIndent(),
            )
        assertTrue(refs.contains("ideaStrip"))
        assertTrue(refs.contains("btnPlay"))
        assertTrue(refs.contains("ideaDrawer"))
        assertTrue(!refs.contains("id"))
        assertTrue(!refs.contains("eef1f4"))
    }

    @Test
    fun missingIdsWhenHtmlDropsReferencedId() {
        val missing =
            StudioHtmlIdPreserve.missingIds(
                mapOf(
                    "index.html" to "<button id=\"btnPlay\">播放</button>",
                    "main.js" to "byId('ideaStrip').onclick = open\nbyId('btnPlay').onclick = play\n",
                    "tests/ui.js" to "await page.click('#ideaStrip')\n",
                ),
            )
        assertEquals(listOf("ideaStrip"), missing)
        val err =
            StudioHtmlIdPreserve.error(
                mapOf(
                    "index.html" to "<button id=\"btnPlay\">播放</button>",
                    "main.js" to "byId('ideaStrip').onclick = open\n",
                ),
                "zh-CN",
            )
        assertTrue(err!!.contains("ideaStrip"))
        assertTrue(err.contains("先改 JS"))
    }

    @Test
    fun allowsDropAfterRefsAreGone() {
        assertNull(
            StudioHtmlIdPreserve.error(
                mapOf(
                    "index.html" to "<button id=\"btnPlay\">播放</button>",
                    "main.js" to "byId('btnPlay').onclick = play\n",
                ),
                "zh-CN",
            ),
        )
    }

    @Test
    fun ignoresInPageHrefHashesInHtml() {
        assertNull(
            StudioHtmlIdPreserve.error(
                mapOf(
                    "index.html" to
                        "<!doctype html><a href=\"#top\">回顶</a><script src=\"./main.js\"></script>",
                    "main.js" to "window.__main = 1\n",
                ),
                "zh-CN",
            ),
        )
    }

    @Test
    fun onlyTreatsIdAsDroppedWhenThisHtmlWriteRemovesIt() {
        val before =
            mapOf(
                "index.html" to "<div id=\"ideaStrip\"></div><button id=\"btnPlay\"></button>",
                "other.html" to "",
                "main.js" to "byId('ideaStrip').onclick = open\nbyId('btnPlay').onclick = play\n",
            )
        assertEquals(
            listOf("ideaStrip"),
            StudioHtmlIdPreserve.idsDroppedWhileReferenced(
                before,
                "index.html",
                "<button id=\"btnPlay\"></button>",
            ),
        )
        assertEquals(
            emptyList<String>(),
            StudioHtmlIdPreserve.idsDroppedWhileReferenced(
                before + ("other.html" to "<div id=\"ideaStrip\"></div>"),
                "index.html",
                "<button id=\"btnPlay\"></button>",
            ),
        )
        assertEquals(
            emptyList<String>(),
            StudioHtmlIdPreserve.idsDroppedWhileReferenced(
                before,
                "main.js",
                "byId('addBtn')\nbyId('amount')\n",
            ),
        )
    }

    @Test
    fun stillFlagsWhenHtmlHasNoIdsLeft() {
        val err =
            StudioHtmlIdPreserve.error(
                mapOf(
                    "index.html" to "<!doctype html><title>t</title>",
                    "main.js" to "byId('ideaStrip').onclick = open\n",
                ),
                "zh-CN",
            )
        assertTrue(err!!.contains("ideaStrip"))
    }
}
