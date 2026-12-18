package app.sepzok.runtime.llm

import app.sepzok.plugin.ChatEngine
import app.sepzok.plugin.ToolEnginePack
import app.sepzok.plugin.ToolModelBridge
import java.io.File

/** Runtime-downloadable llama.cpp native lib (arm64-v8a). Twin: `src/lib/llm/ondevice/engine.ts`. */
object LlmEngineManifest {
    const val VERSION = "b9222"
    const val ARCHIVE_NAME = "zaoget-llm-b9222-arm64.tar.bz2"
    const val PACK_ID = ChatEngine.PACK_ID
    const val BYTES = 2_188_533L
    const val SHA256 = "774cfc01a041d05db7818232a28e39b6257539d5203bb6dde5d205abaf08c207"
    const val MIN_AVAIL_MB = 40L

    val LIB_PRIMARY = "libsepzok_llm.so"
    val LIB_ACCEPT: List<String> = listOf("libsepzok_llm.so")
    val LIB_HOSTED = "libsepzok_llm.so"
    @Deprecated("Use LIB_ACCEPT / LIB_PRIMARY", ReplaceWith("LIB_ACCEPT"))
    val LIB_NAMES: List<String> = listOf(LIB_HOSTED)

    fun hostedUrl(): String {
        return ToolModelBridge.packUrl(
            "llm-packs/${java.net.URLEncoder.encode(PACK_ID, Charsets.UTF_8.name())}/" +
                java.net.URLEncoder.encode(ARCHIVE_NAME, Charsets.UTF_8.name()),
        )
    }

    fun installRoot(context: android.content.Context): File =
        File(context.filesDir, "llm-engine/$VERSION")

    fun installMarker(root: File): File = File(root, ".installed")

    fun libDir(root: File): File = File(root, "arm64-v8a")

    fun libDir(context: android.content.Context): File = libDir(installRoot(context))

    fun resolveLibFile(libs: File): File? =
        LIB_ACCEPT.map { File(libs, it) }.firstOrNull { it.isFile }

    fun isInstalledIn(root: File): Boolean {
        val marker = installMarker(root)
        if (!marker.isFile) return false
        val text =
            try {
                marker.readText().trim()
            } catch (_: Exception) {
                return false
            }
        if (text != SHA256) return false
        return resolveLibFile(libDir(root)) != null
    }

    fun toPack(): ToolEnginePack =
        ToolEnginePack(
            id = PACK_ID,
            installRelDir = "llm-engine/$VERSION",
            archiveName = ARCHIVE_NAME,
            url = hostedUrl(),
            sha256 = SHA256,
            bytes = BYTES,
            minAvailMb = MIN_AVAIL_MB,
            shareKind = "llm-engine",
            requiredAfterExtract = listOf("arm64-v8a/$LIB_HOSTED"),
            markerText = SHA256,
        )
}
