package app.sepzok.runtime.speech

import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.compressors.bzip2.BZip2CompressorInputStream
import java.io.BufferedInputStream
import java.io.File

object TarBzExtract {
    fun extract(archive: File, destDir: File) {
        destDir.mkdirs()
        val input =
            TarArchiveInputStream(
                BZip2CompressorInputStream(BufferedInputStream(archive.inputStream())),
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
