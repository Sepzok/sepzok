package app.sepzok.runtime.studio

/**
 * Host-supplied JS syntax parser (V8 WebView on Android; Node/engine in JVM tests).
 * Returns null when [source] is syntactically valid classic JavaScript, or an error
 * message describing the parse failure.
 */
fun interface StudioScriptSyntaxChecker {
    fun checkScript(source: String, label: String): String?
}

/**
 * Twin of src/lib/agent/syntaxGate.ts static classic-script parse checks.
 * Validates .js files and classic inline <script> bodies in .html/.htm.
 */
object StudioScriptSyntaxGate {
    private val SCRIPT_TAG = Regex("""<script\b([^>]*)>([\s\S]*?)</script>""", RegexOption.IGNORE_CASE)
    private val TYPE_ATTR = Regex("""\btype\s*=\s*["']([^"']+)["']""", RegexOption.IGNORE_CASE)

    private fun isClassicScriptType(attrs: String): Boolean {
        val m = TYPE_ATTR.find(attrs) ?: return true
        val t = m.groupValues[1].trim().lowercase()
        return t.isEmpty() || t == "text/javascript" || t == "application/javascript"
    }

    fun assertFile(
        path: String,
        content: String,
        checker: StudioScriptSyntaxChecker?,
    ) {
        if (checker == null) return
        val lower = path.lowercase()
        if (lower.endsWith(".js")) {
            val err = checker.checkScript(content, path)
            if (!err.isNullOrBlank()) {
                throw IllegalStateException("语法错误（$path）：$err")
            }
            return
        }
        if (!lower.endsWith(".html") && !lower.endsWith(".htm")) return
        var index = 0
        for (match in SCRIPT_TAG.findAll(content)) {
            index += 1
            val attrs = match.groupValues[1]
            val body = match.groupValues[2]
            if (!isClassicScriptType(attrs)) continue
            if (body.isBlank()) continue
            val label = "$path <script>#$index"
            val err = checker.checkScript(body, label)
            if (!err.isNullOrBlank()) {
                throw IllegalStateException("语法错误（$label）：$err")
            }
        }
    }
}
