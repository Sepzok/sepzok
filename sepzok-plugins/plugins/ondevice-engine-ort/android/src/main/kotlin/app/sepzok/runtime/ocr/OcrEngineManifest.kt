package app.sepzok.runtime.ocr

import app.sepzok.plugin.OrtEngine
import app.sepzok.plugin.ToolEnginePack

/** Runtime-downloadable ONNX Runtime arm64 native lib. Twin: `src/lib/ocr/ondevice/engine.ts`. */
object OcrEngineManifest {
    const val VERSION = "1.20.0"
    const val ARCHIVE_NAME = "onnxruntime-android-1.20.0.aar"
    const val PACK_ID = OrtEngine.PACK_ID
    const val BYTES = 27_867_924L
    const val SHA256 = "07a8f71ef890afed8c6087a56220e6d558a492804276ee2dd7cb7f6262242027"
    const val MIN_AVAIL_MB = 80L

    const val URL =
        "https://repo1.maven.org/maven2/com/microsoft/onnxruntime/onnxruntime-android/1.20.0/onnxruntime-android-1.20.0.aar"

    val LIB_NAMES: List<String> =
        listOf(
            OcrOrtSonameIsolator.ARCHIVE_ORT,
            OcrOrtSonameIsolator.JNI_LIB,
        )

    fun installRoot(context: android.content.Context): java.io.File =
        java.io.File(context.filesDir, "ocr-engine/$VERSION")

    fun installMarker(root: java.io.File): java.io.File = java.io.File(root, ".installed")

    fun installMarker(context: android.content.Context): java.io.File =
        installMarker(installRoot(context))

    fun libDir(root: java.io.File): java.io.File = java.io.File(root, "jni/arm64-v8a")

    fun libDir(context: android.content.Context): java.io.File = libDir(installRoot(context))

    fun isInstalledIn(root: java.io.File): Boolean {
        if (!installMarker(root).isFile) return false
        val libs = libDir(root)
        return LIB_NAMES.all { name -> java.io.File(libs, name).isFile }
    }

    fun toPack(): ToolEnginePack =
        ToolEnginePack(
            id = PACK_ID,
            installRelDir = "ocr-engine/$VERSION",
            archiveName = ARCHIVE_NAME,
            url = URL,
            sha256 = SHA256,
            bytes = BYTES,
            minAvailMb = MIN_AVAIL_MB,
            shareKind = "",
            requiredAfterExtract = LIB_NAMES.map { "jni/arm64-v8a/$it" },
            markerText = SHA256,
            extractKeepPrefixes = listOf("jni/arm64-v8a"),
        )
}
