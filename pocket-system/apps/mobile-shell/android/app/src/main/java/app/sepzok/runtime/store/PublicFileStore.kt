package app.sepzok.runtime.store

import android.content.ContentValues
import android.content.Context
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.OutputStream
import java.util.UUID

/**
 * Write a host file into the public Downloads/随造 folder.
 * SPA talks via [SepzokAndroid.savePublicFileRpc] in begin / append / finish chunks
 * so a large gzip never crosses the JS bridge in one shot.
 */
class PublicFileStore(
    private val context: Context,
) {
    private val lock = Any()
    private var session: Session? = null

    fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "available" ->
                    ok(JSONObject().put("save", true).put("folder", FOLDER))
                "begin" -> ok(begin(body))
                "append" -> ok(append(body))
                "finish" -> ok(finish(body))
                "cancel" -> ok(cancel(body))
                else -> err(400, "未知保存方法：$method")
            }
        } catch (e: PublicFileException) {
            err(e.status, e.message ?: "存不到这台手机")
        } catch (_: Throwable) {
            err(500, "存不到这台手机")
        }
    }

    private fun begin(body: JSONObject): JSONObject {
        val name = sanitizeFileName(body.optString("name", ""))
        val mime =
            body.optString("mimeType", "application/octet-stream")
                .trim()
                .ifEmpty { "application/octet-stream" }
        synchronized(lock) {
            session?.let { abandon(it) }
            val dir = File(context.cacheDir, TEMP_DIR).apply { mkdirs() }
            val pending = if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) pendingDirectory() else null
            prepareDirectory(dir, pending)
            val temp = File(dir, "${UUID.randomUUID()}-$name")
            FileOutputStream(temp).use { }
            val next =
                Session(
                    id = UUID.randomUUID().toString(),
                    name = name,
                    mime = mime,
                    temp = temp,
                    backup = body.optBoolean("backupZip", false) && mime == "application/zip" && name.endsWith(".zip"),
                )
            session = next
            return JSONObject().put("id", next.id)
        }
    }

    private fun append(body: JSONObject): JSONObject {
        val id = body.optString("id", "").trim()
        val b64 = body.optString("base64", "")
        if (id.isEmpty()) throw PublicFileException(400, "缺少保存会话")
        if (b64.isEmpty()) throw PublicFileException(400, "缺少文件内容")
        val bytes =
            try {
                Base64.decode(b64, Base64.DEFAULT)
            } catch (_: Exception) {
                throw PublicFileException(400, "文件内容无效")
            }
        if (bytes.isEmpty()) throw PublicFileException(400, "文件内容为空")
        if (bytes.size > MAX_CHUNK_BYTES) {
            throw PublicFileException(413, "这一段太大")
        }
        synchronized(lock) {
            val current = session ?: throw PublicFileException(404, "保存会话已结束")
            if (current.id != id) throw PublicFileException(404, "保存会话已结束")
            val next = current.bytes + bytes.size
            if (current.temp.length() != current.bytes) {
                abandon(current)
                session = null
                throw PublicFileException(500, "临时文件不完整，请重新导出")
            }
            if (!fits(next, current.backup, current.temp.usableSpace, bytes.size)) {
                abandon(current)
                session = null
                throw PublicFileException(413, if (current.backup) "空间不足，请分批导出" else "文件太大")
            }
            FileOutputStream(current.temp, true).use { it.write(bytes) }
            current.bytes += bytes.size
            return JSONObject().put("ok", true).put("bytes", current.bytes)
        }
    }

    private fun finish(body: JSONObject): JSONObject {
        val id = body.optString("id", "").trim()
        if (id.isEmpty()) throw PublicFileException(400, "缺少保存会话")
        val current: Session
        synchronized(lock) {
            val found = session ?: throw PublicFileException(404, "保存会话已结束")
            if (found.id != id) throw PublicFileException(404, "保存会话已结束")
            session = null
            current = found
        }
        try {
            publish(current)
        } finally {
            current.temp.delete()
        }
        return JSONObject()
            .put("name", current.name)
            .put("where", "downloads")
            .put("folder", FOLDER)
    }

    private fun cancel(body: JSONObject): JSONObject {
        val id = body.optString("id", "").trim()
        synchronized(lock) {
            val current = session
            if (current != null && (id.isEmpty() || current.id == id)) {
                abandon(current)
                session = null
            }
        }
        return JSONObject().put("ok", true)
    }

    private fun pendingDirectory() =
        File(File(context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), FOLDER), ".sepzok-publish")

    private fun publish(current: Session) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val values = ContentValues()
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, current.name)
            values.put(MediaStore.MediaColumns.MIME_TYPE, current.mime)
            values.put(MediaStore.MediaColumns.IS_PENDING, 1)
            values.put(
                MediaStore.MediaColumns.RELATIVE_PATH,
                Environment.DIRECTORY_DOWNLOADS + "/" + FOLDER,
            )
            val uri =
                context.contentResolver.insert(
                    MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                    values,
                ) ?: throw PublicFileException(500, "存不到这台手机")
            try {
                context.contentResolver.openOutputStream(uri)?.use { out ->
                    copyChecked(current.temp, current.bytes, out)
                } ?: throw PublicFileException(500, "存不到这台手机")
                val done = ContentValues()
                done.put(MediaStore.MediaColumns.IS_PENDING, 0)
                if (context.contentResolver.update(uri, done, null, null) != 1) {
                    throw PublicFileException(500, "存不到这台手机")
                }
            } catch (e: Throwable) {
                try {
                    context.contentResolver.delete(uri, null, null)
                } catch (_: Throwable) {
                }
                if (e is PublicFileException) throw e
                throw PublicFileException(500, "存不到这台手机")
            }
            return
        }
        val dir = File(context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), FOLDER)
        if (!dir.exists() && !dir.mkdirs()) {
            throw PublicFileException(500, "存不到这台手机")
        }
        val staging = pendingDirectory()
        if (!staging.exists() && !staging.mkdirs()) throw PublicFileException(500, "存不到这台手机")
        val pending = File.createTempFile(".sepzok-", ".tmp", staging)
        try {
            FileOutputStream(pending).use { copyChecked(current.temp, current.bytes, it) }
            if (!pending.renameTo(File(dir, current.name))) throw PublicFileException(500, "存不到这台手机")
        } finally {
            pending.delete()
        }
    }

    private fun abandon(current: Session) {
        try {
            current.temp.delete()
        } catch (_: Throwable) {
        }
    }

    private class Session(
        val id: String,
        val name: String,
        val mime: String,
        val temp: File,
        val backup: Boolean,
        var bytes: Long = 0,
    )

    class PublicFileException(val status: Int, message: String) : Exception(message)

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(status: Int, message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()

    companion object {
        const val FOLDER = "随造"
        const val TEMP_DIR = "public-save"
        const val MAX_CHUNK_BYTES = 256 * 1024
        const val MAX_TOTAL_BYTES = 64L * 1024 * 1024

        private var prepared = false

        // The first session after process death reclaims abandoned transfers.
        // Subsequent sessions must not unlink files still being published.
        @Synchronized
        internal fun prepareDirectory(dir: File, pending: File?) {
            if (prepared) return
            dir.listFiles()?.filter { it.isFile }?.forEach { it.delete() }
            pending?.listFiles()?.filter { it.isFile && it.name.startsWith(".sepzok-") && it.name.endsWith(".tmp") }
                ?.forEach { it.delete() }
            prepared = true
        }

        internal fun fits(next: Long, backup: Boolean, free: Long, incoming: Int): Boolean {
            // Downloads may share the cache volume. Reserve a second copy for publication.
            return if (backup) next < 0xffffffffL && free >= next + incoming else next <= MAX_TOTAL_BYTES
        }

        internal fun copyChecked(file: File, expected: Long, output: OutputStream) {
            if (file.length() != expected || FileInputStream(file).use { it.copyTo(output) } != expected) {
                throw PublicFileException(500, "临时文件不完整，请重新导出")
            }
        }

        fun sanitizeFileName(raw: String): String {
            val base =
                raw.trim()
                    .replace(Regex("[\\\\/:*?\"<>|]"), "_")
                    .replace("..", "_")
            return base.take(120).ifEmpty { "pocket-backup.gz" }
        }
    }
}
