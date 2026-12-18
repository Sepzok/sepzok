package app.sepzok.runtime.llm

import app.sepzok.plugin.ToolEnginePack
import app.sepzok.plugin.ToolModelBridge

/** Runtime-downloadable Needle 2 native lib (arm64-v8a). Twin: `src/lib/llm/ondevice/needleEngine.ts`. */
object NeedleEngineManifest {
    const val VERSION = "needle2"
    const val ARCHIVE_NAME = "sepzap-needle-needle2-arm64.tar.bz2"
    const val PACK_ID = "needle-engine-ondevice"
    const val BYTES = 14_765_564L
    const val SHA256 = "1f5bd2f010a9c040979b25b177884a551ab72b9a71f4505e3bca0d0b1b6db2dd"
    const val MIN_AVAIL_MB = 80L

    val LIB_PRIMARY = "libsepzok_needle.so"
    val LIB_ACCEPT: List<String> = listOf("libsepzok_needle.so")
    val LIB_HOSTED = "libsepzok_needle.so"
    @Deprecated("Use LIB_ACCEPT / LIB_PRIMARY", ReplaceWith("LIB_ACCEPT"))
    val LIB_NAMES: List<String> = listOf(LIB_HOSTED)

    fun hostedUrl(): String {
        return ToolModelBridge.packUrl(
            "llm-packs/${java.net.URLEncoder.encode(PACK_ID, Charsets.UTF_8.name())}/" +
                java.net.URLEncoder.encode(ARCHIVE_NAME, Charsets.UTF_8.name()),
        )
    }

    fun installRoot(context: android.content.Context): java.io.File =
        java.io.File(context.filesDir, "needle-engine/$VERSION")

    fun installMarker(root: java.io.File): java.io.File = java.io.File(root, ".installed")

    fun libDir(root: java.io.File): java.io.File = java.io.File(root, "arm64-v8a")

    fun libDir(context: android.content.Context): java.io.File = libDir(installRoot(context))

    fun resolveLibFile(libs: java.io.File): java.io.File? =
        LIB_ACCEPT.map { java.io.File(libs, it) }.firstOrNull { it.isFile }

    fun isInstalledIn(root: java.io.File): Boolean {
        if (!installMarker(root).isFile) return false
        return resolveLibFile(libDir(root)) != null
    }

    fun toPack(): ToolEnginePack =
        ToolEnginePack(
            id = PACK_ID,
            installRelDir = "needle-engine/$VERSION",
            archiveName = ARCHIVE_NAME,
            url = hostedUrl(),
            sha256 = SHA256,
            bytes = BYTES,
            minAvailMb = MIN_AVAIL_MB,
            shareKind = "needle-engine",
            requiredAfterExtract = LIB_NAMES.map { "arm64-v8a/$it" },
            markerText = SHA256,
        )
}
