package app.sepzok.runtime.studio

import java.io.File
import kotlin.io.path.createTempDirectory
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioAppDiskTest {
    private fun filesDir(): File = createTempDirectory("studio-app-disk").toFile()

    private fun writeWorkspaceMeta(root: File, applied: String) {
        val meta = File(root, "sepzok-data/workspace.json")
        meta.parentFile?.mkdirs()
        meta.writeText("""{"applied":"$applied","boundCloud":true}""")
    }

    private fun starterHtml(title: String): String =
        """<!doctype html><html><body><main id="app" data-pocket-empty-starter="1"><h1>$title</h1><p>hint</p></main></body></html>"""

    private fun realHtml(title: String): String =
        """<!doctype html><html><body><header><h1>$title</h1></header><ul id="rows"></ul></body></html>"""

    @Test
    fun writeFileLandsInZaogetWorkspaceNotPocketData() {
        val root = filesDir()
        writeWorkspaceMeta(root, "cloud_2095977477892472832")
        val appId = "17555852-e29e-4214-9ad4-881a0e6c8572"
        assertTrue(StudioAppDisk.writeFile(root, appId, "index.html", realHtml("Ledger")))
        val dest =
            File(
                root,
                "sepzok-data/workspaces/cloud_2095977477892472832/apps/$appId/files/index.html",
            )
        assertTrue(dest.isFile)
        assertTrue(dest.readText().contains("<header>"))
        assertFalse(File(root, "sepzok-data/apps/$appId/files/index.html").exists())
    }

    @Test
    fun writeFileWithoutMetaUsesAnonymousZaogetWorkspace() {
        val root = filesDir()
        val appId = "app-anon"
        assertTrue(StudioAppDisk.writeFile(root, appId, "index.html", realHtml("X")))
        assertTrue(
            File(root, "sepzok-data/workspaces/anonymous/apps/$appId/files/index.html").isFile,
        )
        assertFalse(File(root, "sepzok-data/apps/$appId/files").exists())
    }

    @Test
    fun writeFileMigratesPocketWorkspaceThenWritesZaoget() {
        val root = filesDir()
        val applied = "cloud_user"
        val appId = "app-1"
        File(root, "sepzok-data").mkdirs()
        File(root, "sepzok-data/workspace.json").writeText("""{"applied":"$applied"}""")
        File(root, "sepzok-data/workspaces/$applied").mkdirs()
        assertTrue(StudioAppDisk.writeFile(root, appId, "index.html", realHtml("Ledger")))
        assertTrue(
            File(root, "sepzok-data/workspaces/$applied/apps/$appId/files/index.html").isFile,
        )
        assertTrue(File(root, "sepzok-data/workspace.json").isFile)
        assertFalse(File(root, "sepzok-data/apps/$appId").exists())
    }

    @Test
    fun migrateCopiesUnpartitionedWhenWorkspaceIsEmptyStarter() {
        val root = filesDir()
        val applied = "cloud_2095977477892472832"
        val appId = "eba7c7bf-a671-450c-8bdd-7d6d35bde4d6"
        writeWorkspaceMeta(root, applied)
        val destDir = File(root, "sepzok-data/workspaces/$applied/apps/$appId/files")
        destDir.mkdirs()
        File(destDir, "index.html").writeText(starterHtml("家庭账本"))
        val legacy = File(root, "sepzok-data/apps/$appId/files")
        legacy.mkdirs()
        File(legacy, "index.html").writeText(realHtml("记账本"))
        File(legacy, "main.js").writeText("console.log('ledger')")
        File(legacy, "styles.css").writeText("header{display:flex}")
        assertTrue(StudioAppDisk.migrateLegacyAppFiles(root, appId))
        assertEquals(realHtml("记账本"), File(destDir, "index.html").readText())
        assertEquals("console.log('ledger')", File(destDir, "main.js").readText())
        assertFalse(legacy.exists())
        assertFalse(File(root, "sepzok-data/apps/$appId").exists())
    }

    @Test
    fun migrateDoesNotOverwriteRealWorkspaceApp() {
        val root = filesDir()
        val applied = "cloud_x"
        val appId = "keep-me"
        writeWorkspaceMeta(root, applied)
        val destDir = File(root, "sepzok-data/workspaces/$applied/apps/$appId/files")
        destDir.mkdirs()
        File(destDir, "index.html").writeText(realHtml("Keep"))
        val legacy = File(root, "sepzok-data/apps/$appId/files")
        legacy.mkdirs()
        File(legacy, "index.html").writeText(realHtml("Stale"))
        assertFalse(StudioAppDisk.migrateLegacyAppFiles(root, appId))
        assertEquals(realHtml("Keep"), File(destDir, "index.html").readText())
        assertFalse(legacy.exists())
    }

    @Test
    fun migrateAllMovesEveryLegacyAppIntoZaogetWorkspace() {
        val root = filesDir()
        writeWorkspaceMeta(root, "cloud_user")
        val first = "app-one"
        val second = "app-two"
        File(root, "sepzok-data/apps/$first/files").mkdirs()
        File(root, "sepzok-data/apps/$first/files/index.html").writeText(realHtml("One"))
        File(root, "sepzok-data/apps/$second/files").mkdirs()
        File(root, "sepzok-data/apps/$second/files/index.html").writeText(realHtml("Two"))
        assertEquals(2, StudioAppDisk.migrateAllLegacyAppFiles(root))
        assertTrue(
            File(root, "sepzok-data/workspaces/cloud_user/apps/$first/files/index.html").isFile,
        )
        assertTrue(
            File(root, "sepzok-data/workspaces/cloud_user/apps/$second/files/index.html").isFile,
        )
        assertFalse(File(root, "sepzok-data/apps/$first").exists())
        assertFalse(File(root, "sepzok-data/apps/$second").exists())
    }

    @Test
    fun llmTraceFileLandsInWorkspaceHarnessTraces() {
        val root = filesDir()
        writeWorkspaceMeta(root, "cloud_2095977477892472832")
        val dest = StudioAppDisk.llmTraceFile(root, "sess-native-1")
        assertEquals(
            File(
                root,
                "sepzok-data/workspaces/cloud_2095977477892472832/harness/llm-traces/sess-native-1.jsonl",
            ).canonicalFile,
            dest?.canonicalFile,
        )
        assertEquals(null, StudioAppDisk.llmTraceFile(root, "../escape"))
    }

    @Test
    fun chatAndSessionFilesLandInWorkspaceHarness() {
        val root = filesDir()
        writeWorkspaceMeta(root, "cloud_2095977477892472832")
        val appId = "app-notes"
        assertEquals(
            File(
                root,
                "sepzok-data/workspaces/cloud_2095977477892472832/apps/$appId/chat.jsonl",
            ).canonicalFile,
            StudioAppDisk.appChatFile(root, appId)?.canonicalFile,
        )
        assertEquals(
            File(
                root,
                "sepzok-data/workspaces/cloud_2095977477892472832/harness/sessions/sess-a.json",
            ).canonicalFile,
            StudioAppDisk.harnessSessionFile(root, "sess-a")?.canonicalFile,
        )
        assertEquals(null, StudioAppDisk.harnessSessionFile(root, "../escape"))
        assertEquals(null, StudioAppDisk.appChatFile(root, "../escape"))
    }

    @Test
    fun rejectsTraversalAppId() {
        val root = filesDir()
        assertFalse(StudioAppDisk.writeFile(root, "../escape", "index.html", "x"))
        assertEquals(null, StudioAppDisk.appFilesDir(root, "a/../b"))
    }

    @Test
    fun writeCreatePlanMetaKeepsUsableChecklistAgainstThinIncoming() {
        val root = filesDir()
        writeWorkspaceMeta(root, "anonymous")
        val appId = "app-plan"
        assertTrue(StudioAppDisk.writeFile(root, appId, "index.html", starterHtml("记花销")))
        val metaFile =
            File(root, "sepzok-data/workspaces/anonymous/apps/$appId/meta.json")
        metaFile.parentFile?.mkdirs()
        metaFile.writeText(
            """
            {"id":"$appId","name":"记花销","createPlan":{"goal":"","name":"记花销","items":[{"id":"a","label":"记下金额","status":"todo"},{"id":"b","label":"看本月合计","status":"todo"}],"revision":2,"updatedAt":20}}
            """.trimIndent(),
        )
        StudioAppDisk.writeCreatePlanMeta(
            root,
            appId,
            """{"goal":"","name":"记花销","items":[],"revision":3,"updatedAt":30}""",
        )
        val plan = org.json.JSONObject(metaFile.readText()).getJSONObject("createPlan")
        assertEquals("记下金额", plan.getJSONArray("items").getJSONObject(0).getString("label"))
        assertEquals("看本月合计", plan.getJSONArray("items").getJSONObject(1).getString("label"))
        assertEquals(3, plan.getInt("revision"))
    }

    @Test
    fun writeCreatePlanMetaMirrorsPlansMarkdownTwin() {
        val root = filesDir()
        writeWorkspaceMeta(root, "anonymous")
        val appId = "app-plan-twin"
        assertTrue(StudioAppDisk.writeFile(root, appId, "index.html", starterHtml("记花销")))
        val metaFile =
            File(root, "sepzok-data/workspaces/anonymous/apps/$appId/meta.json")
        metaFile.parentFile?.mkdirs()
        metaFile.writeText("""{"id":"$appId","name":"记花销"}""")
        StudioAppDisk.writeCreatePlanMeta(
            root,
            appId,
            """{"goal":"","name":"记花销","items":[{"id":"a","label":"加一笔","status":"todo"},{"id":"b","label":"看合计","status":"todo"}],"revision":1,"updatedAt":10,"edition":1}""",
        )
        val twin =
            File(root, "sepzok-data/workspaces/anonymous/apps/$appId/files/plans/1.md")
        assertTrue(twin.isFile)
        val body = twin.readText()
        assertTrue(body.contains("加一笔"))
        assertTrue(body.contains("看合计"))
    }
}
