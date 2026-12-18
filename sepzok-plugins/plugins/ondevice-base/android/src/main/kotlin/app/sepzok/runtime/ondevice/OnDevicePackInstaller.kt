package app.sepzok.runtime.ondevice

import app.sepzok.plugin.OnDeviceHttp
import app.sepzok.runtime.speech.TarBzExtract
import app.sepzok.runtime.speech.TarGzExtract
import app.sepzok.runtime.speech.ZipExtract
import java.io.File
import java.io.InterruptedIOException
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import okhttp3.OkHttpClient
import okhttp3.Request

/** Shared download → SHA → extract/copy → rename → .installed. Domain cores only load after this. */
object OnDevicePackInstaller {
    private val http: OkHttpClient by lazy {
        val builder = OkHttpClient.Builder()
        OnDeviceHttp.interceptor?.let { builder.addInterceptor(it) }
        builder.build()
    }
    private val activeCalls = ConcurrentHashMap<String, okhttp3.Call>()
    private val canceledIds = ConcurrentHashMap.newKeySet<String>()
    private val inFlight = ConcurrentHashMap.newKeySet<String>()

    private val defaultFetcher =
        OnDevicePackFetcher { url, dest, isCanceled, onProgress ->
            fetchHttp(url, dest, isCanceled, onProgress)
        }

    @Volatile
    var fetcherOverride: OnDevicePackFetcher? = null

    fun expectedMarker(spec: OnDevicePackSpec): String =
        spec.markerText.ifBlank { spec.files.joinToString(",") { it.sha256.trim() } }

    fun installedMarkerMatches(root: File, expected: String): Boolean {
        val marker = File(root, ".installed")
        if (!marker.isFile) return false
        val want = expected.trim()
        if (want.isEmpty()) return true
        return try {
            marker.readText().trim() == want
        } catch (_: Exception) {
            false
        }
    }

    fun isInstalled(filesDir: File, spec: OnDevicePackSpec): Boolean {
        val root = File(filesDir, spec.installRelDir)
        if (!installedMarkerMatches(root, expectedMarker(spec))) return false
        return when (spec.layout) {
            OnDevicePackLayout.ARCHIVE ->
                spec.requiredAfterExtract.all { File(root, it).isFile }
            OnDevicePackLayout.FILES ->
                spec.files.all { file -> File(root, file.path).isFile }
        }
    }

    fun remove(filesDir: File, spec: OnDevicePackSpec) {
        cancel(spec.id)
        File(filesDir, spec.installRelDir).deleteRecursively()
    }

    fun cancel(packId: String) {
        val id = packId.trim()
        if (id.isEmpty()) return
        canceledIds.add(id)
        activeCalls.remove(id)?.cancel()
    }

    fun cancelAll() {
        val ids = (inFlight + activeCalls.keys).toSet()
        for (id in ids) cancel(id)
    }

    fun downloadAndInstall(
        filesDir: File,
        spec: OnDevicePackSpec,
        isCanceled: () -> Boolean = { false },
        onProgress: (received: Long, total: Long) -> Unit = { _, _ -> },
    ) {
        if (spec.id.isBlank() || spec.installRelDir.isBlank() || spec.files.isEmpty()) {
            throw OnDevicePackException(400, "缺少本机能力包", "unknown_pack")
        }
        canceledIds.remove(spec.id)
        inFlight.add(spec.id)
        val destDir = File(filesDir, spec.installRelDir)
        destDir.parentFile?.mkdirs()
        val tmp = File(destDir.parentFile, "${destDir.name}.download")
        try {
            ensureFreeSpace(filesDir, spec.minAvailMb)
            if (tmp.exists()) tmp.deleteRecursively()
            if (!tmp.mkdirs()) {
                throw OnDevicePackException(500, "安装失败，请再试。", "install_failed")
            }
            activePackId.set(spec.id)
            when (spec.layout) {
                OnDevicePackLayout.ARCHIVE -> installArchive(spec, tmp, isCanceled, onProgress)
                OnDevicePackLayout.FILES -> installFiles(spec, tmp, isCanceled, onProgress)
            }
            val marker = expectedMarker(spec)
            if (destDir.exists()) destDir.deleteRecursively()
            if (!tmp.renameTo(destDir)) {
                destDir.deleteRecursively()
                tmp.copyRecursively(destDir, overwrite = true)
                tmp.deleteRecursively()
            }
            if (!destDir.isDirectory) {
                throw OnDevicePackException(500, "安装失败，请再试。", "install_failed")
            }
            File(destDir, ".installed").writeText(marker)
        } catch (e: Throwable) {
            tmp.deleteRecursively()
            throw e
        } finally {
            inFlight.remove(spec.id)
            activePackId.remove()
            activeCalls.remove(spec.id)
        }
    }

