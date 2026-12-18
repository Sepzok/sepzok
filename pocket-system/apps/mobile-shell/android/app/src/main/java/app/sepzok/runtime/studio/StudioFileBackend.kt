package app.sepzok.runtime.studio

import android.content.Context
import java.io.File

interface StudioFileBackend {
    fun read(path: String): String?

    fun exists(path: String): Boolean = read(path) != null

    fun write(path: String, body: String)

    fun delete(path: String)

    fun list(): List<StudioWorkspaceCrossing.IndexEntry>

    fun refresh() {}
}

class MemoryFileBackend(
    private val map: MutableMap<String, String>,
) : StudioFileBackend {
    override fun read(path: String): String? = map[path]

    override fun exists(path: String): Boolean = map.containsKey(path)

    override fun write(path: String, body: String) {
        map[path] = body
    }

    override fun delete(path: String) {
        map.remove(path)
    }

    override fun list(): List<StudioWorkspaceCrossing.IndexEntry> =
        map.entries
            .sortedBy { it.key }
            .map { StudioWorkspaceCrossing.IndexEntry(it.key, it.value.length) }
}

class DiskFileBackend(
    private val context: Context,
    private val appId: String,
) : StudioFileBackend {
    private val index = LinkedHashMap<String, Int>()

    init {
        refreshFromDisk()
    }

    override fun read(path: String): String? {
        val body = StudioAppDisk.readFile(context, appId, path) ?: return null
        index[path] = body.length
        return body
    }

    override fun exists(path: String): Boolean {
        val filesDir = context.applicationContext.filesDir
        StudioAppDisk.migrateLegacyAppFiles(filesDir, appId)
        val dir = StudioAppDisk.appFilesDir(context, appId) ?: return false
        val file = StudioAppDisk.safeFile(dir, path) ?: return false
        return file.isFile
    }

    override fun write(path: String, body: String) {
        StudioAppDisk.writeFile(context, appId, path, body)
        index[path] = body.length
    }

    override fun delete(path: String) {
        StudioAppDisk.deleteFile(context, appId, path)
        index.remove(path)
    }

    override fun list(): List<StudioWorkspaceCrossing.IndexEntry> =
        index.entries
            .sortedBy { it.key }
            .map { StudioWorkspaceCrossing.IndexEntry(it.key, it.value) }

    override fun refresh() {
        index.clear()
        refreshFromDisk()
    }

    private fun refreshFromDisk() {
        val dir = StudioAppDisk.appFilesDir(context, appId) ?: return
        walk(dir, "")
    }

    private fun walk(dir: File, prefix: String) {
        val children = dir.listFiles() ?: return
        for (child in children) {
            val rel = if (prefix.isEmpty()) child.name else "$prefix/${child.name}"
            if (child.isDirectory) {
                walk(child, rel)
            } else if (child.isFile) {
                index.putIfAbsent(rel, child.length().toInt().coerceAtLeast(0))
            }
        }
    }
}
