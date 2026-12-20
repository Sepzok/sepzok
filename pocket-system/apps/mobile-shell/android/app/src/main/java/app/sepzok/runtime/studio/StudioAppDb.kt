package app.sepzok.runtime.studio

import android.content.Context
import app.sepzok.runtime.store.DurableDataRoot
import java.io.File
import org.json.JSONArray
import org.json.JSONObject

/** Light-app object store migrations. Keep in sync with appDbTools.ts / appDbMigrate.ts. */
object StudioAppDb {
    const val DB_SCHEMA_FILE = "db-schema.json"
    const val DB_MIGRATIONS_DIR = "db-migrations/"
    const val APP_DB_MIGRATIONS_GLOBAL = "APP_DB_MIGRATIONS"
    private const val DB_META_FILE = "meta.json"
    private const val COLLECTION_NAME_RE = "^[a-z][a-z0-9_]{0,63}$"
    private val DB_FIELD_TYPES =
        setOf("string", "number", "boolean", "json", "blobRef")

    fun interface DbMigrator {
        fun apply(
            files: Map<String, String>,
            snapshot: JSONObject,
            from: Int,
            to: Int,
        ): JSONObject
    }

    fun runMigration(
        lookup: StudioHistoryLookup,
        workspace: StudioWorkspace,
        toRaw: Int?,
        migrator: DbMigrator? = null,
    ): String {
        val files = workspace.allFiles()
        if (parseDbSchemaManifest(files[DB_SCHEMA_FILE]) == null) {
            return "工作区没有 db-schema.json，未改对象库"
        }
        val expected = expectedDbSchema(files)
        val target =
            when {
                toRaw != null && toRaw >= 1 -> toRaw
                else -> expected
            }
        if (target == null) {
            return "工作区未声明对象库格式，未改对象库"
        }
        if (!storeRootReady(lookup)) {
            throw IllegalStateException("本机对象库不可用")
        }
        val from = readSchemaVersion(lookup)
        require(target==expected && target>=from) { "请先选择与目标版本匹配的应用文件" }
        if (from == target) {
            return "对象库已是格式 $target，未改"
        }
        val snapshot = loadSnapshot(lookup, files)
        val next = applyToward(files, snapshot, from, target, lookup, migrator)
        next.getJSONObject("collections")
        return "试运行通过，未改正式数据。对象库从格式 $from 升级到 $target"
    }

    internal fun parseDbSchemaManifest(raw: String?): JSONObject? {
        if (raw.isNullOrBlank()) return null
        return try {
            val parsed = JSONObject(raw)
            val version = parsed.optInt("version", 0)
            if (version < 1) return null
            val collections = parsed.optJSONObject("collections") ?: return null
            val keys = collections.keys()
            while (keys.hasNext()) {
                val name = keys.next()
                if (!name.matches(Regex(COLLECTION_NAME_RE))) return null
                val def = collections.optJSONObject(name) ?: return null
                val fields = def.optJSONObject("fields") ?: return null
                val fieldKeys = fields.keys()
                while (fieldKeys.hasNext()) {
                    val fieldName = fieldKeys.next()
                    val fieldDef = fields.optJSONObject(fieldName) ?: return null
                    val type = fieldDef.optString("type")
                    if (type !in DB_FIELD_TYPES) return null
                }
            }
            parsed
        } catch (_: Exception) {
            null
        }
    }

    internal fun expectedDbSchema(files: Map<String, String>): Int? {
        parseDbSchemaManifest(files[DB_SCHEMA_FILE])?.optInt("version")?.let {
            if (it >= 1) return it
        }
        val nums = listDbMigrationNumbers(files)
        if (nums.isEmpty()) return null
        return nums.maxOrNull()
    }

    internal fun listDbMigrationPaths(files: Map<String, String>): List<String> {
        return files.keys
            .filter { path ->
                val n = path.replace('\\', '/')
                n.startsWith(DB_MIGRATIONS_DIR) && dbMigrationNumber(n) != null
            }
            .sortedBy { dbMigrationNumber(it) ?: 0 }
    }

    internal fun listDbMigrationNumbers(files: Map<String, String>): List<Int> {
        return listDbMigrationPaths(files).mapNotNull { dbMigrationNumber(it) }
    }

    internal fun dbMigrationNumber(path: String): Int? {
        val name = path.replace('\\', '/').substringAfterLast('/')
        val match = Regex("^(\\d+)\\.js$", RegexOption.IGNORE_CASE).matchEntire(name) ?: return null
        val n = match.groupValues[1].toIntOrNull() ?: return null
        return if (n >= 2) n else null
    }

    private fun storeRootReady(lookup: StudioHistoryLookup): Boolean = appDbDir(lookup) != null

    private fun appDbDir(lookup: StudioHistoryLookup): File? {
        val id = lookup.appId.trim()
        if (id.isEmpty() || id.contains("..") || id.contains('/') || id.contains('\\')) {
            return null
        }
        val durable = DurableDataRoot.resolveAndMigrate(lookup.filesDir)
        val config = File(durable, "workspace.json")
        if (!config.exists()) return File(durable,"apps/$id/db")
        val applied = JSONObject(config.readText()).getString("applied")
        require(applied == "anonymous" || (applied.matches(Regex("cloud_[a-zA-Z0-9._-]+")) && !applied.contains("..")))
        return File(durable, "workspaces/$applied/apps/$id/db")
    }

