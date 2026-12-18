package app.sepzok.runtime.image

import app.sepzok.plugin.ImageEngine
import app.sepzok.plugin.ToolEnginePack
import app.sepzok.plugin.ToolModelBridge
import java.io.File

/** Runtime-downloadable stable-diffusion.cpp native lib (arm64-v8a). Twin: `src/lib/image/ondevice/engine.ts`. */
object ImageEngineManifest {
    const val VERSION = "be0e34480dad-p4"
    const val ARCHIVE_NAME = "pocket-image-be0e34480dad-p4-arm64.tar.bz2"
    const val PACK_ID = ImageEngine.PACK_ID
    const val BYTES = 18_557_625L
    const val SHA256 = "e0bec2b7c834cf54bea5e59530f6e05cf037ad529ab7a6d09c98714e8bd969a1"
    const val MIN_AVAIL_MB = 80L

    val LIB_PRIMARY = "libsepzok_image.so"
    val LIB_ACCEPT: List<String> = listOf("libsepzok_image.so")
    val LIB_HOSTED = "libsepzok_image.so"
    @Deprecated("Use LIB_ACCEPT / LIB_PRIMARY", ReplaceWith("LIB_ACCEPT"))
    val LIB_NAMES: List<String> = listOf(LIB_HOSTED)

    fun hostedUrl(): String {
        return ToolModelBridge.packUrl(
            "image-packs/${java.net.URLEncoder.encode(PACK_ID, Charsets.UTF_8.name())}/" +
                java.net.URLEncoder.encode(ARCHIVE_NAME, Charsets.UTF_8.name()),
        )
    }

    fun installRoot(context: android.content.Context): File =
        File(context.filesDir, "image-engine/$VERSION")

    fun installMarker(root: File): File = File(root, ".installed")

    fun installMarker(context: android.content.Context): File = installMarker(installRoot(context))

    fun libDir(root: File): File = File(root, "arm64-v8a")

    fun libDir(context: android.content.Context): File = libDir(installRoot(context))

    fun resolveLibFile(libs: File): File? =
        LIB_ACCEPT.map { File(libs, it) }.firstOrNull { it.isFile }

    fun isInstalledIn(root: File): Boolean {
        if (!installMarker(root).isFile) return false
        return resolveLibFile(libDir(root)) != null
    }

    fun toPack(): ToolEnginePack =
        ToolEnginePack(
            id = PACK_ID,
            installRelDir = "image-engine/$VERSION",
            archiveName = ARCHIVE_NAME,
            url = hostedUrl(),
            sha256 = SHA256,
            bytes = BYTES,
            minAvailMb = MIN_AVAIL_MB,
            shareKind = "image-engine",
            requiredAfterExtract = listOf("arm64-v8a/$LIB_HOSTED"),
            markerText = SHA256,
        )
}
