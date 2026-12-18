package app.sepzok.runtime.studio

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class OpenAppStorageRecordsTest {
    @Test
    fun keysByPackageKeyNotLocalId() {
        val bag = JSONObject().put("title", "甲")
        val rows = OpenAppStorageRecords.fromAppStorage("demo.notes", bag, "2026-01-01T00:00:00.000Z")
        assertEquals(1, rows.size)
        assertEquals("demo.notes", rows[0].packageKey)
        assertEquals("demo.notes\u0000title", OpenAppStorageRecords.recordId(rows[0].packageKey, rows[0].key))
    }

    @Test
    fun newerWinsAndSameTimeConflicts() {
        val local =
            OpenAppStorageRecords.Record(
                packageKey = "demo.notes",
                key = "k",
                value = "a",
                updatedAt = "2026-01-01T00:00:00.000Z",
                sync = OpenAppStorageRecords.SYNC_LINKED,
            )
        val newer =
            local.copy(value = "b", updatedAt = "2026-01-02T00:00:00.000Z")
        val (updated, noConflict) = OpenAppStorageRecords.merge(local, newer)
        assertEquals("b", updated.value)
        assertNull(noConflict)

        val (kept, conflict) =
            OpenAppStorageRecords.merge(local, local.copy(value = "c"))
        assertEquals("a", kept.value)
        assertNotNull(conflict)
    }

    @Test
    fun localRowsNeverWinViaReplicaMerge() {
        val local =
            OpenAppStorageRecords.Record(
                packageKey = "demo.notes",
                key = "k",
                value = "a",
                updatedAt = "2026-01-01T00:00:00.000Z",
                sync = OpenAppStorageRecords.SYNC_LOCAL,
            )
        val remoteLocal =
            local.copy(
                value = "smuggled",
                updatedAt = "2026-01-03T00:00:00.000Z",
                sync = OpenAppStorageRecords.SYNC_LOCAL,
            )
        val (kept, _) = OpenAppStorageRecords.merge(local, remoteLocal)
        assertEquals("a", kept.value)
        assertEquals(OpenAppStorageRecords.SYNC_LOCAL, kept.sync)
    }

    @Test
    fun filterLinkedDropsLocal() {
        val rows =
            listOf(
                OpenAppStorageRecords.Record(
                    "p",
                    "a",
                    "1",
                    "t",
                    sync = OpenAppStorageRecords.SYNC_LOCAL,
                ),
                OpenAppStorageRecords.Record(
                    "p",
                    "b",
                    "2",
                    "t",
                    sync = OpenAppStorageRecords.SYNC_LINKED,
                ),
            )
        val linked = OpenAppStorageRecords.filterLinked(rows)
        assertEquals(1, linked.size)
        assertEquals("b", linked[0].key)
    }

    @Test
    fun filterMineExportableKeepsOnlyMinePackages() {
        val rows =
            listOf(
                OpenAppStorageRecords.Record(
                    "mine.app",
                    "k",
                    "1",
                    "t",
                    sync = OpenAppStorageRecords.SYNC_LINKED,
                ),
                OpenAppStorageRecords.Record(
                    "other.app",
                    "k",
                    "2",
                    "t",
                    sync = OpenAppStorageRecords.SYNC_LINKED,
                ),
            )
        val out =
            OpenAppStorageRecords.filterMineExportable(rows) { pk ->
                pk == "mine.app"
            }
        assertEquals(1, out.size)
        assertEquals("mine.app", out[0].packageKey)
    }

    @Test
    fun mineAlignedBagsKeepsEmptyPackageWhenEveryKeyIsDeleted() {
        val rows =
            listOf(
                OpenAppStorageRecords.Record(
                    packageKey = "notes",
                    key = "n1",
                    value = "",
                    updatedAt = "t",
                    deletedAt = "t2",
                    sync = OpenAppStorageRecords.SYNC_LINKED,
                ),
            )
        val bags = OpenAppStorageRecords.mineAlignedBags(rows) { true }
        assertTrue(bags.has("notes"))
        assertEquals(0, bags.getJSONObject("notes").length())
    }

    @Test
    fun tombstoneExcludedFromAppStorage() {
        val rows =
            listOf(
                OpenAppStorageRecords.Record(
                    packageKey = "demo.notes",
                    key = "title",
                    value = "同步",
                    updatedAt = "2026-01-01T00:00:00.000Z",
                ),
                OpenAppStorageRecords.Record(
                    packageKey = "demo.notes",
                    key = "gone",
                    value = "",
                    updatedAt = "2026-01-01T00:00:00.000Z",
                    deletedAt = "2026-01-01T00:00:00.000Z",
                ),
            )
        val bag = OpenAppStorageRecords.toAppStorage(rows, "demo.notes")
        assertEquals("同步", bag.getString("title"))
        assertEquals(false, bag.has("gone"))
    }
}
