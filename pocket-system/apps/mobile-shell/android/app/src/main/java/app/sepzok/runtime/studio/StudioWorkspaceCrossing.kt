package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject

/** Unique exits: workspace → index / dirty patch JSON. Do not stringify files maps. */
object StudioWorkspaceCrossing {
    const val EXTERNAL_BIN_STUB_HEAD = "/* sepzap-external-bin:"

    data class IndexEntry(val path: String, val chars: Int)

    fun isExternalBinStub(body: String): Boolean = body.startsWith(EXTERNAL_BIN_STUB_HEAD)

    fun isDataUrlBody(body: String): Boolean = body.startsWith("data:")

    fun externalBinStub(path: String, chars: Int): String =
        "$EXTERNAL_BIN_STUB_HEAD $path chars=$chars */"

    fun crossingBody(path: String, body: String): String {
        if (isExternalBinStub(body)) return body
        if (isDataUrlBody(body)) return externalBinStub(path, body.length)
        return body
    }

    fun workspaceIndex(files: Map<String, String>): JSONObject {
        val arr = JSONArray()
        for (path in files.keys.sorted()) {
            arr.put(
                JSONObject()
                    .put("path", path)
                    .put("chars", files[path]?.length ?: 0),
            )
        }
        return JSONObject().put("files", arr)
    }

    fun workspaceDirtyPatch(
        files: Map<String, String>,
        dirtyPaths: Iterable<String>,
        deletedPaths: Iterable<String> = emptyList(),
    ): JSONObject {
        val dirty = JSONArray()
        val chars = JSONObject()
        for (path in dirtyPaths.toSet().sorted()) {
            if (!files.containsKey(path)) continue
            dirty.put(path)
            chars.put(path, files[path]?.length ?: 0)
        }
        val deleted = JSONArray()
        for (path in deletedPaths.toSet().sorted()) deleted.put(path)
        return JSONObject()
            .put("dirtyPaths", dirty)
            .put("deletedPaths", deleted)
            .put("chars", chars)
    }

    fun parseIndex(raw: JSONArray?): List<IndexEntry> {
        if (raw == null) return emptyList()
        val out = ArrayList<IndexEntry>(raw.length())
        for (i in 0 until raw.length()) {
            val row = raw.optJSONObject(i) ?: continue
            val path = row.optString("path").trim()
            if (path.isEmpty()) continue
            out.add(IndexEntry(path, row.optInt("chars", 0).coerceAtLeast(0)))
        }
        return out
    }

    fun parseIndexObject(raw: JSONObject?): List<IndexEntry> {
        if (raw == null) return emptyList()
        return parseIndex(raw.optJSONArray("files"))
    }
}