    private fun installArchive(
        spec: OnDevicePackSpec,
        tmp: File,
        isCanceled: () -> Boolean,
        onProgress: (received: Long, total: Long) -> Unit,
    ) {
        val archiveFile = spec.files.first()
        val archive = File(tmp, archiveFile.path.ifBlank { "${spec.id}.archive" })
        fetchFirstOk(spec.id, archiveFile, archive, isCanceled, onProgress)
        if (archiveFile.sha256.isNotBlank()) verifySha256(archive, archiveFile.sha256)
        extractArchive(archive, tmp, spec.extractKeepPrefixes)
        archive.delete()
        for (rel in spec.requiredAfterExtract) {
            if (!File(tmp, rel).isFile) {
                throw OnDevicePackException(500, "文件不完整，请再试一次。", "bad_archive")
            }
        }
    }

    private fun installFiles(
        spec: OnDevicePackSpec,
        tmp: File,
        isCanceled: () -> Boolean,
        onProgress: (received: Long, total: Long) -> Unit,
    ) {
        val totalBytes = spec.files.sumOf { it.sizeBytes.coerceAtLeast(0L) }.coerceAtLeast(spec.bytes)
        var receivedOverall = 0L
        onProgress(0, totalBytes.coerceAtLeast(1L))
        for (file in spec.files) {
            val dest = File(tmp, file.path)
            dest.parentFile?.mkdirs()
            val base = receivedOverall
            fetchFirstOk(spec.id, file, dest, isCanceled) { received, _ ->
                onProgress(base + received, totalBytes.coerceAtLeast(1L))
            }
            if (file.sha256.isNotBlank()) verifySha256(dest, file.sha256)
            receivedOverall += file.sizeBytes.coerceAtLeast(dest.length())
        }
        onProgress(totalBytes.coerceAtLeast(receivedOverall), totalBytes.coerceAtLeast(1L))
    }

    private fun fetchFirstOk(
        packId: String,
        file: OnDevicePackFile,
        dest: File,
        isCanceled: () -> Boolean,
        onProgress: (received: Long, total: Long) -> Unit,
    ) {
        var lastError: Exception? = null
        for (url in file.urls) {
            if (!OnDevicePackHosts.isAllowedUrl(url)) {
                lastError = OnDevicePackException(400, "文件来源不可用", "host_not_allowed")
                continue
            }
            try {
                if (stopped(packId, isCanceled)) throw InterruptedIOException("Canceled")
                fetcherFor().fetch(url, dest, {
                    stopped(packId, isCanceled)
                }, onProgress)
                return
            } catch (e: InterruptedIOException) {
                dest.delete()
                throw e
            } catch (e: Throwable) {
                dest.delete()
                lastError = e as? Exception ?: Exception(e.message ?: "download failed")
            }
        }
        throw lastError ?: OnDevicePackException(502, "准备失败，请重试。")
    }

    private fun fetcherFor(): OnDevicePackFetcher = fetcherOverride ?: defaultFetcher

