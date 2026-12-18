package app.sepzok.runtime.laya

import app.sepzok.runtime.ondevice.OnDevicePackFile
import app.sepzok.runtime.ondevice.OnDevicePackLayout
import app.sepzok.runtime.ondevice.OnDevicePackSpec

/**
 * DJL HuggingFace tokenizer native (libdjl_tokenizer.so).
 * Java API jar is baked via `libs/djl-tokenizers-0.33.0.jar`; so downloads at runtime.
 */
object LayaTokenizerEngineManifest {
    const val VERSION = "0.33.0"
    const val ARCHIVE_NAME = "tokenizer-native-0.33.0.aar"
    const val PACK_ID = "laya-tokenizer-engine"
    const val BYTES = 11_506_322L
    const val SHA256 = "96323723393137bab14c088849dc0c8415ccef65c8e27bfda8cde98a4d903d7c"
    const val MIN_AVAIL_MB = 80L
    const val LIB_NAME = "libdjl_tokenizer.so"

    const val URL =
        "https://repo1.maven.org/maven2/ai/djl/android/tokenizer-native/0.33.0/tokenizer-native-0.33.0.aar"

    fun installRoot(context: android.content.Context): java.io.File =
        java.io.File(context.filesDir, "laya-tokenizer-engine/$VERSION")

    fun installMarker(root: java.io.File): java.io.File = java.io.File(root, ".installed")

    fun libDir(root: java.io.File): java.io.File = java.io.File(root, "jni/arm64-v8a")

    fun libDir(context: android.content.Context): java.io.File = libDir(installRoot(context))

    fun isInstalledIn(root: java.io.File): Boolean {
        if (!installMarker(root).isFile) return false
        return java.io.File(libDir(root), LIB_NAME).isFile
    }

    fun toSpec(): OnDevicePackSpec =
        OnDevicePackSpec(
            id = PACK_ID,
            layout = OnDevicePackLayout.ARCHIVE,
            installRelDir = "laya-tokenizer-engine/$VERSION",
            files =
                listOf(
                    OnDevicePackFile(
                        path = ARCHIVE_NAME,
                        urls = listOf(URL),
                        sha256 = SHA256,
                        sizeBytes = BYTES,
                    ),
                ),
            bytes = BYTES,
            minAvailMb = MIN_AVAIL_MB,
            shareKind = null,
            requiredAfterExtract = listOf("jni/arm64-v8a/$LIB_NAME"),
            extractKeepPrefixes = listOf("jni/arm64-v8a"),
            markerText = SHA256,
        )
}
