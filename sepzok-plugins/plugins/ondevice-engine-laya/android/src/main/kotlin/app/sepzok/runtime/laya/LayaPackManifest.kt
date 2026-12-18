package app.sepzok.runtime.laya

import app.sepzok.plugin.ToolModelBridge
import app.sepzok.runtime.ondevice.OnDevicePackFile
import app.sepzok.runtime.ondevice.OnDevicePackLayout
import app.sepzok.runtime.ondevice.OnDevicePackSpec

/**
 * Multilingual Laya ONNX pack (mmBERT-base / mizchi export).
 * Twin: `plugins/ondevice-engine-laya/web/packs.generated.ts`.
 *
 * Graph I/O matches upstream DecisionModel:
 * inputs input_ids, attention_mask, marker_pos, marker_mask, qtype
 * outputs logits, act_logits
 */
object LayaPackManifest {
    const val MULTILINGUAL_ID = "laya-ondevice-multilingual"

    /** Tesla-class desktop figure is ~33ms; phones need headroom — gate like small VL SLMs. */
    const val MIN_TOTAL_RAM_MB = LayaPackManifestGenerated.MIN_TOTAL_RAM_MB
    const val MIN_AVAIL_MB = LayaPackManifestGenerated.MIN_AVAIL_MB
    const val LOAD_RUNTIME_MB = 400L

    data class FileEntry(
        val path: String,
        val role: String,
        val sha256: String,
        val sizeBytes: Long,
    )

    data class Entry(
        val id: String,
        val minAvailMb: Long,
        val minTotalRamMb: Long,
        val files: List<FileEntry>,
        val maxLen: Int,
        val headMaxLen: Int,
    ) {
        val bytes: Long get() = files.sumOf { it.sizeBytes }

        /** Exactly one file whose catalog role is model, tokenizer, tokenizerConfig, or agent. */
        fun path(role: String): String {
            val matched = files.filter { it.role == role }
            if (matched.size != 1) {
                throw IllegalStateException("决策模型文件列表不完整。")
            }
            return matched.single().path
        }

        fun toSpec(): OnDevicePackSpec =
            OnDevicePackSpec(
                id = id,
                layout = OnDevicePackLayout.FILES,
                installRelDir = "ondevice-laya-packs/$id",
                files =
                    files.map { file ->
                        OnDevicePackFile(
                            path = file.path,
                            urls = listOf(pocketHostedUrl(id, file.path)),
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

    fun pocketHostedUrl(packId: String, fileName: String): String {
        val encodedId = java.net.URLEncoder.encode(packId, Charsets.UTF_8.name())
        val encodedFile = java.net.URLEncoder.encode(fileName, Charsets.UTF_8.name()).replace("+", "%20")
        return ToolModelBridge.packUrl("laya-packs/$encodedId/$encodedFile")
    }

    /** Product URLs are the official host. File identity comes from the engine plugin. */
    val ENTRIES: List<Entry>
        get() = LayaPackManifestGenerated.ENTRIES

    fun find(id: String): Entry? = ENTRIES.find { it.id == id }

    fun loadNeedMb(entry: Entry): Long = entry.bytes / (1024 * 1024) + LOAD_RUNTIME_MB

    fun loadGateReason(totalRamMb: Long, availRamMb: Long, packId: String): String? {
        val entry = find(packId) ?: return "unknown_pack"
        if (totalRamMb > 0 && totalRamMb < entry.minTotalRamMb) return "low_ram"
        val need = loadNeedMb(entry)
        if (availRamMb > 0 && availRamMb < need) return "low_avail"
        return null
    }
}
