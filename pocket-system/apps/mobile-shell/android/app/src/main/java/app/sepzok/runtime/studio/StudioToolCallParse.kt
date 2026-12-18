package app.sepzok.runtime.studio

import org.json.JSONObject
import org.json.JSONTokener

/** Keep in sync with src/lib/agent/toolCallParse.ts */
object StudioToolCallParse {
    data class RecoveredWriteFile(val path: String, val content: String)

    data class RecoveredWrites(
        val toolCalls: List<StudioToolCallJson>,
        val recoveredIds: List<String>,
        val recoveredPaths: List<String>,
    )

    data class LengthTruncateResolution(
        val toolCalls: List<StudioToolCallJson>,
        val intactCount: Int,
        val recoveredCount: Int,
        val recoveredPaths: List<String>,
        val recoveredIds: List<String>,
    )

    fun isSalvageable(name: String, arguments: String): Boolean {
        if (name.isBlank()) return false
        if (arguments.isEmpty()) return true
        return try {
            JSONTokener(arguments).nextValue()
            true
        } catch (_: Exception) {
            false
        }
    }

    fun recoverTruncatedWriteFile(raw: String): RecoveredWriteFile? {
        if (raw.isEmpty()) return null
        val pathMatch =
            Regex("\"(?:path|file|filename|filepath|file_path)\"\\s*:\\s*\"((?:\\\\.|[^\"\\\\])*)\"")
                .find(raw) ?: return null
        val path = unescapeJsonFragment(pathMatch.groupValues[1]).trim()
        if (path.isEmpty()) return null
        val keyMatch = Regex("\"(?:contents|content|text|body)\"\\s*:\\s*\"").find(raw) ?: return null
        val start = keyMatch.range.first + keyMatch.value.length
        val text = readJsonStringBody(raw, start).first
        if (text.isEmpty()) return null
        return RecoveredWriteFile(path, text)
    }

    fun recoverWriteFileCalls(raw: List<StudioToolCallJson>): RecoveredWrites {
        val recoveredIds = ArrayList<String>()
        val recoveredPaths = ArrayList<String>()
        val toolCalls =
            raw.mapIndexed { i, tc ->
                val name = tc.name.trim()
                val args = tc.arguments
                if (name != "write_file" || isSalvageable(name, args)) return@mapIndexed tc
                val recovered = recoverTruncatedWriteFile(args) ?: return@mapIndexed tc
                val id = tc.id.ifBlank { "recovered-${i + 1}" }
                recoveredIds.add(id)
                recoveredPaths.add(recovered.path)
                tc.copy(
                    id = id,
                    arguments =
                        JSONObject()
                            .put("path", recovered.path)
                            .put("contents", recovered.content)
                            .toString(),
                )
            }
        return RecoveredWrites(toolCalls, recoveredIds, recoveredPaths)
    }

    fun resolveLengthTruncate(raw: List<StudioToolCallJson>): LengthTruncateResolution {
        val toolCalls = ArrayList<StudioToolCallJson>()
        val recoveredPaths = ArrayList<String>()
        val recoveredIds = ArrayList<String>()
        var intactCount = 0
        var recoveredCount = 0
        raw.forEachIndexed { i, tc ->
            val name = tc.name.trim()
            val args = tc.arguments
            val id = tc.id.ifBlank { "recovered-${i + 1}" }
            if (isSalvageable(name, args) && name.isNotEmpty()) {
                intactCount += 1
                toolCalls.add(tc.copy(id = id))
                return@forEachIndexed
            }
            if (name != "write_file") return@forEachIndexed
            val recovered = recoverTruncatedWriteFile(args) ?: return@forEachIndexed
            recoveredCount += 1
            recoveredPaths.add(recovered.path)
            recoveredIds.add(id)
            toolCalls.add(
                StudioToolCallJson(
                    id = id,
                    name = "write_file",
                    arguments =
                        JSONObject()
                            .put("path", recovered.path)
                            .put("contents", recovered.content)
                            .toString(),
                    httpArgPieces = tc.httpArgPieces,
                ),
            )
        }
        return LengthTruncateResolution(
            toolCalls = toolCalls,
            intactCount = intactCount,
            recoveredCount = recoveredCount,
            recoveredPaths = recoveredPaths,
            recoveredIds = recoveredIds,
        )
    }

