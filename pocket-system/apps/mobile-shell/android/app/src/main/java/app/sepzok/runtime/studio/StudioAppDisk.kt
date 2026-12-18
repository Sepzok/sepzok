package app.sepzok.runtime.studio

import android.content.Context
import app.sepzok.runtime.store.DurableDataRoot
import java.io.File
import org.json.JSONObject

/**
 * Light-app files on the durable tree the host actually reads:
 * filesDir/sepzok-data/workspaces/{applied}/apps/{id}/files.
 *
 * Unpartitioned layout under sepzok-data/apps is folded into the
 * applied workspace. Prior identity leaves are not read.
 */
object StudioAppDisk {
    const val ANONYMOUS_WORKSPACE_ID = "anonymous"
    const val EMPTY_STARTER_ATTR = "data-pocket-empty-starter"

    private val WORKSPACE_ID_OK = Regex("^[a-zA-Z0-9._-]+$")

    fun appliedWorkspaceId(filesDir: File): String {
        val root = DurableDataRoot.resolveAndMigrate(filesDir)
        val meta = File(root, "workspace.json")
        if (!meta.isFile) return ANONYMOUS_WORKSPACE_ID
        return try {
            val raw = JSONObject(meta.readText()).optString("applied").trim()
            if (isWorkspaceId(raw)) raw else ANONYMOUS_WORKSPACE_ID
        } catch (_: Throwable) {
            ANONYMOUS_WORKSPACE_ID
        }
    }

    fun isWorkspaceId(id: String): Boolean {
        if (id == ANONYMOUS_WORKSPACE_ID) return true
        if (!id.startsWith("cloud_")) return false
        val rest = id.removePrefix("cloud_")
        return rest.isNotEmpty() && WORKSPACE_ID_OK.matches(rest) && !rest.contains("..")
    }

    fun workspaceAppFilesDir(filesDir: File, appId: String): File? {
        val id = sanitizeAppId(appId) ?: return null
        val workspace = appliedWorkspaceId(filesDir)
        val root = DurableDataRoot.resolveAndMigrate(filesDir)
        return File(root, "workspaces/$workspace/apps/$id/files")
    }

    fun legacyAppFilesDirs(filesDir: File, appId: String): List<File> {
        val id = sanitizeAppId(appId) ?: return emptyList()
        val leaves = listOf(DurableDataRoot.NEXT) + DurableDataRoot.LEFTOVERS
        return leaves.map { File(filesDir, "$it/apps/$id/files") }
    }

    fun appFilesDir(filesDir: File, appId: String): File? = workspaceAppFilesDir(filesDir, appId)

    fun appFilesDir(context: Context, appId: String): File? =
        appFilesDir(context.applicationContext.filesDir, appId)

    fun appRootDir(filesDir: File, appId: String): File? =
        workspaceAppFilesDir(filesDir, appId)?.parentFile

    fun readAllAppFiles(filesDir: File, appId: String): Map<String, String> {
        migrateLegacyAppFiles(filesDir, appId)
        val dir = appFilesDir(filesDir, appId) ?: return emptyMap()
        if (!dir.isDirectory) return emptyMap()
        val out = LinkedHashMap<String, String>()
        collectTextFiles(dir, dir, out)
        return out
    }

    fun writeAllAppFiles(filesDir: File, appId: String, files: Map<String, String>) {
        migrateLegacyAppFiles(filesDir, appId)
        val dir = appFilesDir(filesDir, appId) ?: return
        val keep = HashSet<String>()
        for ((path, body) in files) {
            if (writeFile(filesDir, appId, path, body)) keep.add(path.replace('\\', '/'))
        }
        val existing = LinkedHashMap<String, String>()
        if (dir.isDirectory) collectTextFiles(dir, dir, existing)
        for (path in existing.keys) {
            if (path !in keep) deleteFile(filesDir, appId, path)
        }
    }

    fun appChatFile(filesDir: File, appId: String): File? {
        val id = sanitizeAppId(appId) ?: return null
        val workspace = appliedWorkspaceId(filesDir)
        val root = DurableDataRoot.resolveAndMigrate(filesDir)
        return File(root, "workspaces/$workspace/apps/$id/chat.jsonl")
    }

