package app.sepzok.runtime.studio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioMinicpmSalvageTest {
    private val dump =
        """
        首先更新 index.html：
        ```html
        <!doctype html>
        <html lang="zh-CN">
        <head>
          <title>无感倒数</title>
          <link rel="stylesheet" href="./styles.css" />
        </head>
        <body>
          <h1>无感倒数</h1>
          <script type="module" src="./main.js"></script>
        </body>
        </html>
        ```

        然后创建 styles.css：
        ```css
        :root { --primary: #4caf50; }
        ```

        接下来创建 main.js：
        ```javascript
        function startCountdown() {}
        ```
        """.trimIndent()

    @Test
    fun nearestLabelWinsWhenEarlierFilenameIsStillInWindow() {
        val files = StudioMinicpmSalvage.extract(dump)
        assertTrue(files["index.html"]!!.contains("无感倒数"))
        assertTrue(files["styles.css"]!!.contains("--primary"))
        assertTrue(!files["styles.css"]!!.contains("startCountdown"))
        assertTrue(files["main.js"]!!.contains("startCountdown"))
    }

    @Test
    fun extractsThreeFilesFromOnlineDump() {
        val files = StudioMinicpmSalvage.extract(dump)
        assertTrue(files["index.html"]!!.contains("无感倒数"))
        assertTrue(files["styles.css"]!!.contains("--primary"))
        assertTrue(files["main.js"]!!.contains("startCountdown"))
    }

    @Test
    fun appliesNothingWhenSiblingHtmlLacksCssJs() {
        val htmlOnly =
            """
            ```html
            <link rel="stylesheet" href="./styles.css" />
            <script src="./main.js"></script>
            ```
            """.trimIndent()
        assertNull(
            StudioMinicpmSalvage.plan(
                StudioMinicpmSalvage.extract(htmlOnly),
                emptyMap(),
                emptyStarter = false,
            ),
        )
    }

    @Test
    fun prefersFenceLanguageOverSiblingNamesInPreviousHtml() {
        val dump =
            """
            ```html
            <!doctype html>
            <link rel="stylesheet" href="./styles.css" />
            <script src="./main.js"></script>
            ```
            ```css
            #startBtn{background:#16a34a}
            ```
            ```javascript
            void 0
            ```
            """.trimIndent()
        val files = StudioMinicpmSalvage.extract(dump)
        assertTrue(files["styles.css"]!!.contains("#16a34a"))
        assertEquals("void 0", files["main.js"])
        val planned = StudioMinicpmSalvage.plan(files, emptyMap(), emptyStarter = false)!!
        assertTrue(planned.containsKey("styles.css"))
        assertTrue(planned.containsKey("main.js"))
    }

    @Test
    fun skipsUnclosedCssFence() {
        val broken =
            """
            ```html
            <link rel="stylesheet" href="./styles.css" />
            ```
            ```css
            :root { --primary: #4caf50;
            """.trimIndent()
        val extracted = StudioMinicpmSalvage.extract(broken)
        assertNull(extracted["styles.css"])
        assertNull(
            StudioMinicpmSalvage.plan(extracted, emptyMap(), emptyStarter = false),
        )
    }

    @Test
    fun extractsTagStrippedWriteFileDump() {
        val dump =
            """
             name="write_file"> name="path">index.html name="content"><![CDATA[<!doctype html><button>开始</button>]]>
             name="write_file"> name="path">styles.css name="content"><![CDATA[#startBtn{background:#16a34a}]]>
             name="write_file"> name="path">main.js name="content"><![CDATA[void 0]]>
            """.trimIndent()
        val files = StudioMinicpmSalvage.extract(dump)
        assertTrue(files["index.html"]!!.contains("开始"))
        assertTrue(files["styles.css"]!!.contains("#16a34a"))
        assertTrue(files["main.js"]!!.contains("void 0"))
    }

    @Test
    fun officialMinicpmPackDoesNotApply() {
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("index.html" to "<p></p>"),
                entry = "index.html",
                name = "t",
                description = "",
                tools = emptySet(),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                packId = StudioLoopDecide.MINICPM_PACK_ID,
            )
        assertNull(StudioMinicpmSalvage.apply(dump, workspace))
        assertEquals("<p></p>", workspace.file("index.html"))
    }

    @Test
    fun appliesDumpOntoMinicpm2bWorkspace() {
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("index.html" to "<p></p>"),
                entry = "index.html",
                name = "t",
                description = "",
                tools = emptySet(),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
                packId = StudioLoopDecide.MINICPM2B_PACK_ID,
            )
        val paths = StudioMinicpmSalvage.apply(dump, workspace)!!
        assertTrue(paths.containsAll(listOf("index.html", "styles.css", "main.js")))
        assertTrue(workspace.file("styles.css")!!.contains("--primary"))
        assertTrue(workspace.mutatedThisRun)
        assertTrue(!workspace.lastPreviewCheckOk)
    }
}
