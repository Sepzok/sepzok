package app.sepzok.runtime.speech

import app.sepzok.plugin.SpeechEngine
import app.sepzok.plugin.ToolEnginePack
import app.sepzok.plugin.ToolModelBridge
import java.io.File

/** Runtime-downloadable speech native libs (arm64-v8a). Constants come from SpeechEngineManifestGenerated. */
object SpeechEngineManifest {
    const val VERSION = SpeechEngineManifestGenerated.VERSION
    const val ARCHIVE_NAME = SpeechEngineManifestGenerated.ARCHIVE_NAME
    const val PACK_ID = SpeechEngineManifestGenerated.PACK_ID
    const val BYTES = SpeechEngineManifestGenerated.BYTES
    const val SHA256 = SpeechEngineManifestGenerated.SHA256
    const val MIN_AVAIL_MB = SpeechEngineManifestGenerated.MIN_AVAIL_MB

    val LIB_NAMES: List<String> = SpeechEngineManifestGenerated.LIB_NAMES

    fun hostedUrl(): String {
        return ToolModelBridge.packUrl(
            "speech-packs/${java.net.URLEncoder.encode(PACK_ID, Charsets.UTF_8.name())}/" +
                java.net.URLEncoder.encode(ARCHIVE_NAME, Charsets.UTF_8.name()),
        )
    }

    fun installRoot(context: android.content.Context): File =
        File(context.filesDir, "speech-engine/$VERSION")

    fun installMarker(root: File): File = File(root, ".installed")

    fun libDir(context: android.content.Context): File =
        File(installRoot(context), "arm64-v8a")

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
        val libs = File(root, "arm64-v8a")
        return LIB_NAMES.all { File(libs, it).isFile }
    }

    fun toPack(): ToolEnginePack =
        ToolEnginePack(
            id = PACK_ID,
            installRelDir = "speech-engine/$VERSION",
            archiveName = ARCHIVE_NAME,
            url = hostedUrl(),
            sha256 = SHA256,
            bytes = BYTES,
            minAvailMb = MIN_AVAIL_MB,
            shareKind = "engine",
            requiredAfterExtract = LIB_NAMES.map { "arm64-v8a/$it" },
            markerText = SHA256,
        )
}
