package app.sepzok.runtime.studio

import android.annotation.SuppressLint
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebView
import android.webkit.WebViewClient
import app.sepzok.runtime.NativeCrashLog
import app.sepzok.runtime.store.DurableDataRoot
import java.io.File
import java.time.Instant
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference
import org.json.JSONArray
import org.json.JSONObject

/** Sidecar versions + on-device records. Keep in sync with src/lib/appVersions.ts. */
object StudioAppVersions {
    const val FILE_CAP = 8
    const val STORAGE_CAP = 3
    const val DATA_SCHEMA_FILE = "data-schema.json"
    const val DATA_SCHEMA_KEY = "__sepzok_data_schema"
    private val LEGACY_DATA_SCHEMA_KEYS =
        arrayOf("__sepzap_data_schema", "__zaoget_data_schema", "__pocket_data_schema")
    const val MIGRATIONS_DIR = "migrations/"
    const val READ_CHAR_MAX = 8_000

    fun interface StorageMigrator {
        fun apply(files: Map<String, String>, storage: JSONObject, target: Int): JSONObject
    }

    fun requireAppId(lookup: StudioHistoryLookup?): StudioHistoryLookup {
        val row = lookup ?: throw IllegalStateException("缺少当前应用")
        if (row.appId.trim().isEmpty()) throw IllegalStateException("缺少当前应用")
        return row
    }

    fun listStorage(lookup: StudioHistoryLookup, workspace: StudioWorkspace): String {
        val storage = readStorage(lookup)
        val stored = readStoredSchema(storage)
        val expected = expectedDataSchema(workspace.allFiles())
        val head =
            if (expected != null) {
                "现用格式 $stored，工作区期望 $expected"
            } else {
                "现用格式 $stored（工作区未声明格式）"
            }
        return head + "\n" + formatStorageIndex(storage)
    }

    fun readStorageKey(lookup: StudioHistoryLookup, keyRaw: String): String {
        val key = keyRaw.trim()
        if (key.isEmpty()) throw IllegalStateException("需要 key")
        val storage = readStorage(lookup)
        if (!storage.has(key)) throw IllegalStateException("没有键 $key")
        val raw = storage.optString(key)
        return if (raw.length > READ_CHAR_MAX) raw.take(READ_CHAR_MAX) + "\n…（已截断）" else raw
    }

    fun runMigration(
        lookup: StudioHistoryLookup,
        workspace: StudioWorkspace,
        toRaw: Int?,
        migrator: StorageMigrator? = null,
    ): String {
        val storage = readStorage(lookup)
        val target =
            if (toRaw != null && toRaw >= 1) {
                toRaw
            } else {
                expectedDataSchema(workspace.allFiles())
            }
        if (target == null) return "工作区没有 data-schema.json 或 migrations，未改记录"
        val from = readStoredSchema(storage)
        if (from == target) return "记录已是格式 $target，未改"
        val next = applyToward(workspace.allFiles(), storage, target, lookup, migrator)
        writeStorage(lookup, next)
        val verb = if (target > from) "升" else "退"
        return "已把记录从格式 $from ${verb}到 $target"
    }

    fun listVersions(lookup: StudioHistoryLookup): String {
        val rows = StudioOpenAppStorage.readIndex(lookup).optJSONArray("versions") ?: JSONArray()
        if (rows.length() == 0) return "（空）"
        val lines = ArrayList<String>()
        for (i in 0 until rows.length()) {
            val row = rows.optJSONObject(i) ?: continue
            val id = row.optString("id")
            if (id.isEmpty()) continue
            val label = row.optString("label").trim()
            val snap = if (row.optBoolean("hasStorageSnapshot")) " 含记录快照" else ""
            val named = if (label.isNotEmpty()) " $label" else ""
            lines.add("$id 格式${row.optInt("dataSchema", 1)}$named$snap")
        }
        return if (lines.isEmpty()) "（空）" else lines.joinToString("\n")
    }

