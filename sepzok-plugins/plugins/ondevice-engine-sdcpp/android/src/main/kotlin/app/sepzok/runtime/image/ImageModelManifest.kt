package app.sepzok.runtime.image

import app.sepzok.runtime.ondevice.OnDevicePackFile
import app.sepzok.plugin.OnDevicePackHostGate
import app.sepzok.runtime.ondevice.OnDevicePackLayout
import app.sepzok.runtime.ondevice.OnDevicePackSpec

/** Download helpers for the generated image pack catalog. */
object ImageModelManifest {
    data class Entry(
        val id: String,
        val fileName: String,
        val sizeBytes: Long,
        val sha256: String,
        val minTotalRamMb: Long,
        val minAvailMb: Long,
        val modelScopeId: String,
    ) {
        fun downloadUrls(): List<String> = listOf(modelScopeUrl(modelScopeId, fileName))

        fun toSpec(): OnDevicePackSpec =
            OnDevicePackSpec(
                id = id,
                layout = OnDevicePackLayout.FILES,
                installRelDir = "ondevice-image-packs/$id",
                files =
                    listOf(
                        OnDevicePackFile(
                            path = fileName,
                            urls = downloadUrls(),
                            sha256 = sha256,
                            sizeBytes = sizeBytes,
                        ),
                    ),
                bytes = sizeBytes,
                minAvailMb = minAvailMb,
                shareKind = null,
                markerText = sha256,
            )
    }

    private const val MS_BASE = "https://www.modelscope.cn/models"

    private fun modelScopeUrl(repo: String, file: String): String {
        val encoded = java.net.URLEncoder.encode(file, Charsets.UTF_8.name())
        return "$MS_BASE/$repo/resolve/master/$encoded"
    }

    val ENTRIES: List<Entry>
        get() = ImageModelManifestGenerated.ENTRIES

    val ALLOWED_HOSTS: Set<String>
        get() = OnDevicePackHostGate.hosts()

    fun find(id: String): Entry? = ENTRIES.find { it.id == id }

    fun isAllowedUrl(url: String): Boolean = OnDevicePackHostGate.isAllowed(url)
}
