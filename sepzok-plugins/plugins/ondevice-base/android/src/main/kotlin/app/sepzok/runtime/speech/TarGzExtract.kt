package app.sepzok.runtime.speech

import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.compressors.gzip.GzipCompressorInputStream
import java.io.BufferedInputStream
import java.io.File

object TarGzExtract {
    fun extract(archive: File, destDir: File) {
        destDir.mkdirs()
        val input =
            TarArchiveInputStream(
                GzipCompressorInputStream(BufferedInputStream(archive.inputStream())),
            )
        input.use { tar ->
            while (true) {
                val entry = tar.nextEntry ?: break
                val out = SafeArchivePaths.resolveEntryFile(destDir, entry.name)
                if (entry.isDirectory) {
                    out.mkdirs()
                    continue
                }
                out.parentFile?.mkdirs()
                out.outputStream().use { tar.copyTo(it) }
            }
        }
    }
}