    fun harnessSessionsDir(filesDir: File): File {
        val workspace = appliedWorkspaceId(filesDir)
        val root = DurableDataRoot.resolveAndMigrate(filesDir)
        return File(root, "workspaces/$workspace/harness/sessions")
    }

    fun harnessSessionFile(filesDir: File, sessionId: String): File? {
        val id = sanitizeRelId(sessionId) ?: return null
        return File(harnessSessionsDir(filesDir), "$id.json")
    }

    /** Same path JS DurableTree reads: workspaces/{applied}/harness/llm-traces/{id}.jsonl */
    fun llmTraceFile(filesDir: File, sessionId: String): File? {
        val id = sanitizeRelId(sessionId) ?: return null
        val workspace = appliedWorkspaceId(filesDir)
        val root = DurableDataRoot.resolveAndMigrate(filesDir)
        return File(root, "workspaces/$workspace/harness/llm-traces/$id.jsonl")
    }

    fun migrateAllLegacyAppFiles(filesDir: File): Int {
        DurableDataRoot.resolveAndMigrate(filesDir)
        val ids = linkedSetOf<String>()
        val leaves = listOf(DurableDataRoot.NEXT) + DurableDataRoot.LEFTOVERS
        for (leaf in leaves) {
            val root = File(filesDir, "$leaf/apps")
            val children = root.listFiles() ?: continue
            for (child in children) {
                if (!child.isDirectory) continue
                val id = sanitizeAppId(child.name) ?: continue
                if (File(child, "files").isDirectory) ids.add(id)
            }
        }
        var moved = 0
        for (id in ids) {
            if (migrateLegacyAppFiles(filesDir, id)) moved += 1
        }
        return moved
    }

    fun migrateLegacyAppFiles(filesDir: File, appId: String): Boolean {
        val dest = workspaceAppFilesDir(filesDir, appId) ?: return false
        val legacies = legacyAppFilesDirs(filesDir, appId).filter { it.isDirectory }
        if (legacies.isEmpty()) return false
        val heal = destNeedsHeal(dest)
        var copied = false
        if (heal) {
            for (src in legacies) {
                if (!dirHasFiles(src)) continue
                copyTree(src, dest)
                copied = true
            }
        }
        for (src in legacies) {
            src.parentFile?.deleteRecursively()
        }
        return copied
    }

    fun destNeedsHeal(dir: File): Boolean {
        val index = File(dir, "index.html")
        if (!index.isFile) return true
        return try {
            index.readText().contains(EMPTY_STARTER_ATTR)
        } catch (_: Throwable) {
            true
        }
    }

    fun safeFile(dir: File, path: String): File? {
        if (path.isBlank() || path.contains("..") || path.contains('\\')) return null
        val dest = File(dir, path).canonicalFile
        val root = dir.canonicalPath
        if (dest.path != root && !dest.path.startsWith(root + File.separator)) return null
        return dest
    }

    fun readFile(filesDir: File, appId: String, path: String): String? {
        migrateLegacyAppFiles(filesDir, appId)
        val dir = appFilesDir(filesDir, appId) ?: return null
        val file = safeFile(dir, path) ?: return null
        if (!file.isFile) return null
        return file.readText()
    }

    fun readFile(context: Context, appId: String, path: String): String? =
        readFile(context.applicationContext.filesDir, appId, path)

    fun writeFile(filesDir: File, appId: String, path: String, body: String): Boolean {
        migrateLegacyAppFiles(filesDir, appId)
        val dir = appFilesDir(filesDir, appId) ?: return false
        val dest = safeFile(dir, path) ?: return false
        dest.parentFile?.mkdirs()
        dest.writeText(body)
        return true
    }

    fun writeFile(context: Context, appId: String, path: String, body: String): Boolean =
        writeFile(context.applicationContext.filesDir, appId, path, body)

