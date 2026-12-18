package app.sepzok.runtime

import android.content.Context
import android.os.Looper
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.PrintWriter
import java.io.StringWriter

/**
 * Persist native / WebView / JS / abnormal-exit events so the SPA can journal them.
 * One-shot [peek]/[consume] plus a small ring so several kills before the next
 * successful ingest are not overwritten. Writes are fsync'd.
 */
object NativeCrashLog {
    private const val TAG = "PocketCrash"
    private const val FILE_NAME = "pocket-last-crash.json"
    private const val RING_FILE = "pocket-crash-ring.json"
    private const val LIFECYCLE_FILE = "pocket-last-lifecycle.json"
    private const val INFLIGHT_FILE = "pocket-llm-inflight.json"
    private const val MAX_STACK = 8_000
    private const val RING_MAX = 8
    private const val PAUSE_QUICK_MS = 8_000L

    @Volatile
    private var installed = false

    fun install(context: Context) {
        if (installed) return
        installed = true
        val app = context.applicationContext
        val previous = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, error ->
            val isMain =
                try {
                    Looper.getMainLooper()?.thread === thread
                } catch (_: Throwable) {
                    thread.name == "main"
                }
            val forward = HostCrashGuard.shouldForwardToDefaultHandler(isMain, error)
            val kind = if (forward) "uncaught" else "uncaught_bg"
            try {
                Log.e(TAG, "uncaught exception thread=${thread.name} forward=$forward", error)
            } catch (_: Throwable) {
            }
            write(
                app,
                kind = kind,
                message = error.message ?: error.javaClass.simpleName,
                stack = stackOf(error),
                extra =
                    JSONObject()
                        .put("thread", thread.name ?: "")
                        .put("contained", !forward),
            )
            if (forward) {
                previous?.uncaughtException(thread, error)
            }
        }
        HostCrashGuard.installMainLooperGuard(
            app,
            onFatalEscape = previous?.let { prev -> { t, e -> prev.uncaughtException(t, e) } },
        )
    }

    fun write(
        context: Context,
        kind: String,
        message: String,
        stack: String? = null,
        extra: JSONObject? = null,
    ) {
        write(context.filesDir, kind, message, stack, extra)
    }

    fun write(
        filesDir: File,
        kind: String,
        message: String,
        stack: String? = null,
        extra: JSONObject? = null,
    ) {
        try {
            val doc = buildDoc(kind, message, stack, extra)
            writeAtomic(file(filesDir), doc.toString())
            appendRing(filesDir, doc)
        } catch (err: Exception) {
            Log.w(TAG, "write failed: ${err.message}")
        }
    }

    /** Keep a more specific crash (uncaught / renderer) if one is already on disk. */
    fun writeIfAbsent(
        context: Context,
        kind: String,
        message: String,
        stack: String? = null,
        extra: JSONObject? = null,
    ) {
        writeIfAbsent(context.filesDir, kind, message, stack, extra)
    }

    fun writeIfAbsent(
        filesDir: File,
        kind: String,
        message: String,
        stack: String? = null,
        extra: JSONObject? = null,
    ) {
        if (file(filesDir).exists()) return
        write(filesDir, kind, message, stack, extra)
    }

    /** Persist before JNI chat so SIGABRT still leaves a row. */
    fun noteInflight(context: Context, op: String) = noteInflight(context.filesDir, op)

    fun noteInflight(filesDir: File, op: String) {
        try {
            writeAtomic(
                File(filesDir, INFLIGHT_FILE),
                JSONObject()
                    .put("op", op.take(80))
                    .put("ts", System.currentTimeMillis())
                    .toString(),
            )
        } catch (err: Exception) {
            Log.w(TAG, "inflight write failed: ${err.message}")
        }
    }

    fun clearInflight(context: Context) = clearInflight(context.filesDir)

    fun clearInflight(filesDir: File) {
        try {
            File(filesDir, INFLIGHT_FILE).delete()
        } catch (err: Exception) {
            Log.w(TAG, "inflight delete failed: ${err.message}")
        }
    }

    fun peek(context: Context): String = peek(context.filesDir)

    fun peek(filesDir: File): String = readFile(file(filesDir), delete = false)

    /** JSON array of recent crash objects. Does not clear. */
    fun peekRing(context: Context): String = peekRing(context.filesDir)

    fun peekRing(filesDir: File): String {
        val text = readFile(ringFile(filesDir), delete = false)
        return if (text.startsWith("[")) text else "[]"
    }

    /** JSON object or empty string. Deletes the one-shot file after a successful read. */
    fun consume(context: Context): String = readFile(file(context.filesDir), delete = true)

    fun consumeRing(context: Context): String {
        val text = peekRing(context)
        try {
            ringFile(context.filesDir).delete()
        } catch (err: Exception) {
            Log.w(TAG, "ring delete failed: ${err.message}")
        }
        return text
    }

    fun noteJsCrash(context: Context, json: String?) {
        val text = json?.trim().orEmpty()
        if (!text.startsWith("{")) return
        try {
            val parsed = JSONObject(text)
            val message = parsed.optString("message").trim()
            if (message.isEmpty()) return
            writeIfAbsent(
                context,
                kind = parsed.optString("kind").ifBlank { "js_uncaught" }.take(40),
                message = message,
                stack = parsed.optString("stack").takeIf { it.isNotBlank() },
            )
        } catch (err: Exception) {
            Log.w(TAG, "noteJsCrash failed: ${err.message}")
        }
    }

    fun noteLifecycle(context: Context, state: String) {
        try {
            writeAtomic(
                File(context.filesDir, LIFECYCLE_FILE),
                JSONObject()
                    .put("state", state.take(24))
                    .put("ts", System.currentTimeMillis())
                    .toString(),
            )
        } catch (err: Exception) {
            Log.w(TAG, "lifecycle write failed: ${err.message}")
        }
    }

    /**
     * Call once at process start. Foreground SIGKILL, and vivo-style
     * onPause-then-immediate-kill, still leave a dirty_exit row.
     * An uncleared JNI chat inflight file becomes an llm_inflight row.
     */
    fun noteAbnormalExitIfNeeded(context: Context) {
        noteAbnormalExitIfNeeded(context.filesDir)
    }

    fun noteAbnormalExitIfNeeded(filesDir: File) {
        promoteInflight(filesDir)
        val prev = readLifecycle(filesDir) ?: return
        val state = prev.optString("state").trim()
        val ts = prev.optLong("ts", 0L)
        val age = if (ts > 0) System.currentTimeMillis() - ts else Long.MAX_VALUE
        val quickPause = state == "pause" && age in 0..PAUSE_QUICK_MS
        if (state == "resume" || state == "created" || quickPause) {
            writeIfAbsent(
                filesDir,
                kind = "dirty_exit",
                message = if (quickPause) "前台异常退出（划掉/强杀）" else "前台异常退出（未捕获）",
                extra =
                    JSONObject()
                        .put("lastState", if (quickPause) "pause_quick" else state)
                        .put("ageMs", age),
            )
        }
    }

    private fun promoteInflight(filesDir: File) {
        val inflight = File(filesDir, INFLIGHT_FILE)
        if (!inflight.exists()) return
        val text = readFile(inflight, delete = true)
        val extra =
            try {
                if (text.startsWith("{")) JSONObject(text) else JSONObject()
            } catch (_: Exception) {
                JSONObject()
            }
        writeIfAbsent(
            filesDir,
            kind = "llm_inflight",
            message = "本机模型计算中异常退出",
            extra = extra,
        )
    }

    private fun readLifecycle(filesDir: File): JSONObject? {
        val text = readFile(File(filesDir, LIFECYCLE_FILE), delete = false)
        if (!text.startsWith("{")) return null
        return try {
            JSONObject(text)
        } catch (err: Exception) {
            Log.w(TAG, "lifecycle read failed: ${err.message}")
            null
        }
    }

    private fun appendRing(filesDir: File, doc: JSONObject) {
        val arr = try {
            val existing = readFile(ringFile(filesDir), delete = false)
            if (existing.startsWith("[")) JSONArray(existing) else JSONArray()
        } catch (_: Exception) {
            JSONArray()
        }
        arr.put(doc)
        while (arr.length() > RING_MAX) {
            arr.remove(0)
        }
        writeAtomic(ringFile(filesDir), arr.toString())
    }

    private fun writeAtomic(target: File, text: String) {
        FileOutputStream(target).use { out ->
            out.write(text.toByteArray(Charsets.UTF_8))
            out.flush()
            out.fd.sync()
        }
    }

    private fun readFile(target: File, delete: Boolean): String {
        if (!target.exists()) return ""
        return try {
            val text = target.readText(Charsets.UTF_8).trim()
            if (delete) target.delete()
            if (text.startsWith("{") || text.startsWith("[")) text else ""
        } catch (err: Exception) {
            Log.w(TAG, "read failed: ${err.message}")
            ""
        }
    }

    private fun buildDoc(
        kind: String,
        message: String,
        stack: String?,
        extra: JSONObject?,
    ): JSONObject {
        val doc =
            JSONObject()
                .put("kind", kind.take(40))
                .put("message", message.take(500))
                .put("ts", System.currentTimeMillis())
        if (!stack.isNullOrBlank()) {
            doc.put("stack", stack.take(MAX_STACK))
        }
        if (extra != null) {
            val keys = extra.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                if (key == "kind" || key == "message" || key == "stack" || key == "ts") continue
                doc.put(key, extra.opt(key))
            }
        }
        return doc
    }

    private fun file(filesDir: File): File = File(filesDir, FILE_NAME)

    private fun ringFile(filesDir: File): File = File(filesDir, RING_FILE)

    private fun stackOf(error: Throwable): String {
        val writer = StringWriter()
        error.printStackTrace(PrintWriter(writer))
        return writer.toString()
    }
}