    internal fun readSchemaVersion(lookup: StudioHistoryLookup): Int {
        val meta = appDbDir(lookup)?.let { File(it, DB_META_FILE) } ?: return 1
        if (!meta.isFile) return 1
        return JSONObject(meta.readText()).getInt("schemaVersion").also { require(it>=1) }
    }

    private fun readObject(dir:File, ref:JSONObject):String {
        val name=ref.getString("file")
        require(name.matches(Regex("[a-f0-9-]{36}")))
        val bytes=File(dir,"objects/$name").readBytes()
        val digest=java.security.MessageDigest.getInstance("SHA-256").digest(bytes)
            .joinToString("") { "%02x".format(it) }
        require(digest==ref.getString("hash")) { "应用记录不完整" }
        return String(bytes,Charsets.UTF_8)
    }

    internal fun decodeCollection(name: String, raw: String, read: (String) -> String): JSONArray {
        if (!raw.trimStart().startsWith("{")) return JSONArray(raw)
        require(name == "records" || name == "sz_tables")
        val layout = JSONObject(raw)
        require(layout.getString("layout") == "records-v2")
        val entries = layout.getJSONArray("entries")
        val seen = mutableSetOf<String>()
        val rows = JSONArray()
        for (i in 0 until entries.length()) {
            val id = entries.getJSONObject(i).getString("id")
            require(id.matches(Regex("[a-zA-Z0-9_-]{1,128}")) && seen.add(id))
            val row = JSONObject(read("db/pages/$name/$id"))
            require(row.getString("id") == id)
            rows.put(row)
        }
        return rows
    }

    internal fun loadSnapshot(lookup: StudioHistoryLookup, files: Map<String, String>): JSONObject {
        val schema = parseDbSchemaManifest(files[DB_SCHEMA_FILE])
        val collections = JSONObject()
        val names = linkedSetOf<String>()
        if (schema != null) {
            val cols = schema.optJSONObject("collections") ?: JSONObject()
            val keys = cols.keys()
            while (keys.hasNext()) names.add(keys.next())
        }
        val dir = requireNotNull(appDbDir(lookup))
        val meta = File(dir, DB_META_FILE)
        val head = if(meta.isFile) JSONObject(meta.readText()) else JSONObject()
        val index = if(head.has("layoutVersion")) {
            require(head.getInt("layoutVersion")==1)
            JSONObject(readObject(dir,head.getJSONObject("index")))
        } else null
        val entries = if (index!=null) index.keys().asSequence().filter { it.startsWith("db/collections/") }
            .map { it.removePrefix("db/collections/") }.toList()
            else File(dir,"collections").list()?.toList().orEmpty()
        entries.filter { it.endsWith(".json") }.forEach { names.add(it.removeSuffix(".json")) }
        for(name in names.sorted()) {
            require(name.matches(Regex(COLLECTION_NAME_RE)))
            val path="db/collections/$name.json"
            val legacy=File(dir,"collections/$name.json")
            val rows = when {
                index!=null && index.has(path) -> decodeCollection(name, readObject(dir,index.getJSONObject(path))) { key ->
                    readObject(dir,index.getJSONObject(key))
                }
                index==null && legacy.isFile -> JSONArray(legacy.readText())
                else -> JSONArray()
            }
            for (i in 0 until rows.length()) require(rows.getJSONObject(i).getString("id").isNotBlank())
            collections.put(name,rows)
        }
        return JSONObject().put("collections", collections)
    }

    // Match recordTransaction.additive on normalized field definitions.
    internal fun compatibleUpgrade(before: JSONObject?, after: JSONObject?): Boolean {
        val old = before?.optJSONObject("collections") ?: return false
        val next = after?.optJSONObject("collections") ?: return false
        // JSONObject.optBoolean coerces strings differently from Boolean() in the Web parser.
        fun JSONObject.flag(key: String) = when (val value = opt(key)) {
            null, JSONObject.NULL -> false
            is Boolean -> value
            is String -> value.isNotEmpty()
            is Number -> value.toDouble() != 0.0
            else -> true
        }
        fun equalValue(a: Any?, b: Any?): Boolean = when {
            a is JSONObject && b is JSONObject ->
                a.length() == b.length() && a.keys().asSequence().all { b.has(it) && equalValue(a.get(it), b.get(it)) }
            a is JSONArray && b is JSONArray ->
                a.length() == b.length() && (0 until a.length()).all { equalValue(a.get(it), b.get(it)) }
            a is Number && b is Number -> a.toDouble() == b.toDouble()
            else -> a == b
        }
        for (name in old.keys()) {
            val prev = old.getJSONObject(name)
            val col = next.optJSONObject(name) ?: return false
            if (prev.flag("allowClientId") != col.flag("allowClientId")) return false
            val fields = prev.getJSONObject("fields")
            val updated = col.getJSONObject("fields")
            for (key in fields.keys()) {
                val a = fields.getJSONObject(key)
                val b = updated.optJSONObject(key) ?: return false
                if (a.getString("type") != b.getString("type") || a.flag("required") != b.flag("required") ||
                    a.has("default") != b.has("default") || !equalValue(a.opt("default"), b.opt("default"))) return false
            }
            for (key in updated.keys()) if (!fields.has(key) && updated.getJSONObject(key).flag("required")) return false
        }
        return true
    }