    private val recordKeys = listOf("recordDeclaration", "recordContractVersion", "requestedCapabilities")

    internal fun recordSettings(lookup: StudioHistoryLookup, workspace: StudioWorkspace? = null): JSONObject {
        val meta = readMetaJson(lookup)
        val result = JSONObject()
        for (key in recordKeys) if (meta?.has(key) == true) result.put(key, meta.get(key))
        workspace?.recordDeclaration?.let { result.put("recordDeclaration", it) }
        workspace?.recordContractVersion?.let { result.put("recordContractVersion", it) }
        workspace?.requestedCapabilitiesJson?.let { result.put("requestedCapabilities", JSONArray(it)) }
        return result
    }

    private fun hasRecords(files: Map<String, String>, settings: JSONObject): Boolean {
        if (files.containsKey(StudioAppDb.DB_SCHEMA_FILE) || settings.has("recordContractVersion") ||
            settings.has("recordDeclaration")) return true
        val caps = settings.optJSONArray("requestedCapabilities") ?: return false
        return (0 until caps.length()).any {
            caps.optJSONObject(it)?.optString("connectionId") in listOf("sepzok-store", "sepzok-session")
        }
    }

    fun commitVersion(lookup: StudioHistoryLookup, workspace: StudioWorkspace, labelRaw: String?): String {
        if (!shouldCapture(lookup.appId)) return "当前应用不能记下版本"
        val label = labelRaw?.trim().orEmpty().ifEmpty { "检查点" }
        val files = workspace.allFiles()
        val storage = readStorage(lookup)
        val record =
            snapshot(
                files = files,
                entry = workspace.entry,
                storage = storage,
                label = label,
                includeStorage = true,
                createPlan = parseJsonObject(workspace.createPlanJson),
                appSpec = parseJsonObject(workspace.appSpecJson),
            )
        val settings = recordSettings(lookup, workspace)
        if (hasRecords(files, settings)) record.put("recordSettings", settings)
        val meta = push(lookup, record)
        return "已记下 ${meta.optString("id")}"
    }

    fun shouldCapture(appId: String): Boolean {
        val id = appId.trim()
        if (id.isEmpty()) return false
        if (id.startsWith("trial__")) return false
        if (id.startsWith("home-")) return false
        return true
    }

    fun hashAppFiles(files: Map<String, String>): String {
        var h = 2166136261.toInt()
        val keys = files.keys.sorted()
        for (key in keys) {
            val s = "$key\u0000${files[key] ?: ""}"
            for (ch in s) {
                h = h xor ch.code
                h *= 16777619
            }
        }
        return h.toUInt().toString(16)
    }

    fun hashCodeFiles(files: Map<String, String>): String {
        val code = LinkedHashMap<String, String>()
        for ((path, body) in files) {
            if (StudioPlanFiles.isPlanDoc(path)) continue
            code[path] = body
        }
        return hashAppFiles(code)
    }

    fun expectedDataSchema(files: Map<String, String>): Int? {
        val fromManifest = StudioOpenAppStorage.parseDataSchemaManifest(files[DATA_SCHEMA_FILE])
        if (fromManifest != null) return fromManifest
        val nums = StudioOpenAppStorage.listMigrationNumbers(files)
        if (nums.isEmpty()) return null
        return nums.maxOrNull()
    }

    fun readStoredSchema(storage: JSONObject): Int {
        parseSchemaValue(storage.optString(DATA_SCHEMA_KEY))?.let { return it }
        for (key in LEGACY_DATA_SCHEMA_KEYS) {
            parseSchemaValue(storage.optString(key))?.let { return it }
        }
        return 1
    }

    internal fun parseSchemaValue(raw: String): Int? {
        if (raw.isEmpty()) return null
        val n = raw.toIntOrNull() ?: return null
        return if (n >= 1) n else null
    }

