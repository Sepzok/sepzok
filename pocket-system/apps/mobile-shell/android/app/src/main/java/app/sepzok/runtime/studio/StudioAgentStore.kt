package app.sepzok.runtime.studio

import android.content.Context
import org.json.JSONObject
import java.io.File

/** Persist workspace snapshots under app-private files. */
class StudioAgentStore(appContext: Context) {
    private val root = File(appContext.filesDir, "studio-agent-runs").also { it.mkdirs() }

    fun dirFor(runId: String): File = File(root, runId).also { it.mkdirs() }

    fun eventsFile(runId: String): File = File(dirFor(runId), "events.jsonl")

    fun deleteAllEventLogs() {
        val dirs = root.listFiles() ?: return
        for (dir in dirs) {
            if (!dir.isDirectory) continue
            File(dir, "events.jsonl").delete()
        }
    }

    private fun filesDir(runId: String): File = File(dirFor(runId), "files").also { it.mkdirs() }

    private fun safeFile(filesDir: File, path: String): File? {
        if (path.isBlank() || path.contains("..")) return null
        val dest = File(filesDir, path).canonicalFile
        val rootPath = filesDir.canonicalPath
        if (!dest.path.startsWith(rootPath)) return null
        return dest
    }

    private fun relPath(filesDir: File, file: File): String {
        val rootPath = filesDir.canonicalPath
        val full = file.canonicalPath
        if (!full.startsWith(rootPath)) return ""
        return full.removePrefix(rootPath).trimStart('/', '\\').replace('\\', '/')
    }

    fun writeDirty(
        runId: String,
        files: Map<String, String>,
        deleted: List<String>,
        meta: JSONObject,
    ) {
        File(dirFor(runId), "meta.json").writeText(meta.toString())
        val dir = filesDir(runId)
        for ((path, body) in files) {
            val dest = safeFile(dir, path) ?: continue
            dest.parentFile?.mkdirs()
            dest.writeText(body)
        }
        for (path in deleted) {
            safeFile(dir, path)?.delete()
        }
    }

    fun writeSnapshot(
        runId: String,
        files: Map<String, String>,
        meta: JSONObject,
    ) {
        File(dirFor(runId), "meta.json").writeText(meta.toString())
        val dir = filesDir(runId)
        val keep = mutableSetOf<String>()
        for ((path, body) in files) {
            val dest = safeFile(dir, path) ?: continue
            dest.parentFile?.mkdirs()
            dest.writeText(body)
            keep.add(relPath(dir, dest))
        }
        dir.walkBottomUp().filter { it.isFile }.forEach { file ->
            val rel = relPath(dir, file)
            if (rel.isNotEmpty() && rel !in keep) file.delete()
        }
        File(dirFor(runId), "files.json").delete()
    }

    fun readFiles(runId: String): Map<String, String> {
        val dir = File(dirFor(runId), "files")
        if (dir.isDirectory) {
            val out = LinkedHashMap<String, String>()
            dir.walkTopDown().filter { it.isFile }.forEach { file ->
                val rel = relPath(dir, file)
                if (rel.isNotEmpty()) out[rel] = file.readText()
            }
            if (out.isNotEmpty()) return out
        }
        val legacy = File(dirFor(runId), "files.json")
        if (!legacy.isFile) return emptyMap()
        return jsonStringMap(JSONObject(legacy.readText()))
    }

    fun readMeta(runId: String): JSONObject {
        val file = File(dirFor(runId), "meta.json")
        if (!file.isFile) return JSONObject()
        return JSONObject(file.readText())
    }
}
