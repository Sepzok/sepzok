package app.sepzok.runtime.detect

import app.sepzok.plugin.ToolModelBridge
import app.sepzok.runtime.ondevice.OnDevicePackFile
import app.sepzok.runtime.ondevice.OnDevicePackLayout
import app.sepzok.runtime.ondevice.OnDevicePackSpec
import org.json.JSONObject

/** Download helpers for the generated detect pack catalog. */
object DetectPackManifest {
    const val MAX_LONG_EDGE = 320
    const val FACE_ID = "detect-ondevice-face"
    const val OBJECT_ID = "detect-ondevice-object"

    data class FileEntry(
        val path: String,
        val sha256: String,
        val sizeBytes: Long,
        val modelDir: String,
    )

    data class Entry(
        val id: String,
        val kind: String,
        val minAvailMb: Long,
        val files: List<FileEntry>,
    ) {
        val bytes: Long get() = files.sumOf { it.sizeBytes }

        fun toSpec(): OnDevicePackSpec =
            OnDevicePackSpec(
                id = id,
                layout = OnDevicePackLayout.FILES,
                installRelDir = "ondevice-detect-packs/$id",
                files =
                    files.map { file ->
                        OnDevicePackFile(
                            path = file.path,
                            urls =
                                buildList {
                                    val pocket = pocketHostedUrl(id, file.path)
                                    if (pocket.isNotEmpty()) add(pocket)
                                    add(zooUrl(file.modelDir, file.path))
                                },
                            sha256 = file.sha256,
                            sizeBytes = file.sizeBytes,
                        )
                    },
                bytes = bytes,
                minAvailMb = minAvailMb,
                shareKind = null,
                markerText = files.joinToString("\n") { it.sha256 },
            )
    }

    private const val ZOO_TAG = DetectPackManifestGenerated.ZOO_TAG

    fun pocketHostedUrl(packId: String, fileName: String): String {
        val encodedId = java.net.URLEncoder.encode(packId, Charsets.UTF_8.name())
        val encodedFile = java.net.URLEncoder.encode(fileName, Charsets.UTF_8.name())
        return ToolModelBridge.packUrl("detect-packs/$encodedId/$encodedFile")
    }

    fun zooUrl(modelDir: String, filename: String): String =
        "https://github.com/opencv/opencv_zoo/raw/$ZOO_TAG/models/$modelDir/$filename"

    val ENTRIES: List<Entry>
        get() = DetectPackManifestGenerated.ENTRIES

    fun find(id: String): Entry? = ENTRIES.find { it.id == id }

    fun kindOf(id: String): String? = find(id)?.kind

    val STILL_FORBIDDEN_KEYS: Set<String> = setOf("dataUrl", "base64", "image", "pngBase64", "rgba")
    val FRAME_FORBIDDEN_KEYS: Set<String> = setOf("dataUrl", "image", "pngBase64")

    fun stillRejectsPixels(keys: Set<String>): Boolean = keys.any { STILL_FORBIDDEN_KEYS.contains(it) }

    fun stillRejectsPixels(body: JSONObject): Boolean = STILL_FORBIDDEN_KEYS.any { body.has(it) }

    fun frameRejectsEncoded(keys: Set<String>): Boolean = keys.any { FRAME_FORBIDDEN_KEYS.contains(it) }

    fun frameRejectsEncoded(body: JSONObject): Boolean = FRAME_FORBIDDEN_KEYS.any { body.has(it) }

    fun frameOversize(width: Int, height: Int): Boolean =
        width < 1 || height < 1 || maxOf(width, height) > MAX_LONG_EDGE
}
