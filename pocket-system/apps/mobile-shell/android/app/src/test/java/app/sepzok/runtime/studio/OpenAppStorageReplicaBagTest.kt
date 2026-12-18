package app.sepzok.runtime.studio

import java.io.File
import kotlin.io.path.createTempDirectory
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test

class OpenAppStorageReplicaBagTest {
    @Test
    fun applyOpenAppStorageRecordsWritesBagByPackageKey() {
        val root = createTempDirectory("oap-replica-apply").toFile()
        val appId = "app-notes"
        val meta = File(root, "sepzok-data/workspace.json")
        meta.parentFile?.mkdirs()
        meta.writeText("""{"applied":"cloud_ver","boundCloud":true}""")
        StudioAppDisk.writeFile(root, appId, "index.html", "<p>v1</p>")
        val appRoot = StudioAppDisk.appRootDir(root, appId)!!
        File(appRoot, "meta.json").writeText("""{"packageKey":"demo.notes","entry":"index.html"}""")
        val lookup = StudioHistoryLookup(root, appId)
        StudioAppVersions.writeStorage(lookup, JSONObject().put("title", "旧"))
        val written =
            StudioOpenAppStorage.applyOpenAppStorageRecords(
                root,
                listOf(
                    OpenAppStorageRecords.Record(
                        packageKey = "demo.notes",
                        key = "title",
                        value = "Mac侧",
                        updatedAt = "2099-01-01T00:00:00.000Z",
                        sync = OpenAppStorageRecords.SYNC_LINKED,
                    ),
                ),
            )
        assertEquals(1, written)
        assertEquals("Mac侧", StudioOpenAppStorage.listOpenAppStorageRecords(lookup).single().value)
        assertEquals(1, StudioOpenAppStorage.listAllOpenAppStorageRecords(root).size)
    }
}
