package app.sepzok.runtime

import android.os.Process
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.util.concurrent.TimeUnit

/** Own-process log dump for Settings → Developer. Not full system logcat. */
object AppLogDump {
    const val MAX_CHARS = 80_000
    const val MAX_LINES = 400
    const val TIMEOUT_MS = 4_000L

    data class Trimmed(
        val text: String,
        val truncated: Boolean,
        val lineCount: Int,
    )

    data class Dump(
        val available: Boolean,
        val text: String,
        val truncated: Boolean,
        val lineCount: Int,
    )

    fun rpc(method: String): String =
        when (method) {
            "available" -> ok(JSONObject().put("available", true))
            "dump" -> {
                val dump = dump()
                ok(
                    JSONObject()
                        .put("available", dump.available)
                        .put("text", dump.text)
                        .put("truncated", dump.truncated)
                        .put("lineCount", dump.lineCount),
                )
            }
            else -> err(400, "未知本机日志方法：$method", "unknown_method")
        }

    fun dump(pid: Int = Process.myPid()): Dump {
        val raw =
            try {
                runLogcat(pid)
            } catch (_: Throwable) {
                return Dump(available = false, text = "", truncated = false, lineCount = 0)
            }
        if (raw == null) {
            return Dump(available = false, text = "", truncated = false, lineCount = 0)
        }
        val trimmed = trimDump(raw, MAX_LINES, MAX_CHARS)
        return Dump(
            available = true,
            text = trimmed.text,
            truncated = trimmed.truncated,
            lineCount = trimmed.lineCount,
        )
    }

    fun logcatCommand(pid: Int, maxLines: Int = MAX_LINES): List<String> =
        listOf("logcat", "-d", "--pid", pid.toString(), "-t", maxLines.toString())

    fun trimDump(
        raw: String,
        maxLines: Int = MAX_LINES,
        maxChars: Int = MAX_CHARS,
    ): Trimmed {
        val lines =
            raw.replace("\r\n", "\n").replace('\r', '\n').split('\n').let { parts ->
                if (parts.size == 1 && parts[0].isEmpty()) emptyList() else parts
            }
        val clipped = if (lines.size > maxLines) lines.takeLast(maxLines) else lines
        var text = clipped.joinToString("\n")
        var truncated = lines.size > maxLines
        if (text.length > maxChars) {
            text = text.takeLast(maxChars)
            truncated = true
        }
        return Trimmed(text = text, truncated = truncated, lineCount = clipped.size)
    }

    private fun runLogcat(pid: Int): String? {
        val process = ProcessBuilder(logcatCommand(pid)).redirectErrorStream(true).start()
        return try {
            val finished = process.waitFor(TIMEOUT_MS, TimeUnit.MILLISECONDS)
            if (!finished) {
                process.destroyForcibly()
                return null
            }
            val text =
                BufferedReader(InputStreamReader(process.inputStream)).use { it.readText() }
            if (process.exitValue() != 0 && text.isBlank()) return null
            text
        } finally {
            process.destroy()
        }
    }

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(status: Int, message: String, code: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message).put("code", code))
            .toString()
}
