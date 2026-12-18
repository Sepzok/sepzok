package app.sepzok.runtime.studio

import java.io.File
import kotlin.io.path.createTempDirectory
import org.json.JSONObject
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioAppHistoryTest {
    private fun filesDir(): File = createTempDirectory("studio-app-history").toFile()

    private fun writeWorkspaceMeta(root: File, applied: String) {
        val meta = File(root, "sepzok-data/workspace.json")
        meta.parentFile?.mkdirs()
        meta.writeText("""{"applied":"$applied","boundCloud":true}""")
    }

    @Test
    fun searchFindsLiveAndArchivedForCurrentAppOnly() {
        val root = filesDir()
        val applied = "cloud_hist"
        val appId = "app-notes"
        writeWorkspaceMeta(root, applied)
        val chat = StudioAppDisk.appChatFile(root, appId)!!
        chat.parentFile?.mkdirs()
        chat.writeText(
            """
            {"role":"user","content":"给笔记打色标再一键重排","kind":"chat"}
            {"role":"assistant","content":"先列文件","kind":"chat"}
            {"role":"user","content":"色标用红黄绿","kind":"chat"}
            """.trimIndent() + "\n",
        )
        val mine = StudioAppDisk.harnessSessionFile(root, "sess-a")!!
        mine.parentFile?.mkdirs()
        mine.writeText(
            JSONObject()
                .put("id", "sess-a")
                .put("appId", appId)
                .put("title", "第一轮")
                .put("updatedAt", 9)
                .put(
                    "messages",
                    org.json.JSONArray().put(
                        JSONObject().put("role", "user").put("content", "先做浅色笔记首页，色标用蓝"),
                    ),
                )
                .toString(),
        )
        val other = StudioAppDisk.harnessSessionFile(root, "sess-b")!!
        other.writeText(
            JSONObject()
                .put("id", "sess-b")
                .put("appId", "app-other")
                .put("title", "别人的应用")
                .put("updatedAt", 10)
                .put(
                    "messages",
                    org.json.JSONArray().put(
                        JSONObject().put("role", "user").put("content", "给笔记打色标再一键重排"),
                    ),
                )
                .toString(),
        )

        val lookup = StudioHistoryLookup(root, appId)
        val searched = JSONObject(StudioAppHistory.search(lookup, "色标", 8))
        val hits = searched.getJSONArray("hits").toString()
        assertTrue(hits.contains("色标用红黄绿") || hits.contains("给笔记打色标"))
        assertTrue(hits.contains("sess-a") || hits.contains("浅色笔记"))
        assertFalse(hits.contains("sess-b"))

        val live = JSONObject(StudioAppHistory.read(lookup, "live", 0, 12))
        assertTrue(live.getJSONArray("messages").toString().contains("色标用红黄绿"))

        val archived = JSONObject(StudioAppHistory.read(lookup, "sess-a", 0, 12))
        assertTrue(archived.getJSONArray("messages").toString().contains("浅色笔记首页"))

        try {
            StudioAppHistory.read(lookup, "sess-b", 0, 12)
            throw AssertionError("expected other app session to be rejected")
        } catch (e: IllegalStateException) {
            assertTrue(e.message!!.contains("不属于当前应用"))
        }
    }

    @Test
    fun dispatchDoesNotThrowUnknownTool() {
        val workspace =
            StudioWorkspace(
                files = mutableMapOf("index.html" to "<html></html>"),
                entry = "index.html",
                name = "x",
                description = "",
                tools = emptySet(),
                maxCheckPreview = 3,
                requirePreview = true,
                requireTests = "never",
                workspaceTag = "app",
            )
        val missing = StudioAgentTools.dispatch("search_app_history", """{"query":"色标"}""", workspace)
        assertTrue(!missing.content.contains("未知工具"))
        assertTrue(missing.isError)
        assertTrue(missing.content.contains("缺少当前应用"))

        val root = filesDir()
        writeWorkspaceMeta(root, "cloud_hist")
        val appId = "app-notes"
        val chat = StudioAppDisk.appChatFile(root, appId)!!
        chat.parentFile?.mkdirs()
        chat.writeText("""{"role":"user","content":"给笔记打色标再一键重排","kind":"chat"}""" + "\n")
        val found =
            StudioAgentTools.dispatch(
                "search_app_history",
                """{"query":"色标"}""",
                workspace,
                historyLookup = StudioHistoryLookup(root, appId),
            )
        assertTrue(!found.isError)
        assertTrue(found.content.contains("给笔记打色标"))
    }
}
