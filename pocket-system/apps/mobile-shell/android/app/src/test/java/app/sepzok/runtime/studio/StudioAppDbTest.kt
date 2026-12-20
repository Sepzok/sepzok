package app.sepzok.runtime.studio

import java.io.File
import kotlin.io.path.createTempDirectory
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioAppDbTest {
    @Test
    fun readsBothLayoutsAndChecksRowIds() {
        val raw = """{"layout":"records-v2","entries":[{"id":"a"}]}"""
        val row = """{"id":"a"}"""
        assertEquals(1, StudioAppDb.decodeCollection("records", "[$row]") { error("legacy") }.length())
        val rows = StudioAppDb.decodeCollection("records", raw) {
            assertEquals("db/pages/records/a", it)
            row
        }
        assertEquals("a", rows.getJSONObject(0).getString("id"))
        assertTrue(runCatching { StudioAppDb.decodeCollection("records", raw) { """{"id":"b"}""" } }.isFailure)
    }

    @Test
    fun onlyOptionalAdditionsCanSkipMissingMigrations() {
        val before = JSONObject("""{"collections":{"records":{"fields":{"title":{"type":"string"}}}}}""")
        val after = JSONObject(before.toString())
        val fields = after.getJSONObject("collections").getJSONObject("records").getJSONObject("fields")
        val added = JSONObject().put("type", "json")
        fields.put("attachments", added)
        assertTrue(StudioAppDb.compatibleUpgrade(before, after))
        assertFalse(StudioAppDb.compatibleUpgrade(null, after))
        added.put("required", true)
        assertFalse(StudioAppDb.compatibleUpgrade(before, after))
        for (value in listOf("false", 1)) {
            added.put("required", value)
            assertFalse(StudioAppDb.compatibleUpgrade(before, after))
            added.put("required", false)
            val col = after.getJSONObject("collections").getJSONObject("records")
            col.put("allowClientId", value)
            assertFalse(StudioAppDb.compatibleUpgrade(before, after))
            col.remove("allowClientId")
        }
        fields.getJSONObject("title").put("type", "number")
        assertFalse(StudioAppDb.compatibleUpgrade(before, after))
    }

    private fun filesDir(): File = createTempDirectory("studio-app-db").toFile()

    private fun writeWorkspaceMeta(root: File, applied: String) {
        val meta = File(root, "sepzok-data/workspace.json")
        meta.parentFile?.mkdirs()
        meta.writeText("""{"applied":"$applied","boundCloud":true}""")
    }

    private fun workspaceWithSchema(version: Int): StudioWorkspace {
        val schema =
            """
            {
              "version": $version,
              "collections": {
                "notes": {
                  "fields": { "title": { "type": "string" } }
                }
              }
            }
            """.trimIndent()
        return StudioWorkspace(
            files =
                mutableMapOf(
                    "index.html" to "<p>v1</p>",
                    StudioAppDb.DB_SCHEMA_FILE to schema,
                ),
            entry = "index.html",
            name = "手记",
            description = "",
            tools = emptySet(),
            maxCheckPreview = 3,
            requirePreview = true,
            requireTests = "never",
            workspaceTag = "app",
        )
    }

    private fun seedApp(root: File, appId: String) {
        writeWorkspaceMeta(root, "cloud_ver")
        StudioAppDisk.writeFile(root, appId, "index.html", "<p>v1</p>")
    }

    @Test
    fun dispatchRecognizesRunDbMigration() {
        val root = filesDir()
        val appId = "app-notes"
        seedApp(root, appId)
        val result =
            StudioAgentTools.dispatch(
                "run_db_migration",
                "{}",
                workspaceWithSchema(1),
                historyLookup = StudioHistoryLookup(root, appId),
            )
        assertFalse(result.content, result.isError)
        assertFalse(result.content.contains("未知工具"))
        assertTrue(result.content.contains("未改对象库") || result.content.contains("对象库已是格式"))
    }

    @Test
    fun runDbMigrationNoopsWithoutValidSchema() {
        val root = filesDir()
        val appId = "app-notes"
        seedApp(root, appId)
        val ws = workspaceWithSchema(1)
        ws.files.remove(StudioAppDb.DB_SCHEMA_FILE)
        val result =
            StudioAgentTools.dispatch(
                "run_db_migration",
                "{}",
                ws,
                historyLookup = StudioHistoryLookup(root, appId),
            )
        assertFalse(result.isError)
        assertTrue(result.content.contains("工作区没有 db-schema.json，未改对象库"))
    }

    @Test
    fun runDbMigrationAppliesWithMigrator() {
        val root = filesDir()
        val appId = "app-notes"
        seedApp(root, appId)
        val lookup = StudioHistoryLookup(root, appId)
        val ws = workspaceWithSchema(2)
        ws.files[StudioAppDb.DB_SCHEMA_FILE] =
            """
            {
              "version": 2,
              "collections": {
                "items": {
                  "fields": { "text": { "type": "string" }, "done": { "type": "boolean" } }
                }
              }
            }
            """.trimIndent()
        val colDir =
            File(root, "sepzok-data/workspaces/cloud_ver/apps/$appId/db/collections").apply { mkdirs() }
        File(colDir, "notes.json").writeText(
            """[{"id":"a","title":"牛奶"}]""",
        )
        File(colDir.parentFile!!, "meta.json").writeText("""{"schemaVersion":1}""")

        val message =
            StudioAppDb.runMigration(
                lookup,
                ws,
                2,
                migrator =
                    object : StudioAppDb.DbMigrator {
                        override fun apply(
                            files: Map<String, String>,
                            snapshot: JSONObject,
                            from: Int,
                            to: Int,
                        ): JSONObject {
                            val cols = snapshot.getJSONObject("collections")
                            val notes = cols.optJSONArray("notes") ?: JSONArray()
                            assertEquals(1,notes.length())
                            val items = JSONArray()
                            for (i in 0 until notes.length()) {
                                val row = notes.getJSONObject(i)
                                items.put(
                                    JSONObject()
                                        .put("id", row.getString("id"))
                                        .put("text", row.optString("title"))
                                        .put("done", false),
                                )
                            }
                            val nextCols = JSONObject().put("items", items)
                            return JSONObject().put("collections", nextCols)
                        }
                    },
            )
        assertTrue(message.contains("升级到 2"))
        assertTrue(message.contains("未改正式数据"))
        assertEquals(1, StudioAppDb.readSchemaVersion(lookup))
        assertFalse(File(colDir,"items.json").exists())
        assertEquals("牛奶",JSONArray(File(colDir,"notes.json").readText()).getJSONObject(0).getString("title"))
    }

    @Test
    fun invalidSchemaManifestRejected() {
        assertEquals(null, StudioAppDb.parseDbSchemaManifest("""{"version":2}"""))
        assertEquals(null, StudioAppDb.parseDbSchemaManifest("""{"version":0,"collections":{}}"""))
    }
}