    fun formatStorageIndex(storage: JSONObject): String {
        val keys = storage.keys().asSequence().toList().sorted()
        if (keys.isEmpty()) return "（空）"
        return keys.joinToString("\n") { key ->
            val bytes = storage.optString(key).toByteArray(Charsets.UTF_8).size
            "$key ($bytes 字节)"
        }
    }

    internal fun autoVersionLabel(
        lookup: StudioHistoryLookup,
        createPlan: JSONObject?,
    ): String {
        val existing = StudioOpenAppStorage.readIndex(lookup).optJSONArray("versions") ?: JSONArray()
        val used = HashSet<String>()
        for (i in 0 until existing.length()) {
            val row = existing.optJSONObject(i) ?: continue
            val lbl = row.optString("label").trim()
            if (lbl.isNotEmpty()) used.add(lbl)
        }
        val edition = createPlan?.optInt("edition", 0) ?: 0
        if (edition >= 1) {
            val candidate = "v$edition"
            if (!used.contains(candidate)) return candidate
        }
        var n = existing.length() + 1
        while (used.contains("v$n")) n += 1
        return "v$n"
    }

    internal fun capturePrevious(
        lookup: StudioHistoryLookup,
        previous: Map<String, String>,
        nextFiles: Map<String, String>,
        storage: JSONObject,
        now: Long = System.currentTimeMillis(),
        label: String? = null,
        entry: String? = null,
        packageVersion: String? = null,
        createPlan: JSONObject? = null,
        appSpec: JSONObject? = null,
    ): JSONObject? {
        val prevHash = hashCodeFiles(previous)
        val nextHash = hashCodeFiles(nextFiles)
        if (prevHash == nextHash && label.isNullOrBlank()) return null
        val resolvedPlan = createPlan ?: readMetaObject(lookup, "createPlan")
        val resolvedLabel =
            label?.trim()?.takeIf { it.isNotEmpty() } ?: autoVersionLabel(lookup, resolvedPlan)
        val includeStorage = schemaChanged(previous, nextFiles, storage)
        val record =
            snapshot(
                files = previous,
                entry = resolveEntry(lookup, entry),
                storage = storage,
                label = resolvedLabel,
                includeStorage = includeStorage,
                now = now,
                packageVersion = resolvePackageVersion(lookup, packageVersion),
                createPlan = resolvedPlan,
                appSpec = appSpec ?: readMetaObject(lookup, "appSpec"),
            )
        val settings = recordSettings(lookup)
        if (hasRecords(previous, settings))
            record.put("recordSettings", settings)
        return push(lookup, record)
    }

    internal fun readMetaField(lookup: StudioHistoryLookup, key: String): String {
        val root = StudioAppDisk.appRootDir(lookup.filesDir, lookup.appId) ?: return ""
        val metaFile = File(root, "meta.json")
        if (!metaFile.isFile) return ""
        return try {
            JSONObject(metaFile.readText()).optString(key).trim()
        } catch (_: Exception) {
            ""
        }
    }

    internal fun readMetaObject(lookup: StudioHistoryLookup, key: String): JSONObject? {
        val root = StudioAppDisk.appRootDir(lookup.filesDir, lookup.appId) ?: return null
        val metaFile = File(root, "meta.json")
        if (!metaFile.isFile) return null
        return try {
            val obj = JSONObject(metaFile.readText()).optJSONObject(key) ?: return null
            if (obj.length() == 0) null else JSONObject(obj.toString())
        } catch (_: Exception) {
            null
        }
    }

    internal fun readMetaJson(lookup: StudioHistoryLookup): JSONObject? {
        val root = StudioAppDisk.appRootDir(lookup.filesDir, lookup.appId) ?: return null
        val metaFile = File(root, "meta.json")
        if (!metaFile.isFile) return null
        return try {
            JSONObject(metaFile.readText())
        } catch (_: Exception) {
            null
        }
    }

