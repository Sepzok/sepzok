package app.sepzok.runtime.speech

import app.sepzok.plugin.SpeechEngine
import java.io.File
import java.security.MessageDigest

/**
 * A load/startup failure is not proof the pack is bad. Delete when the
 * install marker does not match the current catalog, hashes fail (files
 * layout), or required extracted files (archive layout) are missing.
 */
internal object SpeechPackIntegrity {
    const val MARKER_NAME = ".installed"

    fun markerFile(dir: File): File = File(dir, MARKER_NAME)

    fun expectedMarker(manifest: SpeechPackManifest.Entry): String =
        when (manifest.layout) {
            SpeechPackManifest.Layout.ARCHIVE -> manifest.sha256.trim()
            SpeechPackManifest.Layout.FILES ->
                manifest.modelScopeFiles.joinToString(",") { it.sha256.trim() }
        }

    fun readMarker(dir: File): String =
        markerFile(dir).takeIf { it.isFile }?.readText()?.trim().orEmpty()

    /** Current catalog install: matching marker and required files. */
    fun isCurrentInstall(dir: File, manifest: SpeechPackManifest.Entry?): Boolean {
        if (!dir.isDirectory || manifest == null) return false
        val expected = expectedMarker(manifest)
        if (expected.isEmpty()) return false
        if (!readMarker(dir).equals(expected, ignoreCase = true)) return false
        return !isCorrupt(dir, manifest)
    }

    fun isCorrupt(dir: File, manifest: SpeechPackManifest.Entry?): Boolean {
        if (!dir.isDirectory) return true
        if (manifest == null) return false
        if (isRetiredQualityInt8(dir, manifest)) return true
        return when (manifest.layout) {
            SpeechPackManifest.Layout.FILES -> !filesMatch(dir, manifest)
            SpeechPackManifest.Layout.ARCHIVE -> !extractedFilesPresent(dir, manifest.id)
        }
    }

    /**
     * Leftover Kokoro int8 quality installs. Do not restamp — callers must delete.
     * Unusable on ARM (sherpa-onnx #3754); only `model.onnx` is current.
     */
    fun isRetiredQualityInt8(dir: File, manifest: SpeechPackManifest.Entry?): Boolean {
        if (!dir.isDirectory || manifest?.nativeLayout != "kokoro") return false
        if (hasKokoroUnquantizedModel(dir, manifest)) return false
        return hasKokoroInt8Model(dir)
    }

    private fun hasKokoroUnquantizedModel(dir: File, manifest: SpeechPackManifest.Entry): Boolean {
        val names = manifest.nativeFiles.filter { it.role == "model" }.flatMap { it.names }
        if (names.isEmpty()) return false
        return names.any { name ->
            manifest.nativeDirs.any { File(dir, "$it/$name").isFile } || File(dir, name).isFile
        }
    }

    private fun hasKokoroInt8Model(dir: File): Boolean =
        File(dir, "kokoro-int8-multi-lang-v1_1/model.int8.onnx").isFile ||
            File(dir, "model.int8.onnx").isFile

    fun sha256Hex(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buf = ByteArray(64 * 1024)
            while (true) {
                val n = input.read(buf)
                if (n <= 0) break
                digest.update(buf, 0, n)
            }
        }
        return digest.digest().joinToString("") { b -> "%02x".format(b) }
    }

    private fun filesMatch(dir: File, manifest: SpeechPackManifest.Entry): Boolean {
        if (manifest.modelScopeFiles.isEmpty()) return false
        for (file in manifest.modelScopeFiles) {
            val dest = File(dir, file.path)
            val expected = file.sha256.trim()
            if (expected.isEmpty() || !dest.isFile || dest.length() <= 0L) return false
            if (!sha256Hex(dest).equals(expected, ignoreCase = true)) return false
        }
        return true
    }

    private fun extractedFilesPresent(dir: File, packId: String): Boolean {
        val check = SpeechEngine.packFilesPresent ?: return true
        return check(packId, dir)
    }
}
