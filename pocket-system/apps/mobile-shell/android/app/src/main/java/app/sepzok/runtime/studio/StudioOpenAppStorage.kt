package app.sepzok.runtime.studio
import android.annotation.SuppressLint
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.webkit.WebView
import android.webkit.WebViewClient
import app.sepzok.runtime.store.DurableDataRoot
import java.io.File
import java.time.Instant
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference
import org.json.JSONArray
import org.json.JSONObject

object StudioOpenAppStorage {
    /** All Open App storage rows under the applied workspace (for LAN replica export). */
    fun listAllOpenAppStorageRecords(filesDir: File): List<OpenAppStorageRecords.Record> {
        val out = ArrayList<OpenAppStorageRecords.Record>()
        for (appId in listWorkspaceAppIds(filesDir)) {
            out.addAll(listOpenAppStorageRecords(StudioHistoryLookup(filesDir, appId)))
        }
        return out
    }

    /**
     * Merge imported replica rows into durable bags by package_key.
     * Apps without a matching packageKey are skipped (no silent install).
     */
    fun applyOpenAppStorageRecords(
        filesDir: File,
        remote: List<OpenAppStorageRecords.Record>,
    ): Int {
        if (remote.isEmpty()) return 0
        val byPackage = LinkedHashMap<String, MutableList<OpenAppStorageRecords.Record>>()
        for (r in remote) {
            val pk = r.packageKey.trim()
            if (pk.isEmpty() || r.key.isEmpty()) continue
            byPackage.getOrPut(pk) { ArrayList() }.add(r)
        }
        var written = 0
        for ((pk, remotes) in byPackage) {
            val appId = findAppIdByPackageKey(filesDir, pk) ?: continue
            val lookup = StudioHistoryLookup(filesDir, appId)
            val local = listOpenAppStorageRecords(lookup)
            val map = LinkedHashMap<String, OpenAppStorageRecords.Record>()
            for (r in local) {
                map[OpenAppStorageRecords.recordId(r.packageKey, r.key)] = r
            }
            for (rem in remotes) {
                if (OpenAppStorageRecords.parseSync(rem.sync) != OpenAppStorageRecords.SYNC_LINKED) {
                    continue
                }
                val id = OpenAppStorageRecords.recordId(rem.packageKey, rem.key)
                val (merged, _) = OpenAppStorageRecords.merge(map[id], rem)
                map[id] = merged.copy(sync = OpenAppStorageRecords.SYNC_LINKED)
            }
            val bag = OpenAppStorageRecords.toAppStorage(map.values.toList(), pk)
            StudioAppVersions.writeStorage(lookup, bag)
            // Keep sync tiers from the merged map (import must stay linked).
            val file = storageRecordsFile(lookup)
            if (file != null) {
                val arr = JSONArray()
                for (r in map.values) {
                    if (r.packageKey != pk) continue
                    arr.put(OpenAppStorageRecords.toJson(r))
                }
                file.parentFile?.mkdirs()
                file.writeText(arr.toString())
            }
            written += 1
        }
        return written
    }

    internal fun listWorkspaceAppIds(filesDir: File): List<String> {
        val workspace = StudioAppDisk.appliedWorkspaceId(filesDir)
        val root = DurableDataRoot.resolveAndMigrate(filesDir)
        val appsDir = File(root, "workspaces/$workspace/apps")
        if (!appsDir.isDirectory) return emptyList()
        return appsDir.listFiles()?.filter { it.isDirectory }?.map { it.name }?.sorted()
            ?: emptyList()
    }

    internal fun findAppIdByPackageKey(filesDir: File, packageKey: String): String? {
        val want = packageKey.trim()
        if (want.isEmpty()) return null
        for (appId in listWorkspaceAppIds(filesDir)) {
            val lookup = StudioHistoryLookup(filesDir, appId)
            if (StudioAppVersions.readMetaField(lookup, "packageKey").trim() == want) return appId
        }
        return null
    }

