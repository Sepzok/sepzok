package app.sepzok.runtime.speech

import app.sepzok.runtime.ondevice.OnDevicePackException
import app.sepzok.runtime.ondevice.OnDevicePackFile
import app.sepzok.runtime.ondevice.OnDevicePackLayout
import app.sepzok.runtime.ondevice.OnDevicePackSpec
import app.sepzok.runtime.ondevice.OnDeviceShareKinds
import java.io.File

/** Pack whitelist mirrored from SPA packs.ts. Each pack has one declared source URL. */
object SpeechPackManifest {
    enum class Layout {
        ARCHIVE,
        FILES,
    }

    data class PackFile(
        val path: String,
        val sha256: String,
        val bytes: Long,
    )

    data class VoiceRef(
        val id: String,
        val file: String,
    )

    data class NativeFile(
        val role: String,
        val names: List<String>,
        val required: Boolean,
        val pick: String,
        val kind: String,
        val marker: Boolean,
        val under: String,
    )

    data class Entry(
        val id: String,
        val layout: Layout,
        val modelScopeId: String,
        val modelScopeFile: String,
        val modelScopeFiles: List<PackFile>,
        val sha256: String,
        val bytes: Long,
        val inferReady: Boolean,
        val firstSlice: Boolean,
        val kind: String,
        val nativeLayout: String,
        val nativeDirs: List<String>,
        val nativeModel: String,
        val nativeFiles: List<NativeFile>,
        val voiceRefs: List<VoiceRef>,
        val minAvailMb: Long,
        val sourceUrl: String,
    ) {
        val archiveName: String get() = modelScopeFile

        private fun filesVerified(): Boolean {
            if (modelScopeId.isBlank() || modelScopeFiles.isEmpty()) return false
            return modelScopeFiles.all { it.path.isNotBlank() && it.sha256.isNotBlank() && it.bytes > 0 }
        }

        fun resolveDownloadUrl(): Download {
            if (layout == Layout.FILES) {
                if (!filesVerified()) return Download.Unavailable("missing_source")
                return Download.Ready(modelScopeResolveUrl(modelScopeId, modelScopeFiles.first().path))
            }
            val url = sourceUrl.trim()
            if (url.isEmpty() || sha256.isBlank()) return Download.Unavailable("missing_source")
            return Download.Ready(url)
        }

        fun modelScopeFileUrl(path: String): String = modelScopeResolveUrl(modelScopeId, path)

        fun shareSpec(): OnDevicePackSpec =
            OnDevicePackSpec(
                id = id,
                layout = OnDevicePackLayout.FILES,
                installRelDir = "speech-packs/$id",
                files = listOf(OnDevicePackFile(".installed", emptyList(), "", 0)),
                bytes = 0,
                shareKind = OnDeviceShareKinds.SPEECH,
            )

        fun toSpec(): OnDevicePackSpec {
            return when (layout) {
                Layout.FILES -> {
                    if (!filesVerified()) {
                        throw OnDevicePackException(503, "暂时无法下载", "missing_source")
                    }
                    OnDevicePackSpec(
                        id = id,
                        layout = OnDevicePackLayout.FILES,
                        installRelDir = "speech-packs/$id",
                        files =
                            modelScopeFiles.map { file ->
                                OnDevicePackFile(
                                    path = file.path,
                                    urls = listOf(modelScopeFileUrl(file.path)),
                                    sha256 = file.sha256,
                                    sizeBytes = file.bytes,
                                )
                            },
                        bytes = bytes,
                        minAvailMb = minAvailMb,
                        shareKind = OnDeviceShareKinds.SPEECH,
                        markerText = modelScopeFiles.joinToString(",") { it.sha256.trim() },
                    )
                }
                Layout.ARCHIVE -> {
                    val resolved = resolveDownloadUrl()
                    val url =
                        when (resolved) {
                            is Download.Unavailable ->
                                throw OnDevicePackException(503, "暂时无法下载", resolved.reason)
                            is Download.Ready -> resolved.url
                        }
                    OnDevicePackSpec(
                        id = id,
                        layout = OnDevicePackLayout.ARCHIVE,
                        installRelDir = "speech-packs/$id",
                        files =
                            listOf(
                                OnDevicePackFile(
                                    path = archiveName.ifBlank { "$id.tar.bz2" },
                                    urls = listOf(url),
                                    sha256 = sha256,
                                    sizeBytes = bytes,
                                ),
                            ),
                        bytes = bytes,
                        minAvailMb = minAvailMb,
                        shareKind = OnDeviceShareKinds.SPEECH,
                        markerText = sha256.ifBlank { "archive" },
                    )
                }
            }
        }
    }

    sealed class Download {
        data class Ready(val url: String) : Download()
        data class Unavailable(val reason: String) : Download()
    }

    private fun SPEECH_PACK_HOST_BASE(): String {
        val root = app.sepzok.plugin.ToolModelBridge.packHostBase?.trim()?.trimEnd('/').orEmpty()
        if (root.isEmpty()) return ""
        return "$root/speech-packs"
    }

    private fun pocketHostedUrl(packId: String, fileName: String): String {
        val base = SPEECH_PACK_HOST_BASE()
        if (base.isEmpty()) return ""
        val encodedId = java.net.URLEncoder.encode(packId, Charsets.UTF_8.name())
        val encodedFile = java.net.URLEncoder.encode(fileName, Charsets.UTF_8.name())
        return "$base/$encodedId/$encodedFile"
    }

    private fun sourceUrl(row: SpeechPackManifestGenerated.Row): String {
        if (row.url == "hosted") return pocketHostedUrl(row.id, row.fileName)
        return row.url
    }

    private val ENTRIES: List<Entry>
        get() =
            SpeechPackManifestGenerated.ROWS.map { row ->
                Entry(
                    id = row.id,
                    layout = Layout.ARCHIVE,
                    modelScopeId = "",
                    modelScopeFile = row.fileName,
                    modelScopeFiles = emptyList(),
                    sha256 = row.sha256,
                    bytes = row.bytes,
                    inferReady = row.inferReady,
                    firstSlice = row.firstSlice,
                    kind = row.kind,
                    nativeLayout = row.nativeLayout,
                    nativeDirs = row.nativeDirs,
                    nativeModel = row.nativeModel,
                    nativeFiles = row.nativeFiles,
                    voiceRefs = row.voiceRefs,
                    minAvailMb = row.minAvailMb,
                    sourceUrl = sourceUrl(row),
                )
            }

    fun find(packId: String): Entry? = ENTRIES.find { it.id == packId }

    fun tokenFileNames(): Set<String> =
        ENTRIES
            .flatMap { entry ->
                entry.nativeFiles.filter { it.role == "tokens" }.flatMap { it.names }
            }
            .toSet()

    fun directoryHasTokenFile(dir: File): Boolean {
        val names = tokenFileNames()
        return names.isNotEmpty() && dir.walkTopDown().any { it.isFile && names.contains(it.name) }
    }

    fun uniqueLayoutId(layout: String): String {
        val hits = ENTRIES.filter { it.nativeLayout == layout }
        check(hits.size == 1) { "speech layout $layout is not unique" }
        return hits[0].id
    }

    fun modelScopeResolveUrl(modelScopeId: String, fileName: String): String {
        val encoded = java.net.URLEncoder.encode(fileName, Charsets.UTF_8.name())
        return "https://www.modelscope.cn/models/$modelScopeId/resolve/master/$encoded"
    }
}
