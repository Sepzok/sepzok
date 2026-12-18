package app.sepzok.runtime.ocr

import java.io.File

/**
 * Speech and OCR both ship a file named `libonnxruntime.so` (same default
 * SONAME, different binaries). After speech [System.load]s sherpa's copy,
 * OCR's JNI binds that mapping and cannot find `OrtGetApiBase`.
 *
 * Rewrite OCR's SONAME / DT_NEEDED in place to a same-length unique name.
 * Keep the filenames so [System.load] paths stay the archive names.
 * Java ORT init is finished by [OcrOrtJavaInit] after load — do not
 * rely on [System.loadLibrary] finding these files in the APK.
 */
object OcrOrtSonameIsolator {
    const val ARCHIVE_ORT = "libonnxruntime.so"
    const val ISOLATED_SONAME = "libonnxrt_ocr1.so"
    const val JNI_LIB = "libonnxruntime4j_jni.so"

    private val archiveNameBytes = ARCHIVE_ORT.toByteArray(Charsets.US_ASCII)
    private val isolatedNameBytes = ISOLATED_SONAME.toByteArray(Charsets.US_ASCII)

    init {
        if (archiveNameBytes.size != isolatedNameBytes.size) {
            throw IllegalStateException("ocr ort soname length mismatch")
        }
    }

    fun isolate(libDir: File) {
        val ort = File(libDir, ARCHIVE_ORT)
        val jni = File(libDir, JNI_LIB)
        if (!ort.isFile || !jni.isFile) {
            throw OcrOnDeviceException(500, "识字引擎文件缺失", "ocr_native_missing")
        }
        patchFile(ort)
        patchFile(jni)
    }

    internal fun replaceNulTerminatedName(bytes: ByteArray): Pair<ByteArray, Int> {
        val fromCount = countNulTerminated(bytes, archiveNameBytes)
        val toCount = countNulTerminated(bytes, isolatedNameBytes)
        if (fromCount == 0 && toCount > 0) return bytes to 0
        if (fromCount == 0) {
            throw OcrOnDeviceException(500, "识字引擎文件没准备好", "ocr_ort_soname_isolate_failed")
        }
        val out = bytes.copyOf()
        var replaced = 0
        var index = 0
        while (true) {
            val found = indexOfNulTerminated(out, archiveNameBytes, index) ?: break
            isolatedNameBytes.copyInto(out, found)
            replaced += 1
            index = found + isolatedNameBytes.size
        }
        return out to replaced
    }

    private fun patchFile(file: File) {
        val original = file.readBytes()
        val (patched, replaced) = replaceNulTerminatedName(original)
        if (replaced == 0) return
        val tmp = File(file.parentFile, "${file.name}.isolate.tmp")
        tmp.writeBytes(patched)
        if (file.exists() && !file.delete()) {
            tmp.delete()
            throw OcrOnDeviceException(500, "识字引擎文件没准备好", "ocr_ort_soname_isolate_failed")
        }
        if (!tmp.renameTo(file)) {
            try {
                tmp.copyTo(file, overwrite = true)
            } finally {
                tmp.delete()
            }
            if (!file.isFile) {
                throw OcrOnDeviceException(500, "识字引擎文件没准备好", "ocr_ort_soname_isolate_failed")
            }
        }
    }

    internal fun countNulTerminated(haystack: ByteArray, needle: ByteArray): Int {
        var count = 0
        var index = 0
        while (true) {
            val found = indexOfNulTerminated(haystack, needle, index) ?: break
            count += 1
            index = found + needle.size
        }
        return count
    }

    private fun indexOfNulTerminated(haystack: ByteArray, needle: ByteArray, start: Int): Int? {
        if (needle.isEmpty()) return null
        val lastStart = haystack.size - needle.size
        var i = start
        while (i <= lastStart) {
            if (matchesNulTerminated(haystack, needle, i)) return i
            i += 1
        }
        return null
    }

    private fun matchesNulTerminated(haystack: ByteArray, needle: ByteArray, index: Int): Boolean {
        val after = index + needle.size
        if (index > 0 && haystack[index - 1] != 0.toByte()) return false
        if (after < haystack.size && haystack[after] != 0.toByte()) return false
        for (offset in needle.indices) {
            if (haystack[index + offset] != needle[offset]) return false
        }
        return true
    }
}
