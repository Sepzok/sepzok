package app.sepzok.runtime.store

import java.io.File

/**
 * Install durable root. Tip reads and writes `sepzok-data` only.
 * Prior identity leaves are not probed on open or on file read.
 */
object DurableDataRoot {
    const val NEXT = "sepzok-data"
    val LEFTOVERS = emptyList<String>()

    fun nextDir(filesDir: File): File = File(filesDir, NEXT)

    fun isRealTree(dir: File): Boolean {
        if (!dir.isDirectory) return false
        if (File(dir, "workspace.json").isFile) return true
        if (File(dir, "index.json").isFile) return true
        val workspaces = File(dir, "workspaces")
        if (!workspaces.isDirectory) return false
        val kids = workspaces.listFiles() ?: return false
        return kids.any { it.isDirectory }
    }

    /**
     * True when the tree lists or stores at least one light-app directory.
     * Empty `index.json` / workspace-only trees return false.
     */
    fun hasAppPayload(dir: File): Boolean {
        if (!dir.isDirectory) return false
        val index = File(dir, "index.json")
        if (index.isFile) {
            try {
                if (Regex("\"id\"\\s*:").containsMatchIn(index.readText())) return true
            } catch (_: Throwable) {
                /* unreadable index — fall through to directory scan */
            }
        }
        val workspaces = File(dir, "workspaces")
        if (workspaces.isDirectory) {
            for (ws in workspaces.listFiles() ?: emptyArray()) {
                if (!ws.isDirectory) continue
                val apps = File(ws, "apps")
                if (!apps.isDirectory) continue
                val kids = apps.listFiles() ?: continue
                if (kids.any { it.isDirectory }) return true
            }
        }
        val appsRoot = File(dir, "apps")
        if (appsRoot.isDirectory) {
            val kids = appsRoot.listFiles() ?: emptyArray()
            if (kids.any { it.isDirectory }) return true
        }
        return false
    }

    /** Current leaf only. Does not stat or copy prior identity leaves. */
    fun resolveAndMigrate(filesDir: File): File = nextDir(filesDir)
}
