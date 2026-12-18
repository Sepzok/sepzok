package app.sepzok.runtime.speech

import java.io.File
import java.util.zip.ZipFile

object ZipExtract {
    /**
     * Use [ZipFile] (central directory), not ZipInputStream.
     * Instruct packs append `lib/` onto a 1.3GB model zip; streaming parse can
     * stop after the model entries and leave the runtime missing.
     */
    fun unzip(
        archive: File,
        destDir: File,
        keepEntry: ((String) -> Boolean)? = null,
    ) {
        destDir.mkdirs()
        ZipFile(archive).use { zip ->
            val entries = zip.entries()
            while (entries.hasMoreElements()) {
                val entry = entries.nextElement()
                if (keepEntry != null && !keepEntry(entry.name)) continue
                val out = SafeArchivePaths.resolveEntryFile(destDir, entry.name)
                if (entry.isDirectory) {
                    out.mkdirs()
                    continue
                }
                out.parentFile?.mkdirs()
                zip.getInputStream(entry).use { input ->
                    out.outputStream().use { input.copyTo(it) }
                }
            }
        }
    }
}