    private fun applyToward(
        files: Map<String, String>,
        snapshot: JSONObject,
        from: Int,
        target: Int,
        lookup: StudioHistoryLookup,
        migrator: DbMigrator?,
    ): JSONObject {
        if (from == target) return JSONObject(snapshot.toString())
        val meta = File(requireNotNull(appDbDir(lookup)), DB_META_FILE)
        val before = if (meta.isFile) JSONObject(meta.readText()).optJSONObject("schema") else null
        val compatible = target > from && compatibleUpgrade(before, parseDbSchemaManifest(files[DB_SCHEMA_FILE]))
        if (compatible && listDbMigrationNumbers(files).none { it > from && it <= target }) return snapshot
        val runner =
            migrator
                ?: lookup.context?.let { ctx ->
                    DbMigrator { f, s, liveFrom, liveTo ->
                        evalDbMigrations(ctx, f, s, liveFrom, liveTo, compatible)
                    }
                }
        if (runner == null) {
            throw IllegalStateException(StudioAgentTools.CHROMIUM_TOOL_UNAVAILABLE)
        }
        return runner.apply(files, snapshot, from, target)
    }

    internal fun evalDbMigrations(
        context: Context,
        files: Map<String, String>,
        snapshot: JSONObject,
        from: Int,
        target: Int,
        compatible: Boolean = false,
    ): JSONObject {
        val bodies = JSONArray()
        for (path in listDbMigrationPaths(files)) {
            bodies.put(files[path] ?: "")
        }
        val script =
            """
            (function(){
              try {
                var bodies = $bodies;
                var root = {};
                for (var i = 0; i < bodies.length; i++) {
                  var fn = new Function('globalThis','window', bodies[i] + '\n;return globalThis.$APP_DB_MIGRATIONS_GLOBAL || window.$APP_DB_MIGRATIONS_GLOBAL;');
                  fn(root, root);
                }
                var migrations = root.$APP_DB_MIGRATIONS_GLOBAL || {};
                function cloneSnap(s){
                  var cols = {};
                  var src = s && s.collections ? s.collections : {};
                  for (var k in src) {
                    if (!Object.prototype.hasOwnProperty.call(src, k)) continue;
                    var rows = src[k];
                    cols[k] = Array.isArray(rows) ? JSON.parse(JSON.stringify(rows)) : [];
                  }
                  return { collections: cols };
                }
                function runStep(fn, snap, label){
                  var result = fn(cloneSnap(snap));
                  if (!result || typeof result !== 'object' || !result.collections) {
                    throw new Error(label + ' 必须返回带 collections 的快照');
                  }
                  var cols = {};
                  for (var name in result.collections) {
                    if (!Object.prototype.hasOwnProperty.call(result.collections, name)) continue;
                    var rows = result.collections[name];
                    if (!Array.isArray(rows)) throw new Error(label + ' 的 collections.' + name + ' 须为数组');
                    cols[name] = JSON.parse(JSON.stringify(rows));
                  }
                  return { collections: cols };
                }
                var from = $from;
                var to = $target;
                var snap = ${snapshot.toString()};
                if (from === to) return JSON.stringify({ok:true,snapshot:snap});
                if (to > from) {
                  for (var n = from + 1; n <= to; n++) {
                    var pair = migrations[n];
                    if (!pair && $compatible) continue;
                    if (!pair || typeof pair.up !== 'function') throw new Error('缺少 db-migrations/' + n + '.js 的 up');
                    snap = runStep(pair.up, snap, 'db-migrations/' + n + '.js up');
                  }
                } else {
                  for (var n = from; n > to; n--) {
                    var pair = migrations[n];
                    if (!pair || typeof pair.down !== 'function') {
                      throw new Error('缺少 db-migrations/' + n + '.js 的 down，不能退回旧对象库格式');
                    }
                    snap = runStep(pair.down, snap, 'db-migrations/' + n + '.js down');
                  }
                }
                return JSON.stringify({ok:true,snapshot:snap});
              } catch (e) {
                return JSON.stringify({ok:false,error:String(e && e.message ? e.message : e)});
              }
            })()
            """.trimIndent()
        val raw = StudioAppVersions.evalJavascript(context, script)
        val parsed = JSONObject(raw)
        if (!parsed.optBoolean("ok")) {
            throw IllegalStateException(parsed.optString("error").ifBlank { "对象库迁移失败" })
        }
        val out = parsed.optJSONObject("snapshot") ?: throw IllegalStateException("对象库迁移失败")
        return JSONObject(out.toString())
    }
}