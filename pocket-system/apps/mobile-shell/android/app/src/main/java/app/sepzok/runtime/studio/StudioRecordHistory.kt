package app.sepzok.runtime.studio

import java.io.File
import org.json.JSONArray
import org.json.JSONObject

internal fun checkRecordHistory(lookup: StudioHistoryLookup, files: Map<String, String>) {
    val root = StudioAppDisk.appRootDir(lookup.filesDir, lookup.appId) ?: return
    val file = File(root, "db/meta.json")
    if (!file.exists()) return
    val head = JSONObject(file.readText())
    if (head.has("initializing") && !head.has("layoutVersion") && !head.has("index")) return
    val schema = files[StudioAppDb.DB_SCHEMA_FILE]?.let { JSONObject(it) }
    val message = "这个版本无法读取现有记录，请从完整备份恢复"
    require(schema != null && schema.getInt("version") == head.getInt("schemaVersion")) { message }
    val live = head.optJSONObject("schema") ?: return
    fun equal(a: Any?, b: Any?): Boolean = when {
        a is JSONObject && b is JSONObject -> a.length() == b.length() &&
            a.keys().asSequence().all { key -> b.has(key) && equal(a.get(key), b.get(key)) }
        a is JSONArray && b is JSONArray -> a.length() == b.length() &&
            (0 until a.length()).all { index -> equal(a.get(index), b.get(index)) }
        a is Number && b is Number -> a.toDouble() == b.toDouble()
        else -> a == b
    }
    val collections = schema.getJSONObject("collections")
    val normalized = JSONObject()
    for (name in collections.keys()) {
        val def = collections.getJSONObject(name)
        val fields = def.getJSONObject("fields")
        val selected = JSONObject()
        for (key in fields.keys()) {
            val field = fields.getJSONObject(key)
            val minimal = JSONObject().put("type", field.getString("type"))
            if (field.optBoolean("required")) minimal.put("required", true)
            if (field.has("default")) minimal.put("default", field.get("default"))
            selected.put(key, minimal)
        }
        val model = JSONObject().put("fields", selected)
        if (def.optBoolean("allowClientId")) model.put("allowClientId", true)
        normalized.put(name, model)
    }
    require(equal(live.getJSONObject("collections"), normalized)) { message }
}
