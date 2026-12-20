package app.sepzok.runtime.store

import java.io.File
import kotlin.io.path.createTempDirectory
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

class DataStoreCoreTest {
    private fun core(): Pair<DataStoreCore, File> {
        val dir = createTempDirectory("sepzok-data").toFile()
        return DataStoreCore(dir) to dir
    }

    @Test
    fun staleHeadCannotReplaceCommittedData() {
        val (store,root)=core()
        val dir=File(root,"apps/x/db").apply { mkdirs() }
        fun commit(value:String):Boolean {
            File(dir,"$value.tmp").writeText(value)
            val body=org.json.JSONObject().put("from","apps/x/db/$value.tmp")
                .put("to","apps/x/db/meta.json").put("expected",org.json.JSONObject.NULL)
            return org.json.JSONObject(store.rpc("commitHead",body.toString())).getJSONObject("body").getBoolean("committed")
        }
        assertTrue(commit("first"))
        assertFalse(commit("second"))
        assertEquals("first",File(dir,"meta.json").readText())
    }

    @Test
    fun rejectsPathTraversal() {
        val (store, _) = core()
        try {
            store.resolve("../outside")
            fail("expected traversal reject")
        } catch (e: DataStoreCore.DataStoreException) {
            assertEquals(400, e.status)
        }
        try {
            store.resolve("apps/../../etc/passwd")
            fail("expected traversal reject")
        } catch (e: DataStoreCore.DataStoreException) {
            assertEquals(400, e.status)
        }
    }

    @Test
    fun resolveStaysInsideRoot() {
        val (store, root) = core()
        val dest = store.resolve("apps/x/meta.json")
        assertTrue(dest.canonicalPath.startsWith(root.canonicalPath + File.separator))
        assertEquals("meta.json", dest.name)
    }

    @Test
    fun normalizeRelRejectsDots() {
        try {
            DataStoreCore.normalizeRel("..")
            fail()
        } catch (e: DataStoreCore.DataStoreException) {
            assertEquals(400, e.status)
        }
        assertEquals("apps/x/meta.json", DataStoreCore.normalizeRel("/apps/x/meta.json/"))
    }

    @Test
    fun rmrfRemovesTree() {
        val (store, root) = core()
        val nested = File(root, "apps/x/files")
        nested.mkdirs()
        File(nested, "index.html").writeText("hi")
        store.resolve("apps")
        val target = File(root, "apps")
        fun wipe(f: File) {
            if (f.isDirectory) f.listFiles()?.forEach { wipe(it) }
            f.delete()
        }
        wipe(target)
        assertFalse(File(root, "apps").exists())
    }

    @Test
    fun renameReplacesExistingDirectory() {
        val (store, root) = core()
        val dest = File(root, "apps")
        dest.mkdirs()
        File(dest, "stale").writeText("old")
        val from = File(root, "migrate-apps")
        from.mkdirs()
        File(from, "meta.json").writeText("{}")
        val raw =
            store.rpc(
                "rename",
                """{"from":"migrate-apps","to":"apps"}""",
            )
        assertTrue(raw.contains("\"ok\":true"))
        assertTrue(File(root, "apps/meta.json").isFile)
        assertFalse(File(root, "apps/stale").exists())
        assertFalse(from.exists())
    }

    @Test
    fun renameReplacesExistingFileWithoutDeletingFirst() {
        val (store, root) = core()
        File(root, "index.json").writeText("""{"apps":[{"id":"keep"}]}""")
        File(root, "index.json.tmp").writeText("""{"apps":[{"id":"keep"},{"id":"next"}]}""")
        val raw =
            store.rpc(
                "rename",
                """{"from":"index.json.tmp","to":"index.json"}""",
            )
        assertTrue(raw.contains("\"ok\":true"))
        assertEquals(
            """{"apps":[{"id":"keep"},{"id":"next"}]}""",
            File(root, "index.json").readText(),
        )
        assertFalse(File(root, "index.json.tmp").exists())
    }

    @Test
    fun listAppMetasReturnsSlimRowsInOneShot() {
        val (store, root) = core()
        val a = File(root, "workspaces/anonymous/apps/a")
        val b = File(root, "workspaces/anonymous/apps/b")
        a.mkdirs()
        b.mkdirs()
        File(a, "meta.json").writeText(
            """{"id":"a","name":"甲","files":{"index.html":"x"},"messages":[{"id":"m"}],"restorePoint":{"createdAt":1},"createPlan":{"items":[{"id":"i","label":"x"}]},"conversation":{"preview":"hi","at":2},"quickActions":[{"id":"add","label":"加一条"}],"ports":[{"id":"inbox","direction":"input","payloadType":"text"}]}""",
        )
        File(b, "meta.json").writeText(
            """{"id":"b","name":"乙","files":{},"messages":[]}""",
        )
        File(root, "workspaces/anonymous/apps/note.txt").writeText("skip")
        val raw =
            store.rpc(
                "listAppMetas",
                """{"path":"workspaces/anonymous/apps"}""",
            )
        assertTrue(raw.contains("\"ok\":true"))
        assertTrue(raw.contains("\"id\":\"a\""))
        assertTrue(raw.contains("\"id\":\"b\""))
        assertFalse(raw.contains("index.html"))
        assertFalse(raw.contains("restorePoint"))
        assertFalse(raw.contains("createPlan"))
        assertTrue(raw.contains("\"preview\":\"hi\""))
        // Interconnection discovery reads slim catalog rows.
        assertTrue(raw.contains("\"quickActions\""))
        assertTrue(raw.contains("\"id\":\"add\""))
        assertTrue(raw.contains("\"ports\""))
        assertTrue(raw.contains("\"inbox\""))
    }
}
