package app.sepzok.runtime.store

import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.nio.file.AtomicMoveNotSupportedException
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.util.Base64
import java.util.concurrent.Callable
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * filesDir/sepzok-data (or Application Support on iOS). Paths are relative
 * to that root; traversal is rejected.
 */
class DataStoreCore(
    private val root: File,
) {
    private val writes = ConcurrentHashMap<String, FileOutputStream>()

    fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "stat" -> ok(stat(resolve(body.stringPath())))
                "readChunk" -> ok(readChunk(body))
                "writeBegin" -> {
                    writeBegin(resolve(body.stringPath()))
                    ok(JSONObject())
                }
                "writeChunk" -> {
                    writeChunk(body)
                    ok(JSONObject())
                }
                "writeEnd" -> {
                    writeEnd(resolve(body.stringPath()))
                    ok(JSONObject())
                }
                "delete" -> {
                    val f = resolve(body.stringPath())
                    if (f.isFile) f.delete()
                    ok(JSONObject())
                }
                "list" -> ok(listDir(resolve(body.stringPath())))
                "mkdir" -> {
                    resolve(body.stringPath()).mkdirs()
                    ok(JSONObject())
                }
                "exists" ->
                    ok(JSONObject().put("exists", resolve(body.stringPath()).exists()))
                "rmrf" -> {
                    rmrf(resolve(body.stringPath()))
                    ok(JSONObject())
                }
                "commitHead" -> {
                    val from = resolve(body.reqString("from"))
                    val to = resolve(body.reqString("to"))
                    require(to.name == "meta.json" && to.parentFile?.name == "db" &&
                        from.parentFile == to.parentFile && from.extension == "tmp")
                    val prior = if (body.isNull("expected")) null else body.getString("expected")
                    val committed = synchronized(DataStoreCore::class.java) {
                        java.io.RandomAccessFile(File(to.parentFile, ".commit.lock"), "rw").use { file ->
                            file.channel.lock().use {
                                val current = if (to.exists()) to.readText() else null
                                if (current != prior) false else {
                                    java.io.RandomAccessFile(from, "rw").use { it.fd.sync() }
                                    Files.move(from.toPath(), to.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING)
                                    true
                                }
                            }
                        }
                    }
                    ok(JSONObject().put("committed", committed))
                }
                "rename" -> {
                    rename(resolve(body.reqString("from")), resolve(body.reqString("to")))
                    ok(JSONObject())
                }
                "listAppMetas" -> ok(listAppMetas(body))
                else -> err(400, "未知数据存储方法：$method")
            }
        } catch (e: DataStoreException) {
            err(e.status, e.message ?: "数据存储失败")
        } catch (e: Throwable) {
            Log.e(TAG, "dataStoreRpc failed", e)
            err(500, "本机应用库异常，请稍后再试")
        }
    }

    fun resolve(rel: String): File {
        val n = normalizeRel(rel)
        if (!root.exists()) root.mkdirs()
        val rootCanon = root.canonicalFile
        val dest = File(rootCanon, n).canonicalFile
        val prefix = rootCanon.path + File.separator
        if (dest != rootCanon && !dest.path.startsWith(prefix)) {
            throw DataStoreException(400, "invalid durable path")
        }
        return dest
    }

    companion object {
        private const val TAG = "PocketDataStore"

        fun normalizeRel(rel: String): String {
            val n =
                rel.replace('\\', '/')
                    .trim()
                    .trimStart('/')
                    .trimEnd('/')
            if (n.isEmpty()) throw DataStoreException(400, "invalid durable path")
            val parts = n.split('/')
            for (part in parts) {
                if (part.isEmpty() || part == "." || part == ".." || part.contains('\u0000')) {
                    throw DataStoreException(400, "invalid durable path")
                }
            }
            return parts.joinToString("/")
        }

        private fun ok(body: JSONObject): String =
            JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

        private fun err(status: Int, message: String): String =
            JSONObject()
                .put("ok", false)
                .put("status", status)
                .put("body", JSONObject().put("error", message))
                .toString()
    }

    private fun stat(file: File): JSONObject {
        if (!file.exists()) return JSONObject().put("missing", true)
        return JSONObject()
            .put("missing", false)
            .put("size", if (file.isFile) file.length() else 0L)
            .put("isDir", file.isDirectory)
    }

    private fun readChunk(body: JSONObject): JSONObject {
        val file = resolve(body.stringPath())
        if (!file.isFile) {
            return JSONObject().put("b64", "").put("eof", true)
        }
        val offset = body.optLong("offset", 0L).coerceAtLeast(0L)
        val max = body.optInt("max", 180_000).coerceIn(1, 512_000)
        val size = file.length()
        if (offset >= size) {
            return JSONObject().put("b64", "").put("eof", true)
        }
        val take = minOf(max.toLong(), size - offset).toInt()
        val bytes = ByteArray(take)
        file.inputStream().use { input ->
            var skipped = 0L
            while (skipped < offset) {
                val n = input.skip(offset - skipped)
                if (n <= 0) break
                skipped += n
            }
            var read = 0
            while (read < take) {
                val n = input.read(bytes, read, take - read)
                if (n < 0) break
                read += n
            }
        }
        return JSONObject()
            .put("b64", Base64.getEncoder().encodeToString(bytes))
            .put("eof", offset + take >= size)
    }

    private fun writeBegin(file: File) {
        file.parentFile?.mkdirs()
        writes.remove(file.path)?.closeQuietly()
        writes[file.path] = FileOutputStream(file, false)
    }

    private fun writeChunk(body: JSONObject) {
        val file = resolve(body.stringPath())
        val stream =
            writes[file.path]
                ?: throw DataStoreException(409, "write not begun")
        val b64 = body.optString("b64", "")
        if (b64.isEmpty()) return
        val bytes = Base64.getDecoder().decode(b64)
        stream.write(bytes)
    }

    private fun writeEnd(file: File) {
        val stream =
            writes.remove(file.path)
                ?: throw DataStoreException(409, "write not begun")
        stream.flush()
        stream.close()
    }

    private fun listDir(dir: File): JSONObject {
        val names = JSONArray()
        if (dir.isDirectory) {
            dir.listFiles()?.sortedBy { it.name }?.forEach { names.put(it.name) }
        }
        return JSONObject().put("names", names)
    }

    /** One-shot catalog read under appsDir (each child meta.json); strip bodies. */
    private fun listAppMetas(body: JSONObject): JSONObject {
        val rel =
            body.optString("path", "").trim().ifEmpty { "apps" }
        val appsDir = resolve(rel)
        val metas = JSONArray()
        if (!appsDir.isDirectory) {
            return JSONObject().put("metas", metas)
        }
        val children =
            appsDir.listFiles()?.filter { it.isDirectory }?.sortedBy { it.name }
                ?: emptyList()
        if (children.isEmpty()) {
            return JSONObject().put("metas", metas)
        }
        // Parallel disk reads — cold emulator storage is the catalog-scale cost.
        val threads = minOf(8, children.size)
        val pool = Executors.newFixedThreadPool(threads)
        try {
            val futures =
                children.map { child ->
                    pool.submit(
                        Callable {
                            readSlimAppMeta(child)
                        },
                    )
                }
            for (future in futures) {
                val row =
                    try {
                        future.get(30, TimeUnit.SECONDS)
                    } catch (_: Throwable) {
                        null
                    }
                if (row != null) metas.put(row)
            }
        } finally {
            pool.shutdown()
            try {
                pool.awaitTermination(2, TimeUnit.SECONDS)
            } catch (_: InterruptedException) {
                Thread.currentThread().interrupt()
            }
        }
        return JSONObject().put("metas", metas)
    }

    private fun readSlimAppMeta(child: File): JSONObject? {
        val metaFile = File(child, "meta.json")
        if (!metaFile.isFile) return null
        val text =
            try {
                metaFile.readText(Charsets.UTF_8)
            } catch (_: Throwable) {
                return null
            }
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return null
        val obj =
            try {
                JSONObject(trimmed)
            } catch (_: Throwable) {
                return null
            }
        if (obj.optString("id", "").isBlank()) {
            obj.put("id", child.name)
        }
        obj.remove("files")
        obj.remove("messages")
        obj.remove("restorePoint")
        obj.remove("createPlan")
        obj.remove("createDraft")
        obj.remove("taskBrief")
        obj.remove("pendingAsk")
        obj.remove("liveAsk")
        obj.remove("pendingContinue")
        obj.remove("sessionDiagnostics")
        obj.remove("sessionUsage")
        obj.remove("sessionModel")
        obj.remove("sessionModels")
        obj.remove("sessionProviderId")
        obj.remove("harnessSession")
        // Keep quickActions + ports: list_capabilities / interconnection discovery
        // reads catalog slim rows (same bar as web DurableTree.listApps).
        return obj
    }

    private fun rmrf(target: File) {
        if (!target.exists()) return
        if (target.isDirectory) {
            target.listFiles()?.forEach { rmrf(it) }
        }
        writes.remove(target.path)?.closeQuietly()
        target.delete()
    }

    private fun rename(from: File, to: File) {
        if (!from.exists()) throw DataStoreException(404, "rename missing ${from.name}")
        to.parentFile?.mkdirs()
        if (from.isFile && (!to.exists() || to.isFile)) {
            try {
                Files.move(
                    from.toPath(),
                    to.toPath(),
                    StandardCopyOption.REPLACE_EXISTING,
                    StandardCopyOption.ATOMIC_MOVE,
                )
            } catch (_: AtomicMoveNotSupportedException) {
                Files.move(
                    from.toPath(),
                    to.toPath(),
                    StandardCopyOption.REPLACE_EXISTING,
                )
            }
            return
        }
        if (to.exists()) rmrf(to)
        if (!from.renameTo(to)) {
            throw DataStoreException(500, "rename failed")
        }
    }

    private fun JSONObject.stringPath(): String = reqString("path")

    private fun JSONObject.reqString(name: String): String {
        val v = optString(name, "").trim()
        if (v.isEmpty()) throw DataStoreException(400, "缺少 $name")
        return v
    }

    private fun FileOutputStream.closeQuietly() {
        try {
            close()
        } catch (_: Throwable) {
        }
    }

    class DataStoreException(val status: Int, message: String) : Exception(message)
}
