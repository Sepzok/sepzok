package app.sepzok.runtime.ondevice

import java.io.File

/**
 * Cross-id handover: the old full package keeps a gzip backup under
 * filesDir/handover and serves it only to the new full package (same signing
 * cert). Authorities are `${applicationId}.handover` so the two apps can
 * stay installed together.
 */
object IdHandoverContract {
    private var pairings: List<Pair<String, String>> = emptyList()

    const val REL_DIR = "handover"
    const val OUTGOING_NAME = "user-backup.gz"
    const val INCOMING_NAME = "incoming.gz"
    const val MAX_BYTES = 64L * 1024 * 1024
    const val MAX_CHUNK_BYTES = 256 * 1024

    /** legacy package to current package. Empty on a channel with no identity hop. */
    fun install(rows: List<Pair<String, String>>) {
        pairings =
            rows.map { it.first.trim() to it.second.trim() }.filter { (legacy, current) ->
                legacy.isNotEmpty() && current.isNotEmpty()
            }
    }

    fun handoverAuthorityFor(packageName: String): String = "$packageName.handover"

    fun legacyHandoverAuthority(selfPackage: String): String {
        val legacy = legacyCounterpart(selfPackage) ?: pairings.firstOrNull()?.first
        return if (legacy.isNullOrEmpty()) "" else handoverAuthorityFor(legacy)
    }

    /** Old full package may install the new id beside itself. Not a same-id overlay. */
    fun allowsCrossInstall(localPackage: String, remoteApplicationId: String): Boolean {
        val local = localPackage.trim()
        val remote = remoteApplicationId.trim()
        val next = counterpartPackage(local) ?: return false
        return isLegacyHost(local) && remote.isNotEmpty() && remote == next
    }

    fun isLegacyHost(packageName: String?): Boolean {
        val pkg = packageName?.trim().orEmpty()
        return pairings.any { it.first == pkg }
    }

    fun isNewHost(packageName: String?): Boolean {
        val pkg = packageName?.trim().orEmpty()
        return pairings.any { it.second == pkg }
    }

    fun isOfficialFullHost(packageName: String?): Boolean {
        return isLegacyHost(packageName) || isNewHost(packageName)
    }

    fun counterpartPackage(selfPackage: String): String? {
        val self = selfPackage.trim()
        val row = pairings.find { it.first == self || it.second == self } ?: return null
        return if (row.first == self) row.second else row.first
    }

    fun legacyCounterpart(selfPackage: String): String? {
        val self = selfPackage.trim()
        return pairings.find { it.first == self || it.second == self }?.first
    }

    fun isAllowedHandoverCaller(hostPackage: String?, callerPackage: String?): Boolean {
        val host = hostPackage?.trim().orEmpty()
        val caller = callerPackage?.trim().orEmpty()
        if (host.isEmpty() || caller.isEmpty() || host == caller) return false
        return pairings.any { it.first == host && it.second == caller }
    }

    fun outgoingFile(filesDir: File): File = File(File(filesDir, REL_DIR), OUTGOING_NAME)

    fun incomingFile(filesDir: File): File = File(File(filesDir, REL_DIR), INCOMING_NAME)

    fun resolveOutgoingFile(filesDir: File): File? {
        val root = filesDir.canonicalFile
        val file = outgoingFile(filesDir).canonicalFile
        val rootPath = root.path
        if (file.path != rootPath && !file.path.startsWith(rootPath + File.separator)) {
            return null
        }
        if (!file.isFile) return null
        return file
    }
}
