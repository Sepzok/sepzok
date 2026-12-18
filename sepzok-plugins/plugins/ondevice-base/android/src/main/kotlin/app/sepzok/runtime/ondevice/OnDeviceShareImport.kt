package app.sepzok.runtime.ondevice

import android.content.Context
import android.net.Uri
import android.os.ParcelFileDescriptor
import app.sepzok.plugin.OnDeviceHostFlags
import app.sepzok.plugin.LlmSharedWeight
import app.sepzok.plugin.ImageEngine
import app.sepzok.plugin.ToolModelBridge
import app.sepzok.plugin.ChatEngine
import app.sepzok.plugin.SpeechEngine
import java.io.File
import java.io.FileNotFoundException

/**
 * Player-only: engines may copy `.so` from the official host library.
 * LLM weights attach as a read-only fd (no second GGUF in filesDir).
 */
object OnDeviceShareImport {
    class SharedWeight(
        override val fdPath: String,
        private val pfd: ParcelFileDescriptor,
    ) : LlmSharedWeight {
        override fun close() {
            try {
                pfd.close()
            } catch (_: Throwable) {
            }
        }
    }
    fun tryImportEngine(
        context: Context,
        onProgress: (received: Long, total: Long) -> Unit = { _, _ -> },
    ): Boolean {
        if (!OnDeviceHostFlags.player) return false
        val rel = SpeechEngine.installRelDir ?: return false
        if (SpeechEngine.isInstalled(context)) return true
        return importInto(
            context,
            OnDeviceShareContract.KIND_ENGINE,
            SpeechEngine.PACK_ID,
            rel,
            onProgress,
        ) && SpeechEngine.isInstalled(context)
    }

    fun tryImportImageEngine(
        context: Context,
        onProgress: (received: Long, total: Long) -> Unit = { _, _ -> },
    ): Boolean {
        if (!OnDeviceHostFlags.player) return false
        val rel = ImageEngine.installRelDir ?: return false
        if (ImageEngine.isInstalled(context)) return true
        return importInto(
            context,
            OnDeviceShareContract.KIND_IMAGE_ENGINE,
            ImageEngine.PACK_ID,
            rel,
            onProgress,
        ) && ImageEngine.isInstalled(context)
    }

    fun tryImportLlmEngine(
        context: Context,
        onProgress: (received: Long, total: Long) -> Unit = { _, _ -> },
    ): Boolean {
        if (!OnDeviceHostFlags.player) return false
        val rel = ChatEngine.installRelDir ?: return false
        if (ChatEngine.isInstalled(context)) return true
        return importInto(
            context,
            OnDeviceShareContract.KIND_LLM_ENGINE,
            ChatEngine.PACK_ID,
            rel,
            onProgress,
        ) && ChatEngine.isInstalled(context)
    }

    fun tryImportNeedleEngine(
        context: Context,
        onProgress: (received: Long, total: Long) -> Unit = { _, _ -> },
    ): Boolean {
        if (!OnDeviceHostFlags.player) return false
        val rel = ToolModelBridge.installRelDir ?: return false
        if (ToolModelBridge.isInstalled(context)) return true
        return importInto(
            context,
            OnDeviceShareContract.KIND_NEEDLE_ENGINE,
            ToolModelBridge.PACK_ID,
            rel,
            onProgress,
        ) && ToolModelBridge.isInstalled(context)
    }

    fun tryImportSpeechPack(
        context: Context,
        packId: String,
        onProgress: (received: Long, total: Long) -> Unit = { _, _ -> },
    ): Boolean {
        if (!OnDeviceHostFlags.player) return false
        val id = packId.trim()
        if (id.isEmpty()) return false
        if (OnDeviceShareContract.normalizeRelPath("speech-packs/$id") == null) return false
        val dest = File(context.filesDir, "speech-packs/$id")
        if (File(dest, ".installed").isFile) return true
        return importInto(
            context,
            OnDeviceShareContract.KIND_SPEECH,
            id,
            "speech-packs/$id",
            onProgress,
        ) && File(dest, ".installed").isFile
    }

    fun tryImportFirstSpeechPack(context: Context, prefix: String): String? {
        if (!OnDeviceHostFlags.player) return null
        val id =
            queryEntries(context)
                ?.firstOrNull {
                    it.kind == OnDeviceShareContract.KIND_SPEECH && it.id.startsWith(prefix)
                }
                ?.id
                ?: return null
        return if (tryImportSpeechPack(context, id)) id else null
    }

    @Suppress("UNUSED_PARAMETER")
    fun tryImportLlm(
        context: Context,
        spec: OnDevicePackSpec,
        onProgress: (received: Long, total: Long) -> Unit = { _, _ -> },
    ): Boolean {
        if (!OnDeviceHostFlags.player) return false
        val id = spec.id.trim()
        if (id.isEmpty()) return false
        if (OnDeviceShareContract.normalizeRelPath("ondevice-models/$id") == null) return false
        val file =
            spec.files.firstOrNull {
                it.path.endsWith(".gguf", ignoreCase = true) ||
                    it.path.endsWith(".cact", ignoreCase = true)
            } ?: return false
        val expected = spec.markerText.trim()
        if (expected.isEmpty()) return false
        val attached = tryOpenLlmWeight(context, id, file.path, expected)
        if (attached != null) {
            attached.close()
            return true
        }
        return false
    }