    /**
     * Product bag for OAP annex["sepzok.app"]. Keep keys aligned with
     * src/lib/openApp/sepzokAppAnnex.ts (SEPZOK_APP_ANNEX_PRODUCT_KEYS).
     */
    internal fun buildSepzokAppAnnex(meta: JSONObject): JSONObject {
        val bag = JSONObject()
        for (key in arrayOf(
            "description",
            "role",
            "presetId",
            "themeColor",
            "colorScheme",
            "category",
            "createPrompt",
            "preferredOrientation",
        )) {
            val v = meta.optString(key).trim()
            if (v.isNotEmpty()) bag.put(key, v)
        }
        meta.optJSONObject("icon")?.let { bag.put("iconCatalog", JSONObject(it.toString())) }
        for (key in arrayOf("homeWidget", "appSpec")) {
            meta.optJSONObject(key)?.let { bag.put(key, JSONObject(it.toString())) }
        }
        if (meta.has("recordContractVersion")) bag.put("recordContractVersion", meta.get("recordContractVersion"))
        if(meta.has("recordDeclaration")) bag.put("recordDeclaration",meta.getString("recordDeclaration"))
        for (key in arrayOf("ports", "requestedCapabilities", "messages")) {
            meta.optJSONArray(key)?.let { bag.put(key, JSONArray(it.toString())) }
        }
        if (meta.optBoolean("acceptKeyboard", false)) bag.put("acceptKeyboard", true)
        return bag
    }

    internal fun putEnvelopeActionsAndAccept(out: JSONObject, meta: JSONObject) {
        val quick = meta.optJSONArray("quickActions")
        if (quick != null && quick.length() > 0) {
            val actions = JSONArray()
            for (i in 0 until minOf(quick.length(), 8)) {
                val q = quick.optJSONObject(i) ?: continue
                val id = q.optString("id").trim()
                val label = q.optString("label").trim()
                if (id.isEmpty() || label.isEmpty()) continue
                val row = JSONObject().put("name", id).put("title", label)
                val summary = q.optString("description").trim()
                if (summary.isNotEmpty()) row.put("summary", summary)
                actions.put(row)
            }
            if (actions.length() > 0) out.put("actions", actions)
        }
        val shareTypes =
            meta.optJSONObject("acceptShare")?.optJSONArray("mimeTypes")
        val scanPrefixes =
            meta.optJSONObject("acceptScan")?.optJSONArray("prefixes")
        val share = JSONArray()
        if (shareTypes != null) {
            for (i in 0 until minOf(shareTypes.length(), 8)) {
                val s = shareTypes.optString(i).trim()
                if (s.isNotEmpty()) share.put(s)
            }
        }
        val scan = JSONArray()
        if (scanPrefixes != null) {
            for (i in 0 until minOf(scanPrefixes.length(), 8)) {
                val s = scanPrefixes.optString(i).trim()
                if (s.isNotEmpty()) scan.put(s)
            }
        }
        if (share.length() == 0 && scan.length() == 0) return
        val accept = JSONObject()
        if (share.length() > 0) accept.put("share", share)
        if (scan.length() > 0) accept.put("scan", scan)
        out.put("accept", accept)
    }

    internal fun parseJsonObject(raw: String?): JSONObject? {
        if (raw.isNullOrBlank()) return null
        return try {
            val obj = JSONObject(raw)
            if (obj.length() == 0) null else obj
        } catch (_: Exception) {
            null
        }
    }

    internal fun restoreCreatePlan(record: JSONObject, files: Map<String, String>): JSONObject? {
        val stored = record.optJSONObject("createPlan")
        if (stored != null && stored.length() > 0) return JSONObject(stored.toString())
        val latest =
            files.keys
                .mapNotNull { path -> StudioPlanFiles.runEdition(path)?.let { n -> n to (files[path] ?: "") } }
                .maxByOrNull { it.first }
        if (latest == null || latest.second.isBlank()) return null
        return StudioPlanFiles.parseTaskPlan(latest.second, null)
    }