    /**
     * Write createPlan into durable app meta.json. Same replace contract as
     * StudioCreatePlan.mergePreserved (thin / missing never wipe a usable plan).
     */
    fun writeCreatePlanMeta(filesDir: File, appId: String, createPlanJson: String?) {
        if (createPlanJson.isNullOrBlank()) return
        val incoming =
            try {
                JSONObject(createPlanJson)
            } catch (_: Exception) {
                return
            }
        val root = appRootDir(filesDir, appId) ?: return
        val metaFile = File(root, "meta.json")
        if (!metaFile.isFile) return
        try {
            val meta = JSONObject(metaFile.readText())
            val prev = meta.optJSONObject("createPlan")
            val next = StudioCreatePlan.mergePreserved(prev, incoming) ?: return
            meta.put("createPlan", next)
            metaFile.writeText(meta.toString())
            // Twin of JS stampPlanFilesOnApp: meta alone is not enough — e2e / confirm
            // read plans/<n>.md, and a later putApp without that path used to delete it.
            if (StudioPlanFiles.hasPersistableItems(next)) {
                writeFile(
                    filesDir,
                    appId,
                    StudioPlanFiles.runPath(StudioCreatePlan.edition(next)),
                    StudioPlanFiles.serializeTaskPlan(next),
                )
            }
        } catch (_: Exception) {
            /* keep prior meta */
        }
    }

    fun writeCreatePlanMeta(context: Context, appId: String, createPlanJson: String?) {
        writeCreatePlanMeta(context.applicationContext.filesDir, appId, createPlanJson)
    }

    fun deleteFile(filesDir: File, appId: String, path: String) {
        migrateLegacyAppFiles(filesDir, appId)
        val dir = appFilesDir(filesDir, appId) ?: return
        safeFile(dir, path)?.delete()
    }

    fun deleteFile(context: Context, appId: String, path: String) {
        deleteFile(context.applicationContext.filesDir, appId, path)
    }

    fun hydrate(
        context: Context,
        appId: String,
        index: List<StudioWorkspaceCrossing.IndexEntry>,
        fetchMissing: (String) -> String?,
    ): MutableMap<String, String> {
        val filesDir = context.applicationContext.filesDir
        migrateLegacyAppFiles(filesDir, appId)
        val out = LinkedHashMap<String, String>()
        for (entry in index) {
            var body = readFileWithoutMigrate(filesDir, appId, entry.path)
            var fromFetch = false
            if (body == null) {
                body = fetchMissing(entry.path)
                fromFetch = body != null
            }
            if (body == null) continue
            if (fromFetch) writeFile(filesDir, appId, entry.path, body)
            out[entry.path] = StudioWorkspaceCrossing.crossingBody(entry.path, body)
        }
        return out
    }

    fun persistDirty(
        context: Context,
        appId: String,
        files: Map<String, String>,
        deleted: List<String>,
    ) {
        val filesDir = context.applicationContext.filesDir
        for ((path, body) in files) {
            writeFile(filesDir, appId, path, body)
        }
        for (path in deleted) {
            deleteFile(filesDir, appId, path)
        }
    }

    private fun readFileWithoutMigrate(filesDir: File, appId: String, path: String): String? {
        val dir = appFilesDir(filesDir, appId) ?: return null
        val file = safeFile(dir, path) ?: return null
        if (!file.isFile) return null
        return file.readText()
    }

    private fun sanitizeAppId(appId: String): String? = sanitizeRelId(appId)

    private fun sanitizeRelId(raw: String): String? {
        val id = raw.trim()
        if (id.isEmpty() || id.contains("..") || id.contains('/') || id.contains('\\') || id.contains('\u0000')) {
            return null
        }
        return id
    }

    private fun collectTextFiles(root: File, dir: File, out: MutableMap<String, String>) {
        val children = dir.listFiles() ?: return
        val rootPath = root.canonicalPath
        for (child in children) {
            if (child.isDirectory) {
                collectTextFiles(root, child, out)
                continue
            }
            if (!child.isFile) continue
            val rel =
                child.canonicalPath
                    .removePrefix(rootPath)
                    .trimStart('/', '\\')
                    .replace('\\', '/')
            if (rel.isEmpty() || rel.contains("..")) continue
            out[rel] = child.readText()
        }
    }

    private fun dirHasFiles(dir: File): Boolean {
        val files = dir.listFiles() ?: return false
        for (child in files) {
            if (child.isFile) return true
            if (child.isDirectory && dirHasFiles(child)) return true
        }
        return false
    }

    private fun copyTree(src: File, dest: File) {
        dest.mkdirs()
        val children = src.listFiles() ?: return
        for (child in children) {
            val target = File(dest, child.name)
            if (child.isDirectory) {
                copyTree(child, target)
            } else if (child.isFile) {
                target.parentFile?.mkdirs()
                child.copyTo(target, overwrite = true)
            }
        }
    }
}
