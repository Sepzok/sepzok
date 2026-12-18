package app.sepzok.runtime.studio

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Environment
import android.provider.DocumentsContract
import androidx.documentfile.provider.DocumentFile
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.File
import java.io.InputStreamReader
import java.nio.charset.StandardCharsets

/**
 * Project-root file ops over a persisted SAF tree URI.
 * run_command only when the tree resolves to a real filesystem path
 * (primary shared storage); otherwise fails visibly.
 */
object ProjectFsCore {
    private const val PREFS = "sepzok.project_fs.v1"
    private const val KEY_URI = "treeUri"
    private const val KEY_LABEL = "label"

    data class PickResult(val ok: Boolean, val label: String = "", val error: String = "")

    fun savedLabel(ctx: Context): String =
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_LABEL, "") ?: ""

    fun savedUri(ctx: Context): Uri? {
        val raw =
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_URI, null)
                ?: return null
        return try {
            Uri.parse(raw)
        } catch (_: Throwable) {
            null
        }
    }

    fun persistTree(ctx: Context, uri: Uri, label: String) {
        val flags =
            Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
        try {
            ctx.contentResolver.takePersistableUriPermission(uri, flags)
        } catch (_: SecurityException) {
            /* some providers reject persistable; keep session URI anyway */
        }
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_URI, uri.toString())
            .putString(KEY_LABEL, label.ifBlank { uri.lastPathSegment ?: "项目" })
            .apply()
    }

    fun clear(ctx: Context) {
        val uri = savedUri(ctx)
        if (uri != null) {
            val flags =
                Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
            try {
                ctx.contentResolver.releasePersistableUriPermission(uri, flags)
            } catch (_: Throwable) {
                /* ignore */
            }
        }
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply()
    }

    fun rootDocument(ctx: Context): DocumentFile {
        val uri = savedUri(ctx) ?: throw IllegalStateException("还没有选择项目文件夹")
        return DocumentFile.fromTreeUri(ctx, uri)
            ?: throw IllegalStateException("打不开项目文件夹")
    }

    /** Resolve primary:… tree to /storage/emulated/0/… for ProcessBuilder. */
    fun resolveFilesystemRoot(ctx: Context): File? {
        val uri = savedUri(ctx) ?: return null
        val docId =
            try {
                DocumentsContract.getTreeDocumentId(uri)
            } catch (_: Throwable) {
                return null
            }
        if (!docId.startsWith("primary:")) return null
        val rel = docId.removePrefix("primary:")
        val base = Environment.getExternalStorageDirectory()
        return if (rel.isEmpty()) base else File(base, rel)
    }

    private fun navigate(root: DocumentFile, rel: String, createDirs: Boolean): DocumentFile? {
        if (rel.isEmpty() || rel == ".") return root
        if (rel.startsWith("/") || rel.contains("..")) {
            throw IllegalStateException("路径越出项目根")
        }
        var cur = root
        val parts = rel.split('/').filter { it.isNotEmpty() && it != "." }
        for ((i, part) in parts.withIndex()) {
            val last = i == parts.lastIndex
            val next = cur.findFile(part)
            if (next != null) {
                cur = next
                continue
            }
            if (!createDirs) return null
            cur =
                if (last) {
                    cur.createFile("application/octet-stream", part)
                        ?: throw IllegalStateException("无法创建文件：$rel")
                } else {
                    cur.createDirectory(part)
                        ?: throw IllegalStateException("无法创建目录：$rel")
                }
        }
        return cur
    }

    fun list(ctx: Context, relDir: String): JSONArray {
        val dir = navigate(rootDocument(ctx), normalize(relDir), false)
            ?: throw IllegalStateException("目录不存在：$relDir")
        if (!dir.isDirectory) throw IllegalStateException("不是目录：$relDir")
        val out = JSONArray()
        for (child in dir.listFiles()) {
            val name = child.name ?: continue
            out.put(if (child.isDirectory) "$name/" else name)
        }
        return out
    }

    fun read(ctx: Context, rel: String, offset: Int, limit: Int): String {
        val file =
            navigate(rootDocument(ctx), normalize(rel), false)
                ?: throw IllegalStateException("文件不存在：$rel")
        if (!file.isFile) throw IllegalStateException("不是文件：$rel")
        ctx.contentResolver.openInputStream(file.uri).use { input ->
            if (input == null) throw IllegalStateException("无法读取：$rel")
            val text = BufferedReader(InputStreamReader(input, StandardCharsets.UTF_8)).readText()
            if (offset <= 0 && limit <= 0) return text
            val lines = text.split('\n')
            val start = offset.coerceAtLeast(0).coerceAtMost(lines.size)
            val end =
                if (limit > 0) (start + limit).coerceAtMost(lines.size) else lines.size
            return lines.subList(start, end).joinToString("\n")
        }
    }

    fun write(ctx: Context, rel: String, contents: String) {
        val path = normalize(rel)
        val existing = navigate(rootDocument(ctx), path, false)
        val file =
            if (existing != null && existing.isFile) {
                existing
            } else {
                navigate(rootDocument(ctx), path, true)
                    ?: throw IllegalStateException("无法写入：$rel")
            }
        ctx.contentResolver.openOutputStream(file.uri, "wt").use { out ->
            if (out == null) throw IllegalStateException("无法写入：$rel")
            out.write(contents.toByteArray(StandardCharsets.UTF_8))
        }
    }

    fun edit(ctx: Context, rel: String, oldString: String, newString: String) {
        val body = read(ctx, rel, 0, 0)
        val idx = body.indexOf(oldString)
        if (idx < 0) {
            throw IllegalStateException("找不到要替换的原文")
        }
        if (body.indexOf(oldString, idx + 1) >= 0) {
            throw IllegalStateException("原文在文件中出现多次，请写更长的唯一片段")
        }
        write(
            ctx,
            rel,
            body.substring(0, idx) + newString + body.substring(idx + oldString.length),
        )
    }

    fun delete(ctx: Context, rel: String) {
        val file =
            navigate(rootDocument(ctx), normalize(rel), false)
                ?: throw IllegalStateException("文件不存在：$rel")
        if (!file.delete()) throw IllegalStateException("删除失败：$rel")
    }

    fun rename(ctx: Context, fromRel: String, toRel: String) {
        val body = read(ctx, fromRel, 0, 0)
        write(ctx, toRel, body)
        delete(ctx, fromRel)
    }

    fun runCommand(ctx: Context, command: String, timeoutMs: Long): JSONObject {
        val root =
            resolveFilesystemRoot(ctx)
                ?: throw IllegalStateException(
                    "当前项目文件夹不能在本机跑命令（需要共享存储上的目录）",
                )
        val pb =
            ProcessBuilder(listOf("sh", "-c", command))
                .directory(root)
                .redirectErrorStream(false)
        val proc = pb.start()
        val done =
            if (timeoutMs > 0) {
                proc.waitFor(timeoutMs, java.util.concurrent.TimeUnit.MILLISECONDS)
            } else {
                proc.waitFor()
                true
            }
        if (!done) {
            proc.destroyForcibly()
            throw IllegalStateException("命令超时")
        }
        val stdout =
            proc.inputStream.bufferedReader().use { it.readText() }.take(200_000)
        val stderr =
            proc.errorStream.bufferedReader().use { it.readText() }.take(100_000)
        return JSONObject()
            .put("exitCode", proc.exitValue())
            .put("stdout", stdout)
            .put("stderr", stderr)
    }

    fun handle(ctx: Context, method: String, body: JSONObject): JSONObject {
        return when (method) {
            "status" ->
                JSONObject()
                    .put("ok", true)
                    .put("label", savedLabel(ctx))
                    .put("hasRoot", savedUri(ctx) != null)
                    .put("filesystemRoot", resolveFilesystemRoot(ctx)?.absolutePath ?: JSONObject.NULL)
            "clear" -> {
                clear(ctx)
                JSONObject().put("ok", true)
            }
            "list" ->
                JSONObject()
                    .put("ok", true)
                    .put("entries", list(ctx, body.optString("path", ".")))
            "read" ->
                JSONObject()
                    .put("ok", true)
                    .put(
                        "contents",
                        read(
                            ctx,
                            body.optString("path"),
                            body.optInt("offset", 0),
                            body.optInt("limit", 0),
                        ),
                    )
            "write" -> {
                write(ctx, body.optString("path"), body.optString("contents"))
                JSONObject().put("ok", true)
            }
            "edit" -> {
                edit(
                    ctx,
                    body.optString("path"),
                    body.optString("old_string"),
                    body.optString("new_string"),
                )
                JSONObject().put("ok", true)
            }
            "delete" -> {
                delete(ctx, body.optString("path"))
                JSONObject().put("ok", true)
            }
            "rename" -> {
                rename(ctx, body.optString("path"), body.optString("to"))
                JSONObject().put("ok", true)
            }
            "run_command" -> {
                val result =
                    runCommand(
                        ctx,
                        body.optString("command"),
                        body.optLong("timeoutMs", 60_000L),
                    )
                result.put("ok", true)
            }
            else -> throw IllegalArgumentException("unknown projectFs method: $method")
        }
    }

    private fun normalize(rel: String): String {
        val trimmed = rel.trim().replace('\\', '/')
        if (trimmed.isEmpty() || trimmed == ".") return "."
        if (trimmed.startsWith("/") || trimmed.contains("..")) {
            throw IllegalStateException("路径越出项目根")
        }
        return trimmed.trimStart('/')
    }
}
