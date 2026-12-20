package app.sepzok.runtime.studio

import java.io.File
import kotlin.io.path.createTempDirectory
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioAppVersionsTest {
    @Test
    fun recordHistoryRejectsDowngradeBeforeChangingFilesAndKeepsExplicitEmpty() {
        val root = filesDir()
        val lookup = StudioHistoryLookup(root, "history")
        val ws = workspace()
        ws.files[StudioAppDb.DB_SCHEMA_FILE] = """{"version":1,"description":"memo","collections":{"notes":{"fields":{"title":{"type":"string","label":"title"},"extra":{"type":"json","default":[1.0,{"tags":[]}]}}}}}"""
        ws.recordContractVersion = 1
        ws.recordDeclaration = "cleared"
        ws.requestedCapabilitiesJson = "[]"
        seedApp(root, lookup.appId, ws.files, JSONObject())
        val dir = StudioAppDisk.appRootDir(root, lookup.appId)!!
        File(dir, "meta.json").writeText("""{"id":"history","name":"old"}""")
        StudioAppVersions.commitVersion(lookup, ws, "test")
        val id = StudioOpenAppStorage.readIndex(lookup).getJSONArray("versions").getJSONObject(0).getString("id")
        val head = File(dir, "db/meta.json")
        head.parentFile!!.mkdirs()
        head.writeText("""{"schemaVersion":2}""")
        StudioAppDisk.writeFile(root, lookup.appId, "index.html", "new")
        assertTrue(runCatching { StudioAppVersions.restoreVersion(lookup, ws, id) }.exceptionOrNull()?.message?.contains("无法读取现有记录") == true)
        assertEquals("new", StudioAppDisk.readAllAppFiles(root, lookup.appId)["index.html"])
        head.writeText("""{"schemaVersion":1,"schema":{"version":1,"collections":{"notes":{"fields":{"title":{"type":"string"},"extra":{"type":"json","default":[1,{"tags":[]}]}}}}}}""")
        ws.recordDeclaration = "managed"
        StudioAppVersions.restoreVersion(lookup, ws, id)
        assertEquals("cleared", ws.recordDeclaration)
        assertEquals(0, StudioAppVersions.readMetaJson(lookup)!!.getJSONArray("requestedCapabilities").length())
        val legacy = StudioOpenAppStorage.readRecord(lookup, id)!!
        legacy.remove("recordSettings")
        StudioOpenAppStorage.writeRecord(lookup, legacy)
        StudioAppVersions.restoreVersion(lookup, ws, id)
        assertEquals(null, ws.recordContractVersion)
        assertFalse(StudioAppVersions.readMetaJson(lookup)!!.has("recordContractVersion"))
    }

    private fun filesDir(): File = createTempDirectory("studio-app-versions").toFile()

    private fun writeWorkspaceMeta(root: File, applied: String) {
        val meta = File(root, "sepzok-data/workspace.json")
        meta.parentFile?.mkdirs()
        meta.writeText("""{"applied":"$applied","boundCloud":true}""")
    }

    private fun workspace(): StudioWorkspace =
        StudioWorkspace(
            files = mutableMapOf("index.html" to "<p>v2</p>"),
            entry = "index.html",
            name = "记一笔",
            description = "",
            tools = emptySet(),
            maxCheckPreview = 3,
            requirePreview = true,
            requireTests = "never",
            workspaceTag = "app",
        )

    private fun seedApp(root: File, appId: String, files: Map<String, String>, storage: JSONObject) {
        writeWorkspaceMeta(root, "cloud_ver")
        for ((path, body) in files) {
            StudioAppDisk.writeFile(root, appId, path, body)
        }
        val lookup = StudioHistoryLookup(root, appId)
        StudioAppVersions.writeStorage(lookup, storage)
    }

    @Test
    fun runHostDataUpgradesOnceWritesEmptyMetaAndLeavesExplicit() {
        val root = filesDir()
        writeWorkspaceMeta(root, "cloud_ver")
        val oldId = "app-old"
        val domainId = "app-domain"
        StudioAppDisk.writeFile(root, oldId, "index.html", "<p>old</p>")
        StudioAppDisk.writeFile(root, domainId, "index.html", "<p>domain</p>")
        File(StudioAppDisk.appRootDir(root, oldId)!!, "meta.json").writeText(
            """{"id":"$oldId","name":"旧应用","entry":"index.html"}""",
        )
        File(StudioAppDisk.appRootDir(root, domainId)!!, "meta.json").writeText(
            """{"id":"$domainId","name":"域包","packageKey":"notes.inbox","entry":"index.html"}""",
        )
        assertEquals(1, StudioOpenAppStorage.runHostDataUpgradesOnce(root))
        val versionFile = File(root, "sepzok-data/workspaces/cloud_ver/host-data-upgrade.json")
        assertTrue(versionFile.isFile)
        assertEquals(
            StudioOpenAppStorage.HOST_DATA_UPGRADE_VERSION,
            JSONObject(versionFile.readText()).optInt("version"),
        )
        val oldMeta = JSONObject(File(StudioAppDisk.appRootDir(root, oldId)!!, "meta.json").readText())
        assertEquals("sepzok.user.$oldId", oldMeta.optString("packageKey"))
        assertEquals("1.0.0", oldMeta.optString("packageVersion"))
        val domainMeta =
            JSONObject(File(StudioAppDisk.appRootDir(root, domainId)!!, "meta.json").readText())
        assertEquals("notes.inbox", domainMeta.optString("packageKey"))
        assertEquals(0, StudioOpenAppStorage.runHostDataUpgradesOnce(root))
        val catalog = StudioOpenAppStorage.listCatalogApps(root)
        assertEquals(2, catalog.size)
        assertTrue(catalog.any { it.packageKey == "sepzok.user.$oldId" && it.name == "旧应用" })
        assertTrue(catalog.any { it.packageKey == "notes.inbox" && it.name == "域包" })
        val exported =
            StudioOpenAppStorage.exportOpenAppPackageJson(root, "notes.inbox", false)
        assertTrue(exported != null)
        val pack = JSONObject(exported!!)
        assertEquals("index.html", pack.optString("entry"))
        assertEquals("notes.inbox", pack.optString("package_key"))
        assertTrue(pack.optJSONObject("files")?.has("index.html") == true)
    }

    @Test
    fun exportOpenAppPackageJsonIncludesEntryAndCatalogIcon() {
        val root = filesDir()
        writeWorkspaceMeta(root, "cloud_ver")
        val appId = "app-icon"
        StudioAppDisk.writeFile(root, appId, "index.html", "<p>hi</p>")
        File(StudioAppDisk.appRootDir(root, appId)!!, "meta.json").writeText(
            """{"id":"$appId","name":"带图标","packageKey":"demo.icon","entry":"index.html","icon":{"kind":"catalog","id":"note","color":"#111","background":"#eee"},"preferredOrientation":"landscape","themeColor":"#abcdef","category":"工具"}""",
        )
        StudioOpenAppStorage.runHostDataUpgradesOnce(root)
        val catalog = StudioOpenAppStorage.listCatalogApps(root)
        assertTrue(catalog.any { it.packageKey == "demo.icon" && it.icon?.optString("id") == "note" })
        val exported = StudioOpenAppStorage.exportOpenAppPackageJson(root, "demo.icon", false)!!
        val pack = JSONObject(exported)
        assertEquals("index.html", pack.getString("entry"))
        assertEquals("note", pack.getJSONObject("icon").getString("id"))
        val annex = pack.getJSONObject("annex").getJSONObject("sepzok.app")
        assertEquals("note", annex.getJSONObject("iconCatalog").getString("id"))
        assertEquals("landscape", annex.getString("preferredOrientation"))
        assertEquals("#abcdef", annex.getString("themeColor"))
        assertEquals("工具", annex.getString("category"))
    }

    @Test
    fun writeStoragePersistsPackageKeyRecords() {
        val root = filesDir()
        val appId = "app-notes"
        writeWorkspaceMeta(root, "cloud_ver")
        StudioAppDisk.writeFile(root, appId, "index.html", "<p>v1</p>")
        val appRoot = StudioAppDisk.appRootDir(root, appId)!!
        File(appRoot, "meta.json").writeText("""{"packageKey":"demo.notes","entry":"index.html"}""")
        val lookup = StudioHistoryLookup(root, appId)
        StudioAppVersions.writeStorage(lookup, JSONObject().put("title", "手机侧"))
        val recordsFile = File(appRoot, "storage-records.json")
        assertTrue(recordsFile.isFile)
        val raw = recordsFile.readText()
        assertTrue(raw.contains("demo.notes"))
        assertTrue(raw.contains("title"))
        assertTrue(raw.contains("手机侧"))
        val rows = StudioOpenAppStorage.listOpenAppStorageRecords(lookup)
        assertEquals(1, rows.size)
        assertEquals("demo.notes", rows[0].packageKey)
        assertEquals("title", rows[0].key)
        assertEquals("手机侧", rows[0].value)
    }

    @Test
    fun dispatchWithoutAppIdIsHonest() {
        val workspace = workspace()
        val missing = StudioAgentTools.dispatch("list_app_storage", "{}", workspace)
        assertTrue(missing.isError)
        assertTrue(missing.content.contains("缺少当前应用"))
        assertFalse(missing.content.contains("未知工具"))
    }

    @Test
    fun listsStorageKeysWithoutValues() {
        val root = filesDir()
        val appId = "app-notes"
        seedApp(
            root,
            appId,
            mapOf("index.html" to "<p>v1</p>"),
            JSONObject().put("app-notes", "[\"a\"]").put(StudioAppVersions.DATA_SCHEMA_KEY, "1"),
        )
        val workspace = workspace()
        val listed =
            StudioAgentTools.dispatch(
                "list_app_storage",
                "{}",
                workspace,
                historyLookup = StudioHistoryLookup(root, appId),
            )
        assertFalse(listed.content, listed.isError)
        assertTrue(listed.content.contains("现用格式 1"))
        assertTrue(listed.content.contains("app-notes"))
        assertFalse(listed.content.contains("[\"a\"]"))
    }

    @Test
    fun runMigrationNoopsWithoutSchema() {
        val root = filesDir()
        val appId = "app-notes"
        seedApp(root, appId, mapOf("index.html" to "<p>v1</p>"), JSONObject().put("note", "x"))
        val result =
            StudioAgentTools.dispatch(
                "run_data_migration",
                "{}",
                workspace(),
                historyLookup = StudioHistoryLookup(root, appId),
            )
        assertFalse(result.content, result.isError)
        assertTrue(result.content.contains("未改记录"))
    }

    @Test
    fun commitAndRestoreUsesStorageSnapshot() {
        val root = filesDir()
        val appId = "app-notes"
        seedApp(
            root,
            appId,
            mapOf("index.html" to "<p>v1</p>", "main.js" to "var n=1"),
            JSONObject().put("note", "old"),
        )
        val ws = workspace()
        ws.files.clear()
        ws.files["index.html"] = "<p>v1</p>"
        ws.files["main.js"] = "var n=1"
        val lookup = StudioHistoryLookup(root, appId)
        val committed =
            StudioAgentTools.dispatch(
                "commit_app_version",
                """{"label":"第一版"}""",
                ws,
                historyLookup = lookup,
            )
        assertFalse(committed.content, committed.isError)
        assertTrue(committed.content.contains("已记下"))
        val listed = StudioAppVersions.listVersions(lookup)
        assertTrue(listed.contains("第一版"))
        assertTrue(listed.contains("含记录快照"))

        StudioAppDisk.writeFile(root, appId, "index.html", "<p>v2</p>")
        ws.files["index.html"] = "<p>v2</p>"
        StudioAppVersions.writeStorage(lookup, JSONObject().put("note", "new"))

        val versionId = listed.lineSequence().first().substringBefore(' ')
        val restored =
            StudioAgentTools.dispatch(
                "restore_app_version",
                JSONObject().put("versionId", versionId).toString(),
                ws,
                historyLookup = lookup,
            )
        assertFalse(restored.content, restored.isError)
        assertEquals("<p>v1</p>", StudioAppDisk.readFile(root, appId, "index.html"))
        assertEquals("old", StudioAppVersions.readStorage(lookup).optString("note"))
        assertEquals("<p>v1</p>", ws.files["index.html"])
        assertTrue(ws.mutatedThisRun)
        val pointFile = File(StudioAppDisk.appRootDir(root, appId)!!, "restore-point.json")
        assertTrue(pointFile.isFile)
        assertTrue(pointFile.readText().contains("v2"))
    }

    @Test
    fun restoreWithoutSnapshotRunsInjectedDown() {
        val root = filesDir()
        val appId = "app-notes"
        val liveFiles =
            mapOf(
                "index.html" to "<p>v2</p>",
                StudioAppVersions.DATA_SCHEMA_FILE to """{"version":2}""",
                "migrations/2.js" to "/* unused in injected migrator */",
            )
        seedApp(
            root,
            appId,
            liveFiles,
            JSONObject().put("kind", "new").put(StudioAppVersions.DATA_SCHEMA_KEY, "2"),
        )
        val lookup = StudioHistoryLookup(root, appId)
        val ws = workspace()
        ws.files.clear()
        ws.files.putAll(liveFiles)
        StudioAppVersions.commitVersion(lookup, ws, "v1-files")
        val index = StudioOpenAppStorage.readIndex(lookup)
        val recordId = index.getJSONArray("versions").getJSONObject(0).getString("id")
        val record = StudioOpenAppStorage.readRecord(lookup, recordId)!!
        record.put("dataSchema", 1)
        record.remove("appStorage")
        record.put("hasStorageSnapshot", false)
        val files = record.getJSONObject("files")
        files.put("index.html", "<p>v1</p>")
        files.put(StudioAppVersions.DATA_SCHEMA_FILE, """{"version":1}""")
        File(
            StudioAppDisk.appRootDir(root, appId)!!,
            "versions/$recordId.json",
        ).writeText(record.toString())
        index.getJSONArray("versions").getJSONObject(0).put("dataSchema", 1)
        index.getJSONArray("versions").getJSONObject(0).put("hasStorageSnapshot", false)
        File(StudioAppDisk.appRootDir(root, appId)!!, "versions/index.json").writeText(index.toString())

        val restored =
            StudioAppVersions.restoreVersion(
                lookup,
                ws,
                recordId,
                migrator = { _, storage, target ->
                    val next = JSONObject()
                    val keys = storage.keys()
                    while (keys.hasNext()) {
                        val key = keys.next()
                        val value = storage.opt(key)
                        if (value is String) next.put(key, value)
                    }
                    next.put("kind", "old")
                    next.put(StudioAppVersions.DATA_SCHEMA_KEY, target.toString())
                    next
                },
            )
        assertTrue(restored.contains("已换回"))
        assertEquals("old", StudioAppVersions.readStorage(lookup).optString("kind"))
        assertEquals("1", StudioAppVersions.readStorage(lookup).optString(StudioAppVersions.DATA_SCHEMA_KEY))
        assertEquals("<p>v1</p>", StudioAppDisk.readFile(root, appId, "index.html"))
    }

    @Test
    fun missingDownWithoutMigratorDoesNotWipe() {
        val root = filesDir()
        val appId = "app-notes"
        seedApp(
            root,
            appId,
            mapOf(
                "index.html" to "<p>v2</p>",
                StudioAppVersions.DATA_SCHEMA_FILE to """{"version":2}""",
            ),
            JSONObject().put("keep", "yes").put(StudioAppVersions.DATA_SCHEMA_KEY, "2"),
        )
        val lookup = StudioHistoryLookup(root, appId)
        val ws = workspace()
        ws.files[StudioAppVersions.DATA_SCHEMA_FILE] = """{"version":2}"""
        try {
            StudioAppVersions.runMigration(lookup, ws, 1)
            throw AssertionError("expected missing engine to refuse rollback")
        } catch (e: IllegalStateException) {
            assertTrue(e.message!!.contains("预览页还不能完成这个操作"))
        }
        assertEquals("yes", StudioAppVersions.readStorage(lookup).optString("keep"))
    }

    @Test
    fun captureOnPersistKeepsPreviousFiles() {
        val root = filesDir()
        val appId = "app-notes"
        seedApp(root, appId, mapOf("index.html" to "<p>v1</p>"), JSONObject())
        File(StudioAppDisk.appRootDir(root, appId)!!, "meta.json").writeText(
            """{"id":"$appId","entry":"app.html","packageVersion":"1.2.0"}""",
        )
        StudioAppVersions.captureOnPersist(
            root,
            appId,
            mapOf("index.html" to "<p>v2</p>"),
            emptyList(),
        )
        val listed = StudioAppVersions.listVersions(StudioHistoryLookup(root, appId))
        assertFalse(listed == "（空）")
        val versionId = listed.lineSequence().first().substringBefore(' ')
        val record = StudioOpenAppStorage.readRecord(StudioHistoryLookup(root, appId), versionId)!!
        assertEquals("<p>v1</p>", record.getJSONObject("files").optString("index.html"))
        assertEquals("app.html", record.optString("entry"))
        assertEquals("1.2.0", record.optString("packageVersion"))
    }

    @Test
    fun skipsCaptureWhenOnlyPlanDocsChange() {
        val root = filesDir()
        val appId = "app-notes"
        seedApp(
            root,
            appId,
            mapOf(
                "index.html" to "<p>v1</p>",
                "plans/1.md" to "- [ ] 记下金额\n",
            ),
            JSONObject(),
        )
        File(StudioAppDisk.appRootDir(root, appId)!!, "meta.json").writeText(
            """{"id":"$appId","entry":"index.html"}""",
        )
        StudioAppVersions.captureOnPersist(
            root,
            appId,
            mapOf("plans/1.md" to "- [x] 记下金额\n"),
            emptyList(),
        )
        assertEquals("（空）", StudioAppVersions.listVersions(StudioHistoryLookup(root, appId)))
    }

    @Test
    fun commitAndRestoreKeepsTaskPlanAndBlueprint() {
        val root = filesDir()
        val appId = "app-notes"
        seedApp(root, appId, mapOf("index.html" to "<p>v1</p>"), JSONObject())
        File(StudioAppDisk.appRootDir(root, appId)!!, "meta.json").writeText(
            """{"id":"$appId","entry":"index.html"}""",
        )
        val ws = workspace()
        ws.files["index.html"] = "<p>v1</p>"
        ws.createPlanJson =
            JSONObject()
                .put("goal", "记一笔")
                .put("edition", 1)
                .put(
                    "items",
                    org.json.JSONArray()
                        .put(JSONObject().put("id", "i1").put("label", "记下金额").put("status", "done"))
                        .put(JSONObject().put("id", "i2").put("label", "列出花销").put("status", "done")),
                )
                .toString()
        ws.appSpecJson =
            JSONObject().put("purpose", "随手记下花销").put("name", "记一笔").toString()
        val lookup = StudioHistoryLookup(root, appId)
        val committed =
            StudioAgentTools.dispatch(
                "commit_app_version",
                """{"label":"第一版"}""",
                ws,
                historyLookup = lookup,
            )
        assertFalse(committed.content, committed.isError)
        val listed = StudioAppVersions.listVersions(lookup)
        val versionId = listed.lineSequence().first().substringBefore(' ')
        val record = StudioOpenAppStorage.readRecord(lookup, versionId)!!
        assertEquals("记下金额", record.getJSONObject("createPlan").getJSONArray("items").getJSONObject(0).optString("label"))
        assertEquals("随手记下花销", record.getJSONObject("appSpec").optString("purpose"))

        ws.files["index.html"] = "<p>v2</p>"
        ws.createPlanJson =
            JSONObject()
                .put("goal", "新计划")
                .put("edition", 2)
                .put(
                    "items",
                    org.json.JSONArray().put(
                        JSONObject().put("id", "i2").put("label", "别的事").put("status", "todo"),
                    ),
                )
                .toString()
        ws.appSpecJson = JSONObject().put("purpose", "已经改坏了").toString()
        StudioAppDisk.writeFile(root, appId, "index.html", "<p>v2</p>")

        val restored =
            StudioAgentTools.dispatch(
                "restore_app_version",
                JSONObject().put("versionId", versionId).toString(),
                ws,
                historyLookup = lookup,
            )
        assertFalse(restored.content, restored.isError)
        assertEquals("<p>v1</p>", ws.files["index.html"])
        assertEquals("记下金额", JSONObject(ws.createPlanJson!!).getJSONArray("items").getJSONObject(0).optString("label"))
        assertEquals("随手记下花销", JSONObject(ws.appSpecJson!!).optString("purpose"))
        assertTrue(ws.files["plan.md"].orEmpty().contains("随手记下花销"))
        assertTrue(ws.files["plans/1.md"].orEmpty().contains("记下金额"))
    }

    @Test
    fun readsLeftoverSchemaKeyInsteadOfReplayingFromOne() {
        assertEquals(2, StudioAppVersions.readStoredSchema(JSONObject().put("__sepzap_data_schema", "2")))
        assertEquals(3, StudioAppVersions.readStoredSchema(JSONObject().put("__zaoget_data_schema", "3")))
        assertEquals(2, StudioAppVersions.readStoredSchema(JSONObject().put("__pocket_data_schema", "2")))
        assertEquals(
            4,
            StudioAppVersions.readStoredSchema(
                JSONObject()
                    .put(StudioAppVersions.DATA_SCHEMA_KEY, "4")
                    .put("__sepzap_data_schema", "2"),
            ),
        )
        assertEquals(1, StudioAppVersions.readStoredSchema(JSONObject().put("__sepzap_data_schema", "0")))
        assertEquals(1, StudioAppVersions.readStoredSchema(JSONObject()))
    }

    @Test
    fun autoLabelsCapturedVersionsFromPlanEditionOrSequence() {
        val root = filesDir()
        val appId = "app-notes"
        seedApp(root, appId, mapOf("index.html" to "<p>v1</p>"), JSONObject())
        val lookup = StudioHistoryLookup(root, appId)

        val first =
            StudioAppVersions.capturePrevious(
                lookup = lookup,
                previous = mapOf("index.html" to "<p>v1</p>"),
                nextFiles = mapOf("index.html" to "<p>v2</p>"),
                storage = JSONObject(),
                now = 10L,
                createPlan = JSONObject().put("goal", "第一版").put("edition", 2),
            )
        assertEquals("v2", first?.optString("label"))

        val second =
            StudioAppVersions.capturePrevious(
                lookup = lookup,
                previous = mapOf("index.html" to "<p>v2</p>"),
                nextFiles = mapOf("index.html" to "<p>v3</p>"),
                storage = JSONObject(),
                now = 20L,
            )
        assertEquals("v3", second?.optString("label"))

        val custom =
            StudioAppVersions.capturePrevious(
                lookup = lookup,
                previous = mapOf("index.html" to "<p>v3</p>"),
                nextFiles = mapOf("index.html" to "<p>v4</p>"),
                storage = JSONObject(),
                now = 30L,
                label = "发布前检查点",
            )
        assertEquals("发布前检查点", custom?.optString("label"))
    }

    @Test
    fun skipsTrialCapture() {
        assertFalse(StudioAppVersions.shouldCapture("trial__ledger"))
        assertFalse(StudioAppVersions.shouldCapture("home-1"))
        assertTrue(StudioAppVersions.shouldCapture("app-notes"))
    }
}
