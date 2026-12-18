package app.sepzok.runtime.store

import android.content.ContentValues
import android.content.Context
import android.media.MediaScannerConnection
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.util.UUID

/**
 * Save a light-app file onto this phone.
 * Image → Pictures/随造, video → Movies/随造, else Downloads/随造.
 * SPA talks via [SepzokAndroid.saveUserFileRpc] in begin / append / finish chunks.
 */
class UserFileStore(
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
                    ok(
                        JSONObject()
                            .put("save", true)
                            .put("folder", FOLDER)
                            .put("maxBytes", MAX_TOTAL_BYTES)
                            .put("chunkBytes", MAX_CHUNK_BYTES),
                    )
                "begin" -> ok(begin(body))
                "append" -> ok(append(body))
                "finish" -> ok(finish(body))
                "cancel" -> ok(cancel(body))
                else -> err(400, "未知保存方法：$method")
            }
        } catch (e: UserFileException) {
            err(e.status, e.message ?: "存不到这台手机")
        } catch (_: Throwable) {
            err(500, "存不到这台手机")
        }
    }

    private fun begin(body: JSONObject): JSONObject {
        if (body.has("dest") || body.has("where") || body.has("folder")) {
            throw UserFileException(400, "保存位置由宿主按类型决定")
        }
        val name = sanitizeFileName(body.optString("name", ""))
        val mime =
            body.optString("mimeType", "application/octet-stream")
                .trim()
                .ifEmpty { "application/octet-stream" }
                .lowercase()
        val dest = destForMime(mime)
        synchronized(lock) {
            session?.let { abandon(it) }
            val dir = File(context.cacheDir, TEMP_DIR).apply { mkdirs() }
            val temp = File(dir, "${UUID.randomUUID()}-$name")
            FileOutputStream(temp).use { }
            val next =
                Session(
                    id = UUID.randomUUID().toString(),
                    name = name,
                    mime = mime,
                    dest = dest,
                    temp = temp,
                )
            session = next
            return JSONObject().put("id", next.id)
        }
    }

    private fun append(body: JSONObject): JSONObject {
        val id = body.optString("id", "").trim()
        val b64 = body.optString("base64", "")
        if (id.isEmpty()) throw UserFileException(400, "缺少保存会话")
        if (b64.isEmpty()) throw UserFileException(400, "缺少文件内容")
        val bytes =
            try {
                Base64.decode(b64, Base64.DEFAULT)
            } catch (_: Exception) {
                throw UserFileException(400, "文件内容无效")
            }
        if (bytes.isEmpty()) throw UserFileException(400, "文件内容为空")
        if (bytes.size > MAX_CHUNK_BYTES) {
            throw UserFileException(413, "这一段太大")
        }
        synchronized(lock) {
            val current = session ?: throw UserFileException(404, "保存会话已结束")
            if (current.id != id) throw UserFileException(404, "保存会话已结束")
            if (current.bytes + bytes.size > MAX_TOTAL_BYTES) {
                abandon(current)
                session = null
                throw UserFileException(413, "文件太大")
            }
            FileOutputStream(current.temp, true).use { it.write(bytes) }
            current.bytes += bytes.size
            return JSONObject().put("ok", true).put("bytes", current.bytes)
        }
    }

    private fun finish(body: JSONObject): JSONObject {
        val id = body.optString("id", "").trim()
        if (id.isEmpty()) throw UserFileException(400, "缺少保存会话")
        val current: Session
        synchronized(lock) {
            val found = session ?: throw UserFileException(404, "保存会话已结束")
            if (found.id != id) throw UserFileException(404, "保存会话已结束")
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
            .put("where", current.dest)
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

    private fun publish(current: Session) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            publishMediaStore(current)
            return
        }
        val type =
            when (current.dest) {
                "pictures" -> Environment.DIRECTORY_PICTURES
                "movies" -> Environment.DIRECTORY_MOVIES
                else -> Environment.DIRECTORY_DOWNLOADS
            }
        val dir = File(context.getExternalFilesDir(type), FOLDER)
        if (!dir.exists() && !dir.mkdirs()) {
            throw UserFileException(500, "存不到这台手机")
        }
        val dest = File(dir, current.name)
        FileInputStream(current.temp).use { input ->
            FileOutputStream(dest).use { input.copyTo(it) }
        }
        MediaScannerConnection.scanFile(
            context,
            arrayOf(dest.absolutePath),
            arrayOf(current.mime),
            null,
        )
    }

    private fun publishMediaStore(current: Session) {
        val values = ContentValues()
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, current.name)
        values.put(MediaStore.MediaColumns.MIME_TYPE, current.mime)
        values.put(MediaStore.MediaColumns.IS_PENDING, 1)
        val collection =
            when (current.dest) {
                "pictures" -> {
                    values.put(
                        MediaStore.MediaColumns.RELATIVE_PATH,
                        Environment.DIRECTORY_PICTURES + "/" + FOLDER,
                    )
                    MediaStore.Images.Media.EXTERNAL_CONTENT_URI
                }
                "movies" -> {
                    values.put(
                        MediaStore.MediaColumns.RELATIVE_PATH,
                        Environment.DIRECTORY_MOVIES + "/" + FOLDER,
                    )
                    MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                }
                else -> {
                    values.put(
                        MediaStore.MediaColumns.RELATIVE_PATH,
                        Environment.DIRECTORY_DOWNLOADS + "/" + FOLDER,
                    )
                    MediaStore.Downloads.EXTERNAL_CONTENT_URI
                }
            }
        val uri =
            context.contentResolver.insert(collection, values)
                ?: throw UserFileException(500, "存不到这台手机")
        try {
            context.contentResolver.openOutputStream(uri)?.use { out ->
                FileInputStream(current.temp).use { it.copyTo(out) }
            } ?: throw UserFileException(500, "存不到这台手机")
            val done = ContentValues()
            done.put(MediaStore.MediaColumns.IS_PENDING, 0)
            context.contentResolver.update(uri, done, null, null)
        } catch (e: Throwable) {
            try {
                context.contentResolver.delete(uri, null, null)
            } catch (_: Throwable) {
            }
            if (e is UserFileException) throw e
            throw UserFileException(500, "存不到这台手机")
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
        val dest: String,
        val temp: File,
        var bytes: Long = 0,
    )

    class UserFileException(val status: Int, message: String) : Exception(message)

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
        const val TEMP_DIR = "user-save"
        const val MAX_CHUNK_BYTES = 256 * 1024
        const val MAX_TOTAL_BYTES = 64L * 1024 * 1024

        fun destForMime(mimeType: String): String {
            val mime = mimeType.trim().lowercase()
            return when {
                mime.startsWith("image/") -> "pictures"
                mime.startsWith("video/") -> "movies"
                else -> "downloads"
            }
        }

        fun sanitizeFileName(raw: String): String {
            val base =
                raw.trim()
                    .replace(Regex("[\\\\/:*?\"<>|]"), "_")
                    .replace("..", "_")
            return base.take(120).ifEmpty { "file" }
        }
    }
}