    fun lengthTruncateUserHint(locale: String, recoveredPaths: List<String>): String {
        val paths = recoveredPaths.filter { it.isNotBlank() }
        return if (paths.isNotEmpty()) {
            if (StudioToolCopy.isEn(locale)) {
                "Output was truncated. A prefix of ${paths.joinToString(", ")} may already be on disk. Continue with write_file append=true, or edit_file a local change. Do not rewrite the whole file."
            } else {
                "输出被截断。${paths.joinToString("、")} 可能已落下前缀。请 write_file append=true 续写，或用 edit_file 局部修改。不要整文件再写一遍。"
            }
        } else if (StudioToolCopy.isEn(locale)) {
            "Output was truncated. Continue with a smaller edit."
        } else {
            "输出被截断了，请改用更小的改动继续。"
        }
    }

    fun recoveredTruncatedWriteStatus(locale: String, paths: List<String>, kept: Int): String =
        if (StudioToolCopy.isEn(locale)) {
            "Output truncated: handling a partial write to ${paths.joinToString(", ")} (plus $kept complete calls)"
        } else {
            "输出过长被截断：将处理 ${paths.joinToString(", ")} 的半截写入（另保留 $kept 个完整调用）"
        }

    fun salvageTruncatedStatus(locale: String, kept: Int, total: Int): String =
        if (StudioToolCopy.isEn(locale)) {
            "Output truncated: kept $kept/$total complete tool calls; continuing with smaller edits"
        } else {
            "输出过长被截断：已保留 $kept/$total 个完整工具调用，将改用更小改动继续"
        }

    fun lengthTruncateContinueStatus(locale: String): String =
        if (StudioToolCopy.isEn(locale)) {
            "Output truncated with no executable tool calls. Continuing with smaller edits"
        } else {
            "输出过长被截断，本轮没有可执行的工具调用。将改用更小改动继续"
        }

    private fun unescapeJsonFragment(escaped: String): String {
        val out = StringBuilder()
        var i = 0
        while (i < escaped.length) {
            val ch = escaped[i]
            if (ch != '\\') {
                out.append(ch)
                i += 1
                continue
            }
            if (i + 1 >= escaped.length) break
            val n = escaped[i + 1]
            if (n == 'u') {
                val hex = escaped.substring(i + 2, minOf(i + 6, escaped.length))
                if (hex.length == 4 && hex.all { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }) {
                    out.append(hex.toInt(16).toChar())
                    i += 6
                    continue
                }
                break
            }
            out.append(
                when (n) {
                    'n' -> '\n'
                    'r' -> '\r'
                    't' -> '\t'
                    'b' -> '\b'
                    'f' -> '\u000c'
                    '"', '\\', '/' -> n
                    else -> n
                },
            )
            i += 2
        }
        return out.toString()
    }

    private fun readJsonStringBody(src: String, start: Int): Pair<String, Boolean> {
        val out = StringBuilder()
        var i = start
        while (i < src.length) {
            val ch = src[i]
            if (ch == '\\') {
                if (i + 1 >= src.length) return out.toString() to false
                val n = src[i + 1]
                if (n == 'u') {
                    val hex = src.substring(i + 2, minOf(i + 6, src.length))
                    if (hex.length == 4 && hex.all { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }) {
                        out.append(hex.toInt(16).toChar())
                        i += 6
                        continue
                    }
                    return out.toString() to false
                }
                out.append(
                    when (n) {
                        'n' -> '\n'
                        'r' -> '\r'
                        't' -> '\t'
                        'b' -> '\b'
                        'f' -> '\u000c'
                        '"', '\\', '/' -> n
                        else -> n
                    },
                )
                i += 2
                continue
            }
            if (ch == '"') return out.toString() to true
            out.append(ch)
            i += 1
        }
        return out.toString() to false
    }
}
