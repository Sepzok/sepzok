package app.sepzok.runtime.speech

import java.io.File

internal object SafeArchivePaths {
    fun resolveEntryFile(destDir: File, entryName: String): File {
        if (entryName.isBlank()) {
            throw SpeechOnDeviceException(400, "压缩包路径非法", "zip_slip")
        }
        val normalized = entryName.replace('\\', '/')
        if (normalized.startsWith("/") || normalized.contains("../")) {
            throw SpeechOnDeviceException(400, "压缩包路径非法", "zip_slip")
        }
        val out = File(destDir, normalized)
        val destCanonical = destDir.canonicalFile
        val outCanonical = out.canonicalFile
        val prefix = destCanonical.path + File.separator
        if (outCanonical.path != destCanonical.path && !outCanonical.path.startsWith(prefix)) {
            throw SpeechOnDeviceException(400, "压缩包路径非法", "zip_slip")
        }
        return out
    }
}
