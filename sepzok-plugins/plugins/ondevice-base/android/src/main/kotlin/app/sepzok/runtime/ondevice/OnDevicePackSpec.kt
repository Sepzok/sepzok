package app.sepzok.runtime.ondevice

import app.sepzok.plugin.OfficialHostPolicy
import app.sepzok.plugin.OnDeviceHostFlags
import app.sepzok.plugin.PackHostAllowList
import app.sepzok.plugin.ToolEnginePack

object OnDevicePackHosts {
    private val PUBLIC_HOSTS: Set<String> =
        setOf(
            "www.modelscope.cn",
            "modelscope.cn",
            "github.com",
            "repo1.maven.org",
        )

    val ALLOWED: Set<String>
        get() = PUBLIC_HOSTS + PackHostAllowList.hosts()

    fun isAllowedUrl(url: String, profileId: String = OnDeviceHostFlags.profileId): Boolean {
        return try {
            val parsed = java.net.URI(url.trim())
            val host = parsed.host?.lowercase().orEmpty()
            val https =
                parsed.scheme.equals("https", ignoreCase = true) &&
                    parsed.userInfo.isNullOrBlank()
            if (!https || host.isEmpty()) return false
            if (OfficialHostPolicy.denies(host, profileId)) return false
            ALLOWED.contains(host)
        } catch (_: Exception) {
            false
        }
    }
}

fun ToolEnginePack.toOnDevicePackSpec(): OnDevicePackSpec =
    OnDevicePackSpec(
        id = id,
        layout = OnDevicePackLayout.ARCHIVE,
        installRelDir = installRelDir,
        files =
            listOf(
                OnDevicePackFile(
                    path = archiveName,
                    urls = listOf(url),
                    sha256 = sha256,
                    sizeBytes = bytes,
                ),
            ),
        bytes = bytes,
        minAvailMb = minAvailMb,
        shareKind = shareKind,
        requiredAfterExtract = requiredAfterExtract,
        extractKeepPrefixes = extractKeepPrefixes,
        markerText = markerText,
    )

fun interface OnDevicePackFetcher {
    fun fetch(
        url: String,
        dest: java.io.File,
        isCanceled: () -> Boolean,
        onProgress: (received: Long, total: Long) -> Unit,
    )
}