    internal fun restoreAppSpec(record: JSONObject, files: Map<String, String>): JSONObject? {
        val stored = record.optJSONObject("appSpec")
        if (stored != null && stored.length() > 0) return JSONObject(stored.toString())
        val body = files[StudioPlanFiles.SPEC_PATH] ?: return null
        return StudioPlanFiles.parseSpec(body)
    }

    internal fun resolveEntry(lookup: StudioHistoryLookup, entry: String?): String {
        val named = entry?.trim().orEmpty().ifBlank { readMetaField(lookup, "entry") }
        return named.ifBlank { "index.html" }
    }

    internal fun resolvePackageVersion(lookup: StudioHistoryLookup, packageVersion: String?): String? {
        val named = packageVersion?.trim().orEmpty().ifBlank { readMetaField(lookup, "packageVersion") }
        return named.ifBlank { null }
    }

    internal fun schemaChanged(
        previousFiles: Map<String, String>,
        nextFiles: Map<String, String>,
        previousStorage: JSONObject,
    ): Boolean {
        val prev = expectedDataSchema(previousFiles) ?: readStoredSchema(previousStorage)
        val next = expectedDataSchema(nextFiles) ?: prev
        return prev != next
    }

    internal fun snapshot(
        files: Map<String, String>,
        entry: String,
        storage: JSONObject,
        label: String?,
        includeStorage: Boolean,
        now: Long = System.currentTimeMillis(),
        packageVersion: String? = null,
        createPlan: JSONObject? = null,
        appSpec: JSONObject? = null,
    ): JSONObject {
        val filesHash = hashAppFiles(files)
        val dataSchema = expectedDataSchema(files) ?: if (storage.length() > 0) readStoredSchema(storage) else 1
        val id = "v-${now.toString(36)}-${filesHash.take(6)}"
        val filesJson = JSONObject()
        for ((path, body) in files) filesJson.put(path, body)
        val record =
            JSONObject()
                .put("id", id)
                .put("createdAt", now)
                .put("dataSchema", dataSchema)
                .put("filesHash", filesHash)
                .put("hasStorageSnapshot", includeStorage)
                .put("entry", entry.ifBlank { "index.html" })
                .put("files", filesJson)
        val named = label?.trim().orEmpty()
        if (named.isNotEmpty()) record.put("label", named)
        if (!packageVersion.isNullOrBlank()) record.put("packageVersion", packageVersion)
        if (includeStorage) record.put("appStorage", StudioOpenAppStorage.cloneBag(storage))
        if (createPlan != null && createPlan.length() > 0) {
            record.put("createPlan", JSONObject(createPlan.toString()))
        }
        if (appSpec != null && appSpec.length() > 0) {
            record.put("appSpec", JSONObject(appSpec.toString()))
        }
        return record
    }

    internal fun push(lookup: StudioHistoryLookup, record: JSONObject): JSONObject {
        val index = StudioOpenAppStorage.readIndex(lookup)
        val versions = index.optJSONArray("versions") ?: JSONArray()
        val latest = versions.optJSONObject(0)
        if (
            latest != null &&
            latest.optString("filesHash") == record.optString("filesHash") &&
            record.optString("label").isEmpty()
        ) {
            return latest
        }
        StudioOpenAppStorage.writeRecord(lookup, record)
        val nextVersions = JSONArray()
        nextVersions.put(metaOf(record))
        for (i in 0 until versions.length()) {
            val row = versions.optJSONObject(i) ?: continue
            if (row.optString("id") == record.optString("id")) continue
            nextVersions.put(row)
        }
        val pruned = prune(nextVersions)
        for (id in pruned.dropIds) StudioOpenAppStorage.deleteRecord(lookup, id)
        for (id in pruned.stripStorageIds) {
            val existing = StudioOpenAppStorage.readRecord(lookup, id) ?: continue
            existing.remove("appStorage")
            existing.put("hasStorageSnapshot", false)
            StudioOpenAppStorage.writeRecord(lookup, existing)
        }
        StudioOpenAppStorage.writeIndex(lookup, JSONObject().put("versions", pruned.kept))
        return metaOf(record)
    }

