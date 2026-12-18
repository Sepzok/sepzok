package app.sepzok.runtime.ocr

import app.sepzok.runtime.ondevice.OnDevicePackFile
import app.sepzok.runtime.ondevice.OnDevicePackLayout
import app.sepzok.runtime.ondevice.OnDevicePackSpec

/** Download helpers for the generated OCR pack catalog. */
object OcrPackManifest {
    const val MAX_LONG_EDGE = 960

    data class FileEntry(
        val path: String,
        val role: String,
        val sha256: String,
        val sizeBytes: Long,
        val sourcePath: String,
    )

    data class Entry(
        val id: String,
        val minAvailMb: Long,
        val files: List<FileEntry>,
    ) {
        val bytes: Long get() = files.sumOf { it.sizeBytes }

        fun toSpec(): OnDevicePackSpec =
            OnDevicePackSpec(
                id = id,
                layout = OnDevicePackLayout.FILES,
                installRelDir = "ondevice-ocr-packs/$id",
                files =
                    files.map { file ->
                        OnDevicePackFile(
                            path = file.path,
                            urls = listOf(modelScopeUrl(file.sourcePath)),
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

    private const val MS_BASE = "https://www.modelscope.cn/models"
    private const val PINNED = OcrPackManifestGenerated.PINNED

    fun modelScopeUrl(repoPath: String): String {
        val encoded =
            repoPath
                .trim()
                .trimStart('/')
                .split('/')
                .joinToString("/") { part -> java.net.URLEncoder.encode(part, Charsets.UTF_8.name()) }
        return "$MS_BASE/RapidAI/RapidOCR/resolve/$PINNED/$encoded"
    }

    val ENTRIES: List<Entry>
        get() = OcrPackManifestGenerated.ENTRIES

    fun find(id: String): Entry? = ENTRIES.find { it.id == id }

    /** Install-relative path of the one file with this catalog role. */
    fun filePath(entry: Entry, role: String): String {
        val hits = entry.files.filter { it.role == role }
        if (hits.size != 1) {
            throw IllegalStateException("文字识别模型文件列表不完整。")
        }
        return hits[0].path
    }
}
