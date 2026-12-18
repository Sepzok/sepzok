package app.sepzok.runtime.ondevice

import java.io.File
import java.io.InputStream

/**
 * Shared on-device files between the full Sepzok app and packed player APKs.
 * Provider is registered only on the full flavor; player copies into its own
 * [android.content.Context.getFilesDir] before [System.load] / llama mmap.
 */
object OnDeviceShareContract {
    /** The pack module installs this. Absent means the pack is not installed. */
    var isPackInstalled: (File, OnDevicePackSpec) -> Boolean = { _, _ -> false }

    fun shareAuthorityFor(packageName: String): String = "$packageName.ondevice.host"

    fun shareAuthoritiesToProbe(): List<String> =
        OnDeviceHostTrust.HOST_SHIPPING_FULL.map { shareAuthorityFor(it) } +
            OnDeviceHostTrust.HOST_SHIPPING_DEV.map { shareAuthorityFor(it) }

    const val KIND_ENGINE = "engine"
    const val KIND_IMAGE_ENGINE = "image-engine"
    const val KIND_LLM_ENGINE = "llm-engine"
    const val KIND_NEEDLE_ENGINE = "needle-engine"
    const val KIND_SPEECH = OnDeviceShareKinds.SPEECH
    const val KIND_LLM = OnDeviceShareKinds.LLM
    const val COL_KIND = "kind"
    const val COL_ID = "id"
    const val COL_REL_PATH = "relPath"
    const val COL_BYTES = "bytes"

    val CATALOG_COLUMNS: Array<String> = arrayOf(COL_KIND, COL_ID, COL_REL_PATH, COL_BYTES)

    private val CALLER_PACKAGE = Regex("^app\\.[a-z][a-z0-9]{5,7}\\.play\\.x[0-9a-f]{11}$")
    private val ALLOWED_ROOTS = setOf(
        "speech-engine",
        "image-engine",
        "llm-engine",
        "needle-engine",
        "speech-packs",
        "ondevice-models",
    )

    data class CatalogEntry(
        val kind: String,
        val id: String,
        val relPath: String,
        val bytes: Long,
    )

    fun isAllowedCallerPackage(pkg: String?): Boolean {
        val name = pkg?.trim().orEmpty()
        return CALLER_PACKAGE.matches(name)
    }

    fun relPathFromFileUriPath(path: String?): String? {
        val raw = path?.trim().orEmpty()
        val prefix = "/file/"
        if (!raw.startsWith(prefix)) return null
        return raw.removePrefix(prefix)
    }

    fun resolveSharedFile(filesDir: File, relPath: String): File? {
        val normalized = normalizeRelPath(relPath) ?: return null
        val root = filesDir.canonicalFile
        val file = File(filesDir, normalized).canonicalFile
        val rootPath = root.path
        if (file.path != rootPath && !file.path.startsWith(rootPath + File.separator)) {
            return null
        }
        if (!file.isFile) return null
        return file
    }

    fun normalizeRelPath(relPath: String): String? {
        val parts = splitRelParts(relPath) ?: return null
        if (parts.first() !in ALLOWED_ROOTS) return null
        return parts.joinToString("/")
    }

    private fun normalizeNestedRel(relPath: String): String? {
        val parts = splitRelParts(relPath) ?: return null
        return parts.joinToString("/")
    }

    private fun splitRelParts(relPath: String): List<String>? {
        val slashNorm = relPath.replace('\\', '/').trim()
        if (slashNorm.isEmpty() || slashNorm.startsWith('/')) return null
        val parts = slashNorm.split('/')
        if (parts.any { it.isEmpty() || it == "." || it == ".." }) return null
        return parts
    }

    fun childTreeSpec(shareKind: String, parentRelDir: String): OnDevicePackSpec =
        OnDevicePackSpec(
            id = "_${shareKind}_children",
            layout = OnDevicePackLayout.FILES,
            installRelDir = "$parentRelDir/_",
            files = listOf(OnDevicePackFile("_", emptyList(), "", 0)),
            bytes = 0,
            shareKind = shareKind,
        )

    fun shareCatalogSpecs(
        engineVersion: String,
        enginePackId: String,
        engineLibNames: List<String>,
        imageEngineVersion: String = "",
        imageEnginePackId: String = "",
        imageEngineLibNames: List<String> = emptyList(),
    ): List<OnDevicePackSpec> {
        val specs = mutableListOf<OnDevicePackSpec>()
        specs.add(
            OnDevicePackSpec(
                id = enginePackId,
                layout = OnDevicePackLayout.ARCHIVE,
                installRelDir = "speech-engine/$engineVersion",
                files = listOf(OnDevicePackFile("archive", emptyList(), "", 0)),
                bytes = 0,
                shareKind = KIND_ENGINE,
                requiredAfterExtract = engineLibNames.map { "arm64-v8a/$it" },
            ),
        )
        if (imageEngineVersion.isNotEmpty() && imageEnginePackId.isNotEmpty()) {
            specs.add(
                OnDevicePackSpec(
                    id = imageEnginePackId,
                    layout = OnDevicePackLayout.ARCHIVE,
                    installRelDir = "image-engine/$imageEngineVersion",
                    files = listOf(OnDevicePackFile("archive", emptyList(), "", 0)),
                    bytes = 0,
                    shareKind = KIND_IMAGE_ENGINE,
                    requiredAfterExtract = imageEngineLibNames.map { "arm64-v8a/$it" },
                ),
            )
        }
        specs.add(childTreeSpec(KIND_SPEECH, "speech-packs"))
        specs.add(childTreeSpec(KIND_LLM, "ondevice-models"))
        return specs
    }