    fun tryOpenLlmWeight(
        context: Context,
        modelId: String,
        fileName: String,
        sha256: String,
    ): SharedWeight? {
        if (!OnDeviceHostFlags.player) return null
        val host = OnDeviceHostTrust.resolveTrustedHost(context) ?: return null
        val id = modelId.trim()
        val name = fileName.trim()
        val expected = sha256.trim().lowercase()
        if (id.isEmpty() || name.isEmpty() || expected.isEmpty()) return null
        val rel = "ondevice-models/$id/$name"
        return openTrustedFile(context, host.authority, rel, expected)
    }

    private fun importInto(
        context: Context,
        kind: String,
        id: String,
        destRelDir: String,
        onProgress: (received: Long, total: Long) -> Unit,
    ): Boolean {
        val app = context.applicationContext
        val entries =
            queryEntries(app)?.filter { it.kind == kind && it.id == id }.orEmpty()
        if (entries.isEmpty()) return false
        return try {
            OnDeviceShareContract.installInto(app.filesDir, destRelDir, entries, { rel ->
                openShared(app, rel)
            }, onProgress)
        } catch (e: Throwable) {
            OnDeviceRuntimeLog.warn("share", "import failed kind=$kind id=$id", e)
            false
        }
    }

    private fun openTrustedFile(
        context: Context,
        authority: String,
        relPath: String,
        expectedSha256: String,
    ): SharedWeight? {
        val pfd =
            try {
                context.contentResolver.openFileDescriptor(sharedUri(authority, relPath), "r")
            } catch (e: Throwable) {
                OnDeviceRuntimeLog.warn("share", "open fd failed $relPath", e)
                null
            } ?: return null
        return try {
            val hex = sha256Pfd(pfd)
            if (!hex.equals(expectedSha256, ignoreCase = true)) {
                pfd.close()
                OnDeviceRuntimeLog.warn("share", "sha256 mismatch $relPath")
                return null
            }
            android.system.Os.lseek(pfd.fileDescriptor, 0, android.system.OsConstants.SEEK_SET)
            SharedWeight("/proc/self/fd/${pfd.fd}", pfd)
        } catch (e: Throwable) {
            try {
                pfd.close()
            } catch (_: Throwable) {
            }
            OnDeviceRuntimeLog.warn("share", "hash fd failed $relPath", e)
            null
        }
    }

    private fun sha256Pfd(pfd: ParcelFileDescriptor): String {
        java.io.FileInputStream(pfd.fileDescriptor).use { input ->
            val digest = java.security.MessageDigest.getInstance("SHA-256")
            val buf = ByteArray(64 * 1024)
            while (true) {
                val n = input.read(buf)
                if (n <= 0) break
                digest.update(buf, 0, n)
            }
            return digest.digest().joinToString("") { b -> "%02x".format(b) }
        }
    }

    private fun sharedUri(authority: String, relPath: String): Uri {
        val builder =
            Uri.Builder()
                .scheme("content")
                .authority(authority)
                .appendPath("file")
        for (part in relPath.split('/')) {
            if (part.isNotEmpty()) builder.appendPath(part)
        }
        return builder.build()
    }

    private fun queryEntries(context: Context): List<OnDeviceShareContract.CatalogEntry>? {
        val host = OnDeviceHostTrust.resolveTrustedHost(context) ?: return null
        val uri =
            Uri.Builder()
                .scheme("content")
                .authority(host.authority)
                .appendPath("catalog")
                .build()
        return try {
            context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                val kindIdx = cursor.getColumnIndex(OnDeviceShareContract.COL_KIND)
                val idIdx = cursor.getColumnIndex(OnDeviceShareContract.COL_ID)
                val relIdx = cursor.getColumnIndex(OnDeviceShareContract.COL_REL_PATH)
                val bytesIdx = cursor.getColumnIndex(OnDeviceShareContract.COL_BYTES)
                if (kindIdx < 0 || idIdx < 0 || relIdx < 0 || bytesIdx < 0) {
                    return@use emptyList()
                }
                val out = mutableListOf<OnDeviceShareContract.CatalogEntry>()
                while (cursor.moveToNext()) {
                    out.add(
                        OnDeviceShareContract.CatalogEntry(
                            kind = cursor.getString(kindIdx).orEmpty(),
                            id = cursor.getString(idIdx).orEmpty(),
                            relPath = cursor.getString(relIdx).orEmpty(),
                            bytes = cursor.getLong(bytesIdx),
                        ),
                    )
                }
                out
            }
        } catch (e: SecurityException) {
            OnDeviceRuntimeLog.warn("share", "catalog denied", e)
            null
        } catch (e: Throwable) {
            OnDeviceRuntimeLog.warn("share", "catalog unavailable", e)
            null
        }
    }

    private fun openShared(context: Context, relPath: String): java.io.InputStream {
        val host = OnDeviceHostTrust.resolveTrustedHost(context)
            ?: throw FileNotFoundException(relPath)
        return context.contentResolver.openInputStream(sharedUri(host.authority, relPath))
            ?: throw FileNotFoundException(relPath)
    }
}
