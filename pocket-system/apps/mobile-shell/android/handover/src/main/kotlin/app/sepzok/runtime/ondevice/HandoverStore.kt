package app.sepzok.runtime.ondevice

import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.util.Base64
import java.util.UUID

/**
 * Chunked write of the gzip backup into filesDir/handover, and a copy of the
 * legacy provider into incoming.gz. Never holds the whole body in one byte[].
 */
class HandoverStore(
    private val filesDir: File,
) {
    private val lock = Any()
    private var session: Session? = null

    fun beginWrite(): JSONObject {
        synchronized(lock) {
            session?.let { abandon(it) }
            val dir = File(filesDir, IdHandoverContract.REL_DIR).apply { mkdirs() }
            val temp = File(dir, "write-${UUID.randomUUID()}.tmp")
            FileOutputStream(temp).use { }
            val next = Session(id = UUID.randomUUID().toString(), temp = temp)
            session = next
            return JSONObject().put("id", next.id)
        }
    }

    fun appendWrite(id: String, base64: String): JSONObject {
        if (id.isEmpty()) throw HandoverException(400, "缺少保存会话")
        if (base64.isEmpty()) throw HandoverException(400, "缺少文件内容")
        val bytes =
            try {
                Base64.getDecoder().decode(base64)
            } catch (_: Exception) {
                throw HandoverException(400, "文件内容无效")
            }
        if (bytes.isEmpty()) throw HandoverException(400, "文件内容为空")
        if (bytes.size > IdHandoverContract.MAX_CHUNK_BYTES) {
            throw HandoverException(413, "这一段太大")
        }
        synchronized(lock) {
            val current = session ?: throw HandoverException(404, "保存会话已结束")
            if (current.id != id) throw HandoverException(404, "保存会话已结束")
            if (current.bytes + bytes.size > IdHandoverContract.MAX_BYTES) {
                abandon(current)
                session = null
                throw HandoverException(413, "文件太大")
            }
            FileOutputStream(current.temp, true).use { it.write(bytes) }
            current.bytes += bytes.size
            return JSONObject().put("bytes", current.bytes)
        }
    }

    fun finishWrite(id: String): JSONObject {
        if (id.isEmpty()) throw HandoverException(400, "缺少保存会话")
        val current: Session
        synchronized(lock) {
            val found = session ?: throw HandoverException(404, "保存会话已结束")
            if (found.id != id) throw HandoverException(404, "保存会话已结束")
            session = null
            current = found
        }
        val dest = IdHandoverContract.outgoingFile(filesDir)
        dest.parentFile?.mkdirs()
        val staged = File(dest.parentFile, "${dest.name}.new")
        try {
            if (current.temp.length() > IdHandoverContract.MAX_BYTES) {
                throw HandoverException(413, "文件太大")
            }
            current.temp.copyTo(staged, overwrite = true)
            if (dest.exists() && !dest.delete()) {
                throw HandoverException(500, "无法替换已保存的文件")
            }
            if (!staged.renameTo(dest)) {
                staged.copyTo(dest, overwrite = true)
                staged.delete()
            }
        } catch (e: HandoverException) {
            staged.delete()
            throw e
        } catch (_: Throwable) {
            staged.delete()
            throw HandoverException(500, "保存失败")
        } finally {
            current.temp.delete()
        }
        return JSONObject()
            .put("ready", true)
            .put("bytes", dest.length())
    }

    fun cancelWrite(id: String): JSONObject {
        synchronized(lock) {
            val current = session
            if (current != null && (id.isEmpty() || current.id == id)) {
                abandon(current)
                session = null
            }
        }
        return JSONObject().put("cancelled", true)
    }

    fun outgoingReady(): Boolean {
        val file = IdHandoverContract.resolveOutgoingFile(filesDir) ?: return false
        return file.length() > 0
    }

    fun outgoingBytes(): Long {
        return IdHandoverContract.resolveOutgoingFile(filesDir)?.length() ?: 0L
    }

    fun incomingBytes(): Long {
        val file = IdHandoverContract.incomingFile(filesDir)
        return if (file.isFile) file.length() else 0L
    }

    fun copyStreamToIncoming(input: java.io.InputStream): JSONObject {
        val dest = IdHandoverContract.incomingFile(filesDir)
        dest.parentFile?.mkdirs()
        val staged = File(dest.parentFile, "${dest.name}.new")
        try {
            FileOutputStream(staged).use { output ->
                val buf = ByteArray(64 * 1024)
                var total = 0L
                while (true) {
                    val n = input.read(buf)
                    if (n <= 0) break
                    total += n
                    if (total > IdHandoverContract.MAX_BYTES) {
                        throw HandoverException(413, "文件太大")
                    }
                    output.write(buf, 0, n)
                }
            }
            if (dest.exists() && !dest.delete()) {
                throw HandoverException(500, "无法替换已保存的文件")
            }
            if (!staged.renameTo(dest)) {
                staged.copyTo(dest, overwrite = true)
                staged.delete()
            }
        } catch (e: HandoverException) {
            staged.delete()
            throw e
        } catch (_: Throwable) {
            staged.delete()
            throw HandoverException(500, "无法读取上一版保存的应用")
        }
        return JSONObject()
            .put("ready", true)
            .put("bytes", dest.length())
    }

    fun readIncomingChunk(offset: Long, maxBytes: Int): JSONObject {
        val file = IdHandoverContract.incomingFile(filesDir)
        if (!file.isFile) throw HandoverException(404, "没有可带回的保存")
        val total = file.length()
        if (offset < 0 || offset > total) throw HandoverException(400, "读取位置无效")
        val want = maxBytes.coerceIn(1, IdHandoverContract.MAX_CHUNK_BYTES)
        val remaining = (total - offset).coerceAtLeast(0)
        val n = remaining.coerceAtMost(want.toLong()).toInt()
        if (n == 0) {
            return JSONObject()
                .put("base64", "")
                .put("offset", offset)
                .put("bytes", 0)
                .put("total", total)
                .put("done", true)
        }
        val buf = ByteArray(n)
        FileInputStream(file).use { input ->
            input.skip(offset)
            var filled = 0
            while (filled < n) {
                val read = input.read(buf, filled, n - filled)
                if (read <= 0) break
                filled += read
            }
            if (filled != n) {
                throw HandoverException(500, "读取不完整")
            }
        }
        val encoded = Base64.getEncoder().encodeToString(buf)
        val next = offset + n
        return JSONObject()
            .put("base64", encoded)
            .put("offset", offset)
            .put("bytes", n)
            .put("total", total)
            .put("done", next >= total)
    }

    private fun abandon(current: Session) {
        try {
            current.temp.delete()
        } catch (_: Throwable) {
        }
    }

    private class Session(
        val id: String,
        val temp: File,
        var bytes: Long = 0,
    )

    class HandoverException(val status: Int, message: String) : Exception(message)
}