    internal data class PruneResult(
        val kept: JSONArray,
        val dropIds: List<String>,
        val stripStorageIds: List<String>,
    )

    internal fun prune(versions: JSONArray): PruneResult {
        val rows = ArrayList<JSONObject>()
        for (i in 0 until versions.length()) {
            val row = versions.optJSONObject(i) ?: continue
            rows.add(JSONObject(row.toString()))
        }
        rows.sortByDescending { it.optLong("createdAt") }
        val dropIds = ArrayList<String>()
        val keptRows = ArrayList<JSONObject>()
        for ((i, row) in rows.withIndex()) {
            if (i < FILE_CAP) keptRows.add(row)
            else dropIds.add(row.optString("id"))
        }
        val strip = ArrayList<String>()
        var storageKept = 0
        for (row in keptRows) {
            if (!row.optBoolean("hasStorageSnapshot")) continue
            storageKept += 1
            if (storageKept > STORAGE_CAP) {
                strip.add(row.optString("id"))
                row.put("hasStorageSnapshot", false)
            }
        }
        val kept = JSONArray()
        for (row in keptRows) kept.put(row)
        return PruneResult(kept, dropIds, strip)
    }

    internal fun metaOf(record: JSONObject): JSONObject {
        val meta =
            JSONObject()
                .put("id", record.optString("id"))
                .put("createdAt", record.optLong("createdAt"))
                .put("dataSchema", record.optInt("dataSchema", 1))
                .put("filesHash", record.optString("filesHash"))
                .put("hasStorageSnapshot", record.optBoolean("hasStorageSnapshot"))
                .put("entry", record.optString("entry").ifBlank { "index.html" })
        val label = record.optString("label").trim()
        if (label.isNotEmpty()) meta.put("label", label)
        val pkg = record.optString("packageVersion").trim()
        if (pkg.isNotEmpty()) meta.put("packageVersion", pkg)
        return meta
    }

    internal fun writeRestorePointSidecar(
        lookup: StudioHistoryLookup,
        files: Map<String, String>,
        entry: String,
        storage: JSONObject,
        now: Long = System.currentTimeMillis(),
    ) {
        val root = StudioAppDisk.appRootDir(lookup.filesDir, lookup.appId) ?: return
        if (files.isEmpty()) return
        val filesJson = JSONObject()
        for ((path, body) in files) filesJson.put(path, body)
        val point =
            JSONObject()
                .put("createdAt", now)
                .put("entry", entry.ifBlank { "index.html" })
                .put("files", filesJson)
                .put("appStorage", StudioOpenAppStorage.cloneBag(storage))
        val current = recordSettings(lookup)
        for (key in recordKeys) if (current.has(key)) point.put(key, current.get(key))
        File(root, "restore-point.json").writeText(point.toString())
        patchAppMeta(lookup, null, null, now)
    }

    internal fun patchAppMeta(
        lookup: StudioHistoryLookup,
        entry: String?,
        packageVersion: String?,
        restorePointAt: Long? = null,
        createPlan: JSONObject? = null,
        appSpec: JSONObject? = null,
        writeDocs: Boolean = false,
        settings: JSONObject? = null,
    ) {
        val root = StudioAppDisk.appRootDir(lookup.filesDir, lookup.appId) ?: return
        val metaFile = File(root, "meta.json")
        if (!metaFile.isFile) return
        try {
            val meta = JSONObject(metaFile.readText())
            if (!entry.isNullOrBlank()) meta.put("entry", entry)
            if (!packageVersion.isNullOrBlank()) meta.put("packageVersion", packageVersion)
            if (restorePointAt != null) meta.put("restorePointAt", restorePointAt)
            if (settings != null) {
                for (key in recordKeys) {
                    if (settings.has(key)) meta.put(key, settings.get(key)) else meta.remove(key)
                }
            }
            if (writeDocs) {
                if (createPlan != null && createPlan.length() > 0) {
                    meta.put("createPlan", JSONObject(createPlan.toString()))
                } else {
                    meta.remove("createPlan")
                }
                if (appSpec != null && appSpec.length() > 0) {
                    meta.put("appSpec", JSONObject(appSpec.toString()))
                } else {
                    meta.remove("appSpec")
                }
            }
            metaFile.writeText(meta.toString())
        } catch (error: Exception) {
            if (settings != null) throw error
            /* keep prior meta */
        }
    }