    /**
     * Enumerable Open App rows keyed by package_key (sidecar next to storage.json).
     * Empty when meta has no packageKey (pre-migrate leftovers); create + once
     * migrate persist `sepzok.user.{id}` so catalog/export can key rows.
     */
    fun listOpenAppStorageRecords(lookup: StudioHistoryLookup): List<OpenAppStorageRecords.Record> {
        val file = storageRecordsFile(lookup) ?: return emptyList()
        if (!file.isFile) {
            val pk = StudioAppVersions.readMetaField(lookup, "packageKey").trim()
            if (pk.isEmpty()) return emptyList()
            return OpenAppStorageRecords.fromAppStorage(pk, StudioAppVersions.readStorage(lookup), Instant.now().toString())
        }
        return try {
            val arr = JSONArray(file.readText())
            val out = ArrayList<OpenAppStorageRecords.Record>()
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                out.add(OpenAppStorageRecords.fromJson(o))
            }
            out
        } catch (_: Exception) {
            emptyList()
        }
    }

    internal fun persistOpenAppStorageRecords(lookup: StudioHistoryLookup, storage: JSONObject) {
        val file = storageRecordsFile(lookup) ?: return
        val pk = StudioAppVersions.readMetaField(lookup, "packageKey").trim()
        if (pk.isEmpty()) {
            if (file.isFile) file.delete()
            return
        }
        val updatedAt = Instant.now().toString()
        // Preserve per-key sync tier across bag rewrites (missing sync → local).
        val prevSync = HashMap<String, String>()
        for (r in listOpenAppStorageRecords(lookup)) {
            prevSync[r.key] = OpenAppStorageRecords.parseSync(r.sync)
        }
        val rows = OpenAppStorageRecords.fromAppStorage(pk, storage, updatedAt, prevSync)
        val arr = JSONArray()
        for (r in rows) {
            arr.put(OpenAppStorageRecords.toJson(r))
        }
        file.parentFile?.mkdirs()
        file.writeText(arr.toString())
    }

    /**
     * Set one storage key with an explicit sync tier.
     * Same key cannot change tier silently (cross-tier reuse rejected).
     * Linked writes require prior [grantLinkedStorage] for the package.
     */
    fun setOpenAppStorageKey(
        filesDir: File,
        packageKey: String,
        key: String,
        value: String,
        sync: String,
    ): Boolean {
        val pk = packageKey.trim()
        val k = key.trim()
        if (pk.isEmpty() || k.isEmpty()) return false
        val appId = findAppIdByPackageKey(filesDir, pk) ?: return false
        val lookup = StudioHistoryLookup(filesDir, appId)
        val want = OpenAppStorageRecords.parseSync(sync)
        if (want == OpenAppStorageRecords.SYNC_LINKED && !hasLinkedStorageGrant(filesDir, pk)) {
            return false
        }
        val existing = listOpenAppStorageRecords(lookup)
        for (r in existing) {
            if (r.key == k && OpenAppStorageRecords.parseSync(r.sync) != want) {
                return false
            }
        }
        val prevSync = HashMap<String, String>()
        for (r in existing) {
            prevSync[r.key] = OpenAppStorageRecords.parseSync(r.sync)
        }
        prevSync[k] = want
        val bag = StudioAppVersions.readStorage(lookup)
        bag.put(k, value)
        val file = storageFile(lookup) ?: return false
        file.parentFile?.mkdirs()
        file.writeText(bag.toString())
        val recordsFile = storageRecordsFile(lookup) ?: return true
        val updatedAt = Instant.now().toString()
        val rows = OpenAppStorageRecords.fromAppStorage(pk, bag, updatedAt, prevSync)
        val arr = JSONArray()
        for (r in rows) arr.put(OpenAppStorageRecords.toJson(r))
        recordsFile.parentFile?.mkdirs()
        recordsFile.writeText(arr.toString())
        return true
    }

    /**
     * Install or replace a light app from Open App package JSON (replica import).
     * Returns local app id.
     */
    fun importOpenAppPackageJson(filesDir: File, packJson: String): String? {
        val pack =
            try {
                JSONObject(packJson)
            } catch (_: Exception) {
                return null
            }
        if (pack.optString("deleted_at").isNotBlank()) {
            val pk = pack.optString("package_key").trim()
            val existing = findAppIdByPackageKey(filesDir, pk) ?: return null
            // Soft-delete: clear files keep meta tombstone via deletedAt.
            val root = StudioAppDisk.appRootDir(filesDir, existing) ?: return null
            val metaFile = File(root, "meta.json")
            val meta =
                try {
                    if (metaFile.isFile) JSONObject(metaFile.readText()) else JSONObject()
                } catch (_: Exception) {
                    JSONObject()
                }
            meta.put("deletedAt", pack.optString("deleted_at"))
            metaFile.parentFile?.mkdirs()
            metaFile.writeText(meta.toString())
            return existing
        }
        val pk = pack.optString("package_key").trim()
        if (pk.isEmpty()) return null
        val filesObj = pack.optJSONObject("files") ?: return null
        val files = LinkedHashMap<String, String>()
        val keys = filesObj.keys()
        while (keys.hasNext()) {
            val path = keys.next()
            files[path] = filesObj.optString(path, "")
        }
        if (files.isEmpty()) return null
        val entry = pack.optString("entry").trim().ifEmpty { "index.html" }
        val name = pack.optString("name").trim().ifEmpty { pk }
        val packageVersion = pack.optString("package_version").trim().ifEmpty { "1.0.0" }
        val appId =
            findAppIdByPackageKey(filesDir, pk)
                ?: ("peer-" + pk.replace(Regex("[^A-Za-z0-9._-]"), "_").take(48))
        StudioAppDisk.writeAllAppFiles(filesDir, appId, files)
        val root = StudioAppDisk.appRootDir(filesDir, appId) ?: return null
        val metaFile = File(root, "meta.json")
        val meta =
            try {
                if (metaFile.isFile) JSONObject(metaFile.readText()) else JSONObject()
            } catch (_: Exception) {
                JSONObject()
            }
        meta.put("id", appId)
        meta.put("name", name)
        meta.put("packageKey", pk)
        meta.put("packageVersion", packageVersion)
        meta.put("entry", entry)
        pack.optJSONObject("icon")?.let { meta.put("icon", it) }
        meta.remove("deletedAt")
        metaFile.parentFile?.mkdirs()
        metaFile.writeText(meta.toString())
        return appId
    }

    /** Export one installed package as Open App JSON (optional linked-only storage). */
    fun exportOpenAppPackageJson(
        filesDir: File,
        packageKey: String,
        includeLinkedStorage: Boolean,
    ): String? {
        val pk = packageKey.trim()
        if (pk.isEmpty()) return null
        val appId = findAppIdByPackageKey(filesDir, pk) ?: return null
        val lookup = StudioHistoryLookup(filesDir, appId)
        val name = StudioAppVersions.readMetaField(lookup, "name").ifBlank { pk }
        val files = StudioAppDisk.readAllAppFiles(filesDir, appId)
        if (files.isEmpty()) return null
        val filesObj = JSONObject()
        for ((path, content) in files) {
            filesObj.put(path, content)
        }
        val metaEntry = StudioAppVersions.readMetaField(lookup, "entry").trim()
        val entry =
            when {
                metaEntry.isNotEmpty() && files.containsKey(metaEntry) -> metaEntry
                files.containsKey("index.html") -> "index.html"
                else -> files.keys.first()
            }
        val out =
            JSONObject()
                .put("protocol", "open-app")
                .put("version", 1)
                .put("package_key", pk)
                .put("name", name)
                .put("entry", entry)
                .put("files", filesObj)
        val meta = StudioAppVersions.readMetaJson(lookup) ?: JSONObject()
        // Top-level icon: catalog wire + older PackageStore readers.
        meta.optJSONObject("icon")?.let { out.put("icon", JSONObject(it.toString())) }
        val packageVersion = meta.optString("packageVersion").trim()
        if (packageVersion.isNotEmpty()) out.put("package_version", packageVersion)
        val annexBag = StudioAppVersions.buildSepzokAppAnnex(meta)
        if (annexBag.length() > 0) {
            out.put("annex", JSONObject().put("sepzok.app", annexBag))
        }
        StudioAppVersions.putEnvelopeActionsAndAccept(out, meta)
        if (includeLinkedStorage) {
            val storageArr = JSONArray()
            for (r in OpenAppStorageRecords.filterLinked(listOpenAppStorageRecords(lookup))) {
                storageArr.put(OpenAppStorageRecords.toJson(r))
            }
            out.put("storage", storageArr)
        }
        return out.toString()
    }

    /** Keep in sync with src/lib/hostDataUpgrades/version.ts */
    const val HOST_DATA_UPGRADE_VERSION = 3

    /**
     * Version ladder for durable host data (per workspace). Steps 1–2 are
     * JS-only no-ops here; step 3 persists derived packageKey. Not a list-time invent.
     */
    fun runHostDataUpgradesOnce(filesDir: File): Int {
        val workspace = StudioAppDisk.appliedWorkspaceId(filesDir)
        val root = DurableDataRoot.resolveAndMigrate(filesDir)
        val versionFile = File(root, "workspaces/$workspace/host-data-upgrade.json")
        val legacyFlag =
            File(root, "workspaces/$workspace/migrated-derived-package-keys.v1")
        var current = readHostDataUpgradeVersion(versionFile) ?: 0
        if (!versionFile.isFile) writeHostDataUpgradeVersion(versionFile, current)
        var dirty = 0
        for (next in (current + 1)..HOST_DATA_UPGRADE_VERSION) {
            when (next) {
                1, 2 -> {
                    /* JS-only steps; keep version numbers aligned */
                }
                3 -> dirty += backfillDerivedPackageKeys(filesDir)
                else -> throw IllegalStateException("host data upgrade missing step to=$next")
            }
            writeHostDataUpgradeVersion(versionFile, next)
            current = next
        }
        if (legacyFlag.isFile) legacyFlag.delete()
        return dirty
    }

    internal fun readHostDataUpgradeVersion(file: File): Int? {
        if (!file.isFile) return null
        return try {
            val n = JSONObject(file.readText()).optInt("version", -1)
            if (n < 0) null else n
        } catch (_: Exception) {
            null
        }
    }

    internal fun writeHostDataUpgradeVersion(file: File, version: Int) {
        try {
            file.parentFile?.mkdirs()
            file.writeText(JSONObject().put("version", version).toString())
        } catch (_: Exception) {
            /* next call retries */
        }
    }

    internal fun backfillDerivedPackageKeys(filesDir: File): Int {
        var updated = 0
        for (appId in listWorkspaceAppIds(filesDir)) {
            val appRoot = StudioAppDisk.appRootDir(filesDir, appId) ?: continue
            val metaFile = File(appRoot, "meta.json")
            if (!metaFile.isFile) continue
            try {
                val meta = JSONObject(metaFile.readText())
                val pk = meta.optString("packageKey").trim()
                if (pk.isNotEmpty()) continue
                meta.put("packageKey", "sepzok.user.$appId")
                if (meta.optString("packageVersion").trim().isEmpty()) {
                    meta.put("packageVersion", "1.0.0")
                }
                metaFile.writeText(meta.toString())
                updated += 1
            } catch (_: Exception) {
                /* keep prior meta */
            }
        }
        return updated
    }

    /** @deprecated Use runHostDataUpgradesOnce */
    fun migrateDerivedPackageKeysOnce(filesDir: File): Int = runHostDataUpgradesOnce(filesDir)

    data class CatalogAppRow(
        val packageKey: String,
        val name: String,
        val icon: JSONObject? = null,
        val actions: List<String> = emptyList(),
        val ports: List<String> = emptyList(),
    )

    fun listCatalogApps(filesDir: File): List<CatalogAppRow> {
        runHostDataUpgradesOnce(filesDir)
        val out = ArrayList<CatalogAppRow>()
        for (appId in listWorkspaceAppIds(filesDir)) {
            val lookup = StudioHistoryLookup(filesDir, appId)
            val pk = StudioAppVersions.readMetaField(lookup, "packageKey").trim()
            if (pk.isEmpty()) continue
            val name = StudioAppVersions.readMetaField(lookup, "name").ifBlank { pk }
            val icon = StudioAppVersions.readMetaObject(lookup, "icon")
            val meta = StudioAppVersions.readMetaJson(lookup) ?: JSONObject()
            val actions = ArrayList<String>()
            val qa = meta.optJSONArray("quickActions")
            if (qa != null) {
                for (i in 0 until qa.length()) {
                    val id = qa.optJSONObject(i)?.optString("id")?.trim().orEmpty()
                    if (id.isNotEmpty()) actions.add(id)
                }
            }
            val ports = ArrayList<String>()
            val portsArr = meta.optJSONArray("ports")
            if (portsArr != null) {
                for (i in 0 until portsArr.length()) {
                    val p = portsArr.optJSONObject(i) ?: continue
                    if (p.optString("direction") != "input") continue
                    val id = p.optString("id").trim()
                    if (id.isNotEmpty()) ports.add(id)
                }
            }
            out.add(CatalogAppRow(pk, name, icon, actions, ports))
        }
        return out
    }

    /** Whether packageKey declares this quickAction or input port id. */
    fun hasDeclaredActionOrPort(
        filesDir: File,
        packageKey: String,
        actionOrPortId: String,
    ): Boolean {
        val want = actionOrPortId.trim()
        if (want.isEmpty()) return false
        val row = listCatalogApps(filesDir).find { it.packageKey == packageKey.trim() } ?: return false
        return row.actions.contains(want) || row.ports.contains(want)
    }

    fun hasLinkedStorageGrant(filesDir: File, packageKey: String): Boolean {
        val prefs =
            // Prefer durable flag file next to workspace (no Context here).
            linkedGrantFile(filesDir) ?: return false
        if (!prefs.isFile) return false
        return try {
            val o = JSONObject(prefs.readText())
            o.optBoolean(packageKey.trim(), false)
        } catch (_: Exception) {
            false
        }
    }

    fun grantLinkedStorage(filesDir: File, packageKey: String) {
        val pk = packageKey.trim()
        if (pk.isEmpty()) return
        val file = linkedGrantFile(filesDir) ?: return
        val o =
            try {
                if (file.isFile) JSONObject(file.readText()) else JSONObject()
            } catch (_: Exception) {
                JSONObject()
            }
        o.put(pk, true)
        file.parentFile?.mkdirs()
        file.writeText(o.toString())
    }

    internal fun linkedGrantFile(filesDir: File): File? {
        val root = DurableDataRoot.resolveAndMigrate(filesDir)
        return File(root, "linked-storage-grants.json")
    }

    internal fun storageFile(lookup: StudioHistoryLookup): File? {
        val root = StudioAppDisk.appRootDir(lookup.filesDir, lookup.appId) ?: return null
        return File(root, "storage.json")
    }

    internal fun storageRecordsFile(lookup: StudioHistoryLookup): File? {
        val root = StudioAppDisk.appRootDir(lookup.filesDir, lookup.appId) ?: return null
        return File(root, "storage-records.json")
    }

    internal fun versionsDir(lookup: StudioHistoryLookup): File? {
        val root = StudioAppDisk.appRootDir(lookup.filesDir, lookup.appId) ?: return null
        return File(root, "versions")
    }

    internal fun indexFile(lookup: StudioHistoryLookup): File? {
        val dir = versionsDir(lookup) ?: return null
        return File(dir, "index.json")
    }

    internal fun recordFile(lookup: StudioHistoryLookup, versionId: String): File? {
        val id = sanitizeVersionId(versionId) ?: return null
        val dir = versionsDir(lookup) ?: return null
        return File(dir, "$id.json")
    }

    internal fun readIndex(lookup: StudioHistoryLookup): JSONObject {
        val file = indexFile(lookup) ?: return JSONObject().put("versions", JSONArray())
        if (!file.isFile) return JSONObject().put("versions", JSONArray())
        return try {
            val raw = JSONObject(file.readText())
            if (raw.optJSONArray("versions") == null) JSONObject().put("versions", JSONArray()) else raw
        } catch (_: Exception) {
            JSONObject().put("versions", JSONArray())
        }
    }

    internal fun writeIndex(lookup: StudioHistoryLookup, index: JSONObject) {
        val file = indexFile(lookup) ?: return
        file.parentFile?.mkdirs()
        file.writeText(index.toString())
    }

    internal fun readRecord(lookup: StudioHistoryLookup, versionId: String): JSONObject? {
        val file = recordFile(lookup, versionId) ?: return null
        if (!file.isFile) return null
        return try {
            JSONObject(file.readText())
        } catch (_: Exception) {
            null
        }
    }

    internal fun writeRecord(lookup: StudioHistoryLookup, record: JSONObject) {
        val id = record.optString("id")
        val file = recordFile(lookup, id) ?: return
        file.parentFile?.mkdirs()
        file.writeText(record.toString())
    }

    internal fun deleteRecord(lookup: StudioHistoryLookup, versionId: String) {
        recordFile(lookup, versionId)?.delete()
    }

    internal fun filesFrom(record: JSONObject): Map<String, String> {
        val files = record.optJSONObject("files") ?: return emptyMap()
        val out = LinkedHashMap<String, String>()
        val keys = files.keys()
        while (keys.hasNext()) {
            val key = keys.next()
            val value = files.opt(key)
            if (value is String) out[key] = value
        }
        return out
    }

    internal fun cloneBag(storage: JSONObject): JSONObject {
        val next = JSONObject()
        val keys = storage.keys()
        while (keys.hasNext()) {
            val key = keys.next()
            val value = storage.opt(key)
            if (value is String) next.put(key, value)
        }
        return next
    }

    internal fun parseDataSchemaManifest(raw: String?): Int? {
        if (raw.isNullOrBlank()) return null
        return try {
            val n = JSONObject(raw).optInt("version", 0)
            if (n >= 1) n else null
        } catch (_: Exception) {
            null
        }
    }

    internal fun listMigrationPaths(files: Map<String, String>): List<String> {
        return files.keys
            .filter { path ->
                val n = path.replace('\\', '/')
                n.startsWith(StudioAppVersions.MIGRATIONS_DIR) && migrationNumber(n) != null
            }
            .sortedBy { migrationNumber(it) ?: 0 }
    }

    internal fun listMigrationNumbers(files: Map<String, String>): List<Int> {
        return listMigrationPaths(files).mapNotNull { migrationNumber(it) }
    }

    internal fun migrationNumber(path: String): Int? {
        val name = path.replace('\\', '/').substringAfterLast('/')
        val match = Regex("^(\\d+)\\.js$", RegexOption.IGNORE_CASE).matchEntire(name) ?: return null
        val n = match.groupValues[1].toIntOrNull() ?: return null
        return if (n >= 2) n else null
    }

    internal fun sanitizeVersionId(raw: String): String? {
        val id = raw.trim()
        if (id.isEmpty() || id.contains("..") || id.contains('/') || id.contains('\\') || id.contains('\u0000')) {
            return null
        }
        if (!id.matches(Regex("^[A-Za-z0-9._-]+$"))) return null
        return id
    }
}