    fun listCatalog(filesDir: File, specs: List<OnDevicePackSpec>): List<CatalogEntry> {
        val out = mutableListOf<CatalogEntry>()
        val listedParents = mutableSetOf<String>()
        for (spec in specs) {
            val kind = spec.shareKind ?: continue
            if (spec.requiredAfterExtract.isNotEmpty()) {
                if (!isPackInstalled(filesDir, spec)) continue
                walkInstalledFiles(File(filesDir, spec.installRelDir), filesDir).forEach { (rel, bytes) ->
                    out.add(CatalogEntry(kind, spec.id, rel, bytes))
                }
                continue
            }
            val parent = spec.installRelDir.substringBeforeLast('/')
            if (parent.isEmpty() || !listedParents.add(parent)) continue
            listInstalledChildren(File(filesDir, parent)).forEach { dir ->
                walkInstalledFiles(dir, filesDir).forEach { (rel, bytes) ->
                    out.add(CatalogEntry(kind, dir.name, rel, bytes))
                }
            }
        }
        return out
    }

    fun listCatalog(
        filesDir: File,
        engineVersion: String,
        enginePackId: String,
        engineLibNames: List<String>,
        imageEngineVersion: String = "",
        imageEnginePackId: String = "",
        imageEngineLibNames: List<String> = emptyList(),
    ): List<CatalogEntry> =
        listCatalog(
            filesDir,
            shareCatalogSpecs(
                engineVersion,
                enginePackId,
                engineLibNames,
                imageEngineVersion,
                imageEnginePackId,
                imageEngineLibNames,
            ),
        )

    fun installInto(
        filesDir: File,
        destRelDir: String,
        entries: List<CatalogEntry>,
        open: (relPath: String) -> InputStream,
        onProgress: (received: Long, total: Long) -> Unit = { _, _ -> },
    ): Boolean {
        val destNorm = normalizeRelPath(destRelDir) ?: return false
        val filtered =
            entries.filter { it.relPath == destNorm || it.relPath.startsWith("$destNorm/") }
        if (filtered.isEmpty()) return false
        val destDir = File(filesDir, destNorm)
        val tmp = File(destDir.parentFile, "${destDir.name}.share-import")
        if (tmp.exists()) tmp.deleteRecursively()
        if (!tmp.mkdirs()) return false
        val total = filtered.sumOf { it.bytes.coerceAtLeast(0L) }.coerceAtLeast(1L)
        var received = 0L
        onProgress(0, total)
        try {
            for (entry in filtered) {
                val suffix =
                    if (entry.relPath == destNorm) {
                        null
                    } else {
                        normalizeNestedRel(entry.relPath.removePrefix("$destNorm/"))
                    }
                if (suffix == null) {
                    tmp.deleteRecursively()
                    return false
                }
                val outFile = File(tmp, suffix.replace('/', File.separatorChar))
                outFile.parentFile?.mkdirs()
                open(entry.relPath).use { input ->
                    outFile.outputStream().use { output -> input.copyTo(output) }
                }
                received += entry.bytes.coerceAtLeast(0L)
                onProgress(received.coerceAtMost(total), total)
            }
            if (destDir.exists()) destDir.deleteRecursively()
            if (!tmp.renameTo(destDir)) {
                tmp.copyRecursively(destDir, overwrite = true)
                tmp.deleteRecursively()
            }
            return destDir.isDirectory
        } catch (e: Throwable) {
            tmp.deleteRecursively()
            throw e
        }
    }

    private fun listInstalledChildren(root: File): List<File> {
        if (!root.isDirectory) return emptyList()
        return root.listFiles()?.filter { dir ->
            dir.isDirectory &&
                !dir.name.endsWith(".download") &&
                !dir.name.endsWith(".share-import") &&
                File(dir, ".installed").isFile
        }.orEmpty()
    }

    private fun walkInstalledFiles(root: File, filesDir: File): List<Pair<String, Long>> {
        if (!root.isDirectory) return emptyList()
        val out = mutableListOf<Pair<String, Long>>()
        root.walkTopDown().forEach { file ->
            if (!file.isFile) return@forEach
            val rel = file.relativeTo(filesDir).invariantSeparatorsPath
            if (normalizeRelPath(rel) == null) return@forEach
            out.add(rel to file.length())
        }
        return out
    }
}