    internal fun applyToward(
        files: Map<String, String>,
        storage: JSONObject,
        target: Int,
        lookup: StudioHistoryLookup,
        migrator: StorageMigrator?,
    ): JSONObject {
        val from = readStoredSchema(storage)
        if (from == target) {
            val next = StudioOpenAppStorage.cloneBag(storage)
            next.put(DATA_SCHEMA_KEY, target.toString())
            return next
        }
        val runner = migrator ?: lookup.context?.let { ctx -> StorageMigrator { f, s, t -> evalMigrations(ctx, f, s, t) } }
        if (runner == null) {
            throw IllegalStateException(StudioAgentTools.CHROMIUM_TOOL_UNAVAILABLE)
        }
        return runner.apply(files, storage, target)
    }

    @SuppressLint("SetJavaScriptEnabled")
    internal fun evalMigrations(
        context: Context,
        files: Map<String, String>,
        storage: JSONObject,
        target: Int,
    ): JSONObject {
        val from = readStoredSchema(storage)
        val bodies = JSONArray()
        for (path in StudioOpenAppStorage.listMigrationPaths(files)) {
            bodies.put(files[path] ?: "")
        }
        val script =
            """
            (function(){
              try {
                var bodies = $bodies;
                var root = {};
                for (var i = 0; i < bodies.length; i++) {
                  var fn = new Function('globalThis','window', bodies[i] + '\n;return globalThis.APP_MIGRATIONS || window.APP_MIGRATIONS;');
                  fn(root, root);
                }
                var migrations = root.APP_MIGRATIONS || {};
                function StudioOpenAppStorage.cloneBag(s){
                  var o = {};
                  for (var k in s) if (Object.prototype.hasOwnProperty.call(s,k) && typeof s[k] === 'string') o[k] = s[k];
                  return o;
                }
                function runStep(fn, bag, label){
                  var result = fn(StudioOpenAppStorage.cloneBag(bag));
                  if (!result || typeof result !== 'object') throw new Error(label + ' 必须返回键值对象');
                  var out = {};
                  for (var k in result) if (Object.prototype.hasOwnProperty.call(result,k) && typeof result[k] === 'string') out[k] = result[k];
                  return out;
                }
                var from = $from;
                var to = $target;
                var storage = ${storage.toString()};
                if (from === to) {
                  storage['$DATA_SCHEMA_KEY'] = String(to);
                  return JSON.stringify({ok:true,storage:storage});
                }
                if (to > from) {
                  for (var n = from + 1; n <= to; n++) {
                    var pair = migrations[n];
                    if (!pair || typeof pair.up !== 'function') throw new Error('缺少 migrations/' + n + '.js 的 up');
                    storage = runStep(pair.up, storage, 'migrations/' + n + '.js up');
                  }
                } else {
                  for (var n = from; n > to; n--) {
                    var pair = migrations[n];
                    if (!pair || typeof pair.down !== 'function') throw new Error('缺少 migrations/' + n + '.js 的 down，不能退回旧数据格式');
                    storage = runStep(pair.down, storage, 'migrations/' + n + '.js down');
                  }
                }
                storage['$DATA_SCHEMA_KEY'] = String(to);
                return JSON.stringify({ok:true,storage:storage});
              } catch (e) {
                return JSON.stringify({ok:false,error:String(e && e.message ? e.message : e)});
              }
            })()
            """.trimIndent()
        val raw = evalJavascript(context, script)
        val parsed = JSONObject(raw)
        if (!parsed.optBoolean("ok")) {
            throw IllegalStateException(parsed.optString("error").ifBlank { "迁移失败" })
        }
        val bag = parsed.optJSONObject("storage") ?: throw IllegalStateException("迁移失败")
        return StudioOpenAppStorage.cloneBag(bag)
    }

