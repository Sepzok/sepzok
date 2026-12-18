package app.sepzok.runtime.ondevice

enum class OnDevicePackLayout {
    ARCHIVE,
    FILES,
}

data class OnDevicePackFile(
    val path: String,
    val urls: List<String>,
    val sha256: String,
    val sizeBytes: Long,
)

data class OnDevicePackSpec(
    val id: String,
    val layout: OnDevicePackLayout,
    val installRelDir: String,
    val files: List<OnDevicePackFile>,
    val bytes: Long,
    val minAvailMb: Long = 0,
    val shareKind: String? = null,
    val requiredAfterExtract: List<String> = emptyList(),
    val extractKeepPrefixes: List<String> = emptyList(),
    val markerText: String = "",
)

class OnDevicePackException(
    val status: Int,
    message: String,
    val code: String? = null,
) : Exception(message)
