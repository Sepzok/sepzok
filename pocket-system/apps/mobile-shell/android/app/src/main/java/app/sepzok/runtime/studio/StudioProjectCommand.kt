package app.sepzok.runtime.studio

import java.util.concurrent.TimeUnit

/** Project-root shell command with a hard stop. Web uses the same 60s default. */
internal object StudioProjectCommand {
    const val TIMEOUT_MS = 60_000L

    fun run(root: String, command: String, timeoutMs: Long = TIMEOUT_MS): StudioToolResult {
        val proc =
            ProcessBuilder(listOf("sh", "-c", command))
                .directory(java.io.File(root))
                .redirectErrorStream(false)
                .start()
        val stdout = StringBuilder()
        val stderr = StringBuilder()
        val outThread = Thread { drain(proc.inputStream, stdout, 200_000) }
        val errThread = Thread { drain(proc.errorStream, stderr, 100_000) }
        outThread.start()
        errThread.start()
        val finished = proc.waitFor(timeoutMs, TimeUnit.MILLISECONDS)
        if (!finished) {
            proc.destroyForcibly()
            outThread.join(1_000)
            errThread.join(1_000)
            val label =
                if (timeoutMs >= 1000) "${timeoutMs / 1000} 秒" else "${timeoutMs} 毫秒"
            throw IllegalStateException("命令超过 $label，已停止")
        }
        outThread.join()
        errThread.join()
        val code = proc.exitValue()
        return StudioToolResult(
            "exit $code\nstdout:\n${stdout.toString().ifEmpty { "（空）" }}\nstderr:\n${stderr.toString().ifEmpty { "（空）" }}",
            isError = code != 0,
        )
    }

    private fun drain(stream: java.io.InputStream, into: StringBuilder, cap: Int) {
        stream.bufferedReader().use { reader ->
            val buf = CharArray(4096)
            while (true) {
                val n = reader.read(buf)
                if (n < 0) break
                if (into.length >= cap) continue
                val room = cap - into.length
                into.append(buf, 0, minOf(n, room))
            }
        }
    }
}