    @SuppressLint("SetJavaScriptEnabled")
    internal fun evalJavascript(context: Context, script: String): String {
        val latch = CountDownLatch(1)
        val out = AtomicReference<String?>()
        val err = AtomicReference<String?>()
        val webRef = AtomicReference<WebView?>(null)
        val destroyed = AtomicBoolean(false)
        val main = Handler(Looper.getMainLooper())
        fun destroyOnce() {
            if (!destroyed.compareAndSet(false, true)) return
            val w = webRef.getAndSet(null) ?: return
            try {
                w.destroy()
            } catch (_: Throwable) {
            }
        }
        main.post {
            try {
                val web = WebView(context.applicationContext)
                webRef.set(web)
                web.settings.javaScriptEnabled = true
                web.webViewClient =
                    object : WebViewClient() {
                        override fun onPageFinished(view: WebView?, url: String?) {
                            web.evaluateJavascript(script) { raw ->
                                out.set(StudioInteractOutcome.unquoteEvaluate(raw) ?: raw)
                                destroyOnce()
                                latch.countDown()
                            }
                        }

                        override fun onRenderProcessGone(
                            view: WebView?,
                            detail: RenderProcessGoneDetail?,
                        ): Boolean {
                            val didCrash =
                                if (Build.VERSION.SDK_INT >= 26) detail?.didCrash() == true else true
                            NativeCrashLog.write(
                                context.applicationContext,
                                kind = "webview_renderer",
                                message =
                                    if (didCrash) {
                                        "Migration WebView renderer crashed"
                                    } else {
                                        "Migration WebView renderer killed"
                                    },
                                extra =
                                    JSONObject()
                                        .put("didCrash", didCrash)
                                        .put("surface", "studio_app_versions"),
                            )
                            err.set("WebView 渲染进程已退出")
                            destroyOnce()
                            latch.countDown()
                            return true
                        }
                    }
                web.loadDataWithBaseURL(
                    "https://sepzok.local/migrate",
                    "<!doctype html><html><body></body></html>",
                    "text/html",
                    "utf-8",
                    null,
                )
            } catch (e: Throwable) {
                err.set(e.message ?: e.javaClass.simpleName)
                destroyOnce()
                latch.countDown()
            }
        }
        try {
            latch.await(5, TimeUnit.SECONDS)
        } finally {
            main.post { destroyOnce() }
        }
        val error = err.get()
        if (!error.isNullOrBlank()) throw IllegalStateException(error)
        val body = out.get()?.trim().orEmpty()
        if (body.isEmpty()) throw IllegalStateException(StudioAgentTools.CHROMIUM_TOOL_UNAVAILABLE)
        return body
    }

    internal fun readStorage(lookup: StudioHistoryLookup): JSONObject {
        val file = StudioOpenAppStorage.storageFile(lookup) ?: return JSONObject()
        if (!file.isFile) return JSONObject()
        return try {
            val raw = JSONObject(file.readText())
            StudioOpenAppStorage.cloneBag(raw)
        } catch (_: Exception) {
            JSONObject()
        }
    }

    internal fun writeStorage(lookup: StudioHistoryLookup, storage: JSONObject) {
        val file = StudioOpenAppStorage.storageFile(lookup) ?: return
        file.parentFile?.mkdirs()
        val bag = StudioOpenAppStorage.cloneBag(storage)
        file.writeText(bag.toString())
        StudioOpenAppStorage.persistOpenAppStorageRecords(lookup, bag)
    }

}
