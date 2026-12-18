package app.sepzok.runtime.studio

/**
 * ART hot table: only recently read/written bodies stay in [hot].
 * Cold files stay on [backend] (disk). Tests without a backend keep everything in [hot].
 */
class StudioWorkingSet(
    private val hot: MutableMap<String, String>,
    var backend: StudioFileBackend? = null,
) {
    private val dirty = LinkedHashSet<String>()
    private val deleted = LinkedHashSet<String>()

    fun file(path: String, markHot: Boolean = false): String? {
        hot[path]?.let { return it }
        val body = backend?.read(path) ?: return null
        if (markHot) hot[path] = body
        return body
    }

    fun put(path: String, body: String) {
        hot[path] = body
        backend?.write(path, body)
        dirty.add(path)
        deleted.remove(path)
    }

    fun remove(path: String) {
        hot.remove(path)
        backend?.delete(path)
        dirty.remove(path)
        deleted.add(path)
    }

    fun contains(path: String): Boolean {
        if (hot.containsKey(path)) return true
        return backend?.exists(path) == true
    }

    fun allPaths(): Set<String> {
        val out = LinkedHashSet<String>()
        val disk = backend
        disk?.list()?.forEach {
            if (hot.containsKey(it.path) || disk.exists(it.path)) out.add(it.path)
        }
        out.addAll(hot.keys)
        return out
    }

    fun index(): List<StudioWorkspaceCrossing.IndexEntry> {
        val chars = LinkedHashMap<String, Int>()
        val disk = backend
        disk?.list()?.forEach { chars[it.path] = it.chars }
        for ((path, body) in hot) chars[path] = body.length
        return chars.entries
            .filter { hot.containsKey(it.key) || disk == null || disk.exists(it.key) }
            .sortedBy { it.key }
            .map { StudioWorkspaceCrossing.IndexEntry(it.key, it.value) }
    }

    fun evictCold(keep: Set<String>) {
        if (backend == null) return
        val drop = hot.keys.filter { it !in keep }
        for (path in drop) hot.remove(path)
    }

    fun hasAny(): Boolean = hot.isNotEmpty() || backend?.list()?.isNotEmpty() == true

    /**
     * Full workspace view (disk cold files + hot overrides) without polluting [hot].
     */
    fun allFiles(): Map<String, String> {
        val disk = backend ?: return HashMap(hot)
        val out = LinkedHashMap<String, String>()
        for (entry in disk.list()) {
            val hotBody = hot[entry.path]
            if (hotBody != null) {
                out[entry.path] = hotBody
            } else {
                val body = disk.read(entry.path)
                if (body != null) out[entry.path] = body
            }
        }
        for ((path, body) in hot) out[path] = body
        return out
    }

    fun replaceAll(next: Map<String, String>) {
        hot.clear()
        hot.putAll(next)
        dirty.clear()
        deleted.clear()
        backend?.refresh()
    }

    fun hotSnapshot(): Map<String, String> = HashMap(hot)

    fun hotMap(): MutableMap<String, String> = hot

    fun takeDirty(): StudioAgentTools.DirtyPatch {
        val files = LinkedHashMap<String, String>()
        for (path in dirty) {
            val body = hot[path] ?: backend?.read(path) ?: continue
            files[path] = body
        }
        val removed = deleted.toList()
        dirty.clear()
        deleted.clear()
        return StudioAgentTools.DirtyPatch(
            files = files.takeIf { it.isNotEmpty() },
            deletedPaths = removed.takeIf { it.isNotEmpty() },
        )
    }
}