    private fun fetchHttp(
        url: String,
        dest: File,
        isCanceled: () -> Boolean,
        onProgress: (received: Long, total: Long) -> Unit,
    ) {
        val req = Request.Builder().url(url).get().build()
        val call = http.newCall(req)
        val packId = activePackId.get()
        if (packId != null) activeCalls[packId] = call
        try {
            call.execute().use { resp ->
                if (stopped(packId, isCanceled)) {
                    dest.delete()
                    throw InterruptedIOException("Canceled")
                }
                if (!resp.isSuccessful) {
                    dest.delete()
                    throw OnDevicePackException(502, "准备失败，请重试。", "http_${resp.code}")
                }
                val body = resp.body ?: throw OnDevicePackException(502, "准备失败，请重试。")
                val total = body.contentLength().takeIf { it > 0 } ?: dest.length()
                dest.parentFile?.mkdirs()
                body.byteStream().use { input ->
                    dest.outputStream().use { out ->
                        val buf = ByteArray(64 * 1024)
                        var received = 0L
                        while (true) {
                            if (stopped(packId, isCanceled)) {
                                dest.delete()
                                throw InterruptedIOException("Canceled")
                            }
                            val n = input.read(buf)
                            if (n <= 0) break
                            out.write(buf, 0, n)
                            received += n
                            onProgress(received, if (total > 0) total else received)
                        }
                    }
                }
            }
        } finally {
            if (packId != null && activeCalls[packId] === call) activeCalls.remove(packId)
        }
    }

    private val activePackId = ThreadLocal<String>()

    fun extractArchive(
        archive: File,
        destDir: File,
        keepPrefixes: List<String> = emptyList(),
    ) {
        val name = archive.name.lowercase()
        when {
            name.endsWith(".zip") || name.endsWith(".aar") -> {
                val keep =
                    if (keepPrefixes.isEmpty()) {
                        null
                    } else {
                        { entryName: String ->
                            keepPrefixes.any { prefix ->
                                entryName == prefix ||
                                    entryName == "$prefix/" ||
                                    entryName.startsWith("$prefix/")
                            }
                        }
                    }
                ZipExtract.unzip(archive, destDir, keep)
            }
            name.endsWith(".tar.bz2") || name.endsWith(".tbz2") -> TarBzExtract.extract(archive, destDir)
            name.endsWith(".tar.gz") || name.endsWith(".tgz") -> TarGzExtract.extract(archive, destDir)
            else -> throw OnDevicePackException(400, "不支持的压缩格式", "bad_archive")
        }
    }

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

    fun verifySha256(file: File, expected: String) {
        val hex = sha256Hex(file)
        if (!hex.equals(expected.trim(), ignoreCase = true)) {
            file.delete()
            throw OnDevicePackException(400, "文件不完整，请再试一次。", "sha256_mismatch")
        }
    }

    fun tryImport(
        context: android.content.Context,
        spec: OnDevicePackSpec,
        onProgress: (received: Long, total: Long) -> Unit = { _, _ -> },
    ): Boolean {
        val kind = spec.shareKind ?: return false
        return when (kind) {
            OnDeviceShareContract.KIND_ENGINE ->
                OnDeviceShareImport.tryImportEngine(context, onProgress)
            OnDeviceShareContract.KIND_IMAGE_ENGINE ->
                OnDeviceShareImport.tryImportImageEngine(context, onProgress)
            OnDeviceShareContract.KIND_LLM_ENGINE ->
                OnDeviceShareImport.tryImportLlmEngine(context, onProgress)
            OnDeviceShareContract.KIND_NEEDLE_ENGINE ->
                OnDeviceShareImport.tryImportNeedleEngine(context, onProgress)
            OnDeviceShareContract.KIND_SPEECH ->
                OnDeviceShareImport.tryImportSpeechPack(context, spec.id, onProgress)
            OnDeviceShareContract.KIND_LLM ->
                OnDeviceShareImport.tryImportLlm(context, spec, onProgress)
            else -> false
        }
    }

    private fun stopped(packId: String?, isCanceled: () -> Boolean): Boolean =
        isCanceled() || Thread.interrupted() || (packId != null && canceledIds.contains(packId))

    private fun ensureFreeSpace(filesDir: File, minAvailMb: Long) {
        if (minAvailMb <= 0) return
        val availMb = filesDir.usableSpace / (1024 * 1024)
        if (availMb < minAvailMb) {
            throw OnDevicePackException(507, "存储空间不足，请清理后再试。", "low_storage")
        }
    }
}
