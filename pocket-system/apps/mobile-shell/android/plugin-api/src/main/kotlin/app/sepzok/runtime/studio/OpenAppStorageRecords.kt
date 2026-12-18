package app.sepzok.runtime.studio

import org.json.JSONObject

/**
 * Enumerable Open App storage rows keyed by package_key (not local instance id).
 * Bridge storage writes land here for replica exchange.
 * Only [sync]=linked rows may leave via OAP; cloud rows use CloudCapabilityProvider.
 */
object OpenAppStorageRecords {
    const val SYNC_LOCAL = "local"
    const val SYNC_LINKED = "linked"
    const val SYNC_CLOUD = "cloud"

    data class Record(
        val packageKey: String,
        val key: String,
        val value: String,
        val updatedAt: String,
        val deletedAt: String? = null,
        val sync: String = SYNC_LOCAL,
    )

    data class Conflict(
        val packageKey: String,
        val key: String,
        val local: Record,
        val remote: Record,
    )

    fun parseSync(raw: String?): String {
        val t = raw?.trim()
        return when (t) {
            SYNC_LINKED -> SYNC_LINKED
            SYNC_CLOUD -> SYNC_CLOUD
            else -> SYNC_LOCAL
        }
    }

    fun recordId(packageKey: String, key: String): String = "$packageKey\u0000$key"

    fun fromAppStorage(
        packageKey: String,
        appStorage: JSONObject,
        updatedAt: String,
        syncByKey: Map<String, String> = emptyMap(),
    ): List<Record> {
        val pk = packageKey.trim()
        require(pk.isNotEmpty()) { "package_key required" }
        val out = ArrayList<Record>()
        val keys = appStorage.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            out.add(
                Record(
                    packageKey = pk,
                    key = k,
                    value = appStorage.optString(k, ""),
                    updatedAt = updatedAt,
                    deletedAt = null,
                    sync = parseSync(syncByKey[k]),
                ),
            )
        }
        return out
    }

    /** Wire export: linked only. */
    fun filterLinked(records: List<Record>): List<Record> =
        records.filter { it.sync == SYNC_LINKED }

    /** Mine-device push: linked ∩ mine-space packages (E6). */
    fun filterMineExportable(
        records: List<Record>,
        mayExport: (String) -> Boolean,
    ): List<Record> =
        filterLinked(records).filter { mayExport(it.packageKey) }

    /**
     * Bags to write back after a mine align.
     * A package that only has tombstones is present with an empty bag so the
     * caller can clear the local copy. Packages outside mine space are omitted.
     */
    fun mineAlignedBags(
        records: List<Record>,
        mayExport: (String) -> Boolean,
    ): JSONObject {
        val bags = JSONObject()
        val seen = LinkedHashSet<String>()
        for (r in records) {
            if (!mayExport(r.packageKey)) continue
            seen.add(r.packageKey)
            if (r.deletedAt != null) continue
            val bag =
                bags.optJSONObject(r.packageKey)
                    ?: JSONObject().also { bags.put(r.packageKey, it) }
            bag.put(r.key, r.value)
        }
        for (pk in seen) {
            if (bags.optJSONObject(pk) == null) bags.put(pk, JSONObject())
        }
        return bags
    }

    fun merge(
        local: Record?,
        remote: Record,
    ): Pair<Record, Conflict?> {
        // Remote local-tier rows must never win into durable store via replica.
        if (parseSync(remote.sync) != SYNC_LINKED) {
            return (local ?: remote.copy(sync = SYNC_LOCAL)) to null
        }
        val remoteLinked = remote.copy(sync = SYNC_LINKED)
        if (local == null) return remoteLinked to null
        if (remoteLinked.updatedAt > local.updatedAt) return remoteLinked to null
        if (remoteLinked.updatedAt < local.updatedAt) return local to null
        if (
            remoteLinked.value == local.value &&
            remoteLinked.deletedAt == local.deletedAt &&
            parseSync(local.sync) == SYNC_LINKED
        ) {
            return local to null
        }
        return local to
            Conflict(
                packageKey = local.packageKey,
                key = local.key,
                local = local,
                remote = remoteLinked,
            )
    }

    fun toAppStorage(
        records: List<Record>,
        packageKey: String,
    ): JSONObject {
        val out = JSONObject()
        for (r in records) {
            if (r.packageKey != packageKey || r.deletedAt != null) continue
            out.put(r.key, r.value)
        }
        return out
    }

    fun toJson(rec: Record): JSONObject =
        JSONObject()
            .put("package_key", rec.packageKey)
            .put("key", rec.key)
            .put("value", rec.value)
            .put("updated_at", rec.updatedAt)
            .put("deleted_at", rec.deletedAt ?: JSONObject.NULL)
            .put("sync", parseSync(rec.sync))

    fun fromJson(o: JSONObject): Record =
        Record(
            packageKey = o.optString("package_key"),
            key = o.optString("key"),
            value = o.optString("value"),
            updatedAt = o.optString("updated_at"),
            deletedAt = if (o.isNull("deleted_at")) null else o.optString("deleted_at"),
            sync = parseSync(o.optString("sync", SYNC_LOCAL)),
        )
}
