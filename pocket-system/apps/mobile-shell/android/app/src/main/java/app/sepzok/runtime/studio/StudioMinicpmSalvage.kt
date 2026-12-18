package app.sepzok.runtime.studio

/** Twin of src/lib/agent/minicpmSalvageFiles.ts */
object StudioMinicpmSalvage {
    private val FENCE =
        Regex("""^```([a-zA-Z0-9_-]*)[^\n]*\n([\s\S]*?)```""", RegexOption.MULTILINE)
    private val STYLES_REF =
        Regex("""href\s*=\s*["']?(?:\.\./|\./)?styles\.css\b""", RegexOption.IGNORE_CASE)
    private val MAIN_JS_REF =
        Regex("""src\s*=\s*["']?(?:\.\./|\./)?main\.js\b""", RegexOption.IGNORE_CASE)

    private val CDATA_PATH =
        Regex(
            """\bname="path"\s*>\s*(index\.html|styles\.css|main\.js)\s+name="content(?:s)?"\s*>\s*<!\[CDATA\[([\s\S]*?)]]>""",
            RegexOption.IGNORE_CASE,
        )
    private val LABEL =
        Regex(
            """(?:^|\n)[ \t]*(?:当前[ \t]+)?(index\.html|styles\.css|main\.js)[ \t]*[:：][ \t]*""",
            setOf(RegexOption.IGNORE_CASE, RegexOption.MULTILINE),
        )

    fun extract(text: String): Map<String, String> {
        val out = linkedMapOf<String, String>()
        for (match in CDATA_PATH.findAll(text)) {
            val path = match.groupValues.getOrNull(1).orEmpty()
            val body = match.groupValues.getOrNull(2).orEmpty().trimEnd()
            if (path.isNotBlank() && body.isNotBlank()) out.putIfAbsent(path, body)
        }
        for (match in FENCE.findAll(text)) {
            val lang = match.groupValues.getOrNull(1).orEmpty()
            val body = match.groupValues.getOrNull(2).orEmpty().trimEnd()
            if (body.isBlank()) continue
            val start = match.range.first
            val nearby = text.substring(maxOf(0, start - 200), start)
            val path = langToPath(lang) ?: labelToPath(nearby) ?: continue
            out.putIfAbsent(path, body)
        }
        val labels = LABEL.findAll(text).toList()
        for ((index, match) in labels.withIndex()) {
            val path = match.groupValues.getOrNull(1).orEmpty()
            if (path.isBlank() || out.containsKey(path)) continue
            val start = match.range.last + 1
            val end = labels.getOrNull(index + 1)?.range?.first ?: text.length
            val raw = text.substring(start, end).trim()
            if (raw.startsWith("```") || raw.isBlank()) continue
            out[path] = raw
        }
        return out
    }

    fun plan(
        extracted: Map<String, String>,
        workspaceFiles: Map<String, String>,
        emptyStarter: Boolean,
    ): Map<String, String>? {
        val html = extracted["index.html"]
        if (html != null) {
            for (path in neededSiblings(html)) {
                if (extracted[path].isNullOrBlank()) return null
            }
            val out = linkedMapOf("index.html" to html)
            extracted["styles.css"]?.let { out["styles.css"] = it }
            extracted["main.js"]?.let { out["main.js"] = it }
            return out
        }
        val existing = workspaceFiles["index.html"].orEmpty()
        if (existing.isBlank() || emptyStarter) return null
        val out = linkedMapOf<String, String>()
        extracted["styles.css"]?.let { out["styles.css"] = it }
        extracted["main.js"]?.let { out["main.js"] = it }
        return out.ifEmpty { null }
    }

    fun apply(
        text: String,
        workspace: StudioWorkspace,
    ): List<String>? {
        if (!StudioLoopDecide.isSuite(workspace.packId)) return null
        val planned =
            plan(extract(text), workspace.allFiles(), StudioEmptyStarter.isEmpty(workspace))
                ?: return null
        if (planned.isEmpty()) return null
        for ((path, body) in planned) {
            workspace.putFile(path, body)
            workspace.readPaths.add(path)
            StudioFileToolShape.applyFirstWriteReveal(workspace, path, "")
        }
        workspace.mutatedThisRun = true
        workspace.lastPreviewCheckOk = false
        return planned.keys.toList()
    }

    private fun langToPath(lang: String): String? =
        when (lang.trim().lowercase()) {
            "html" -> "index.html"
            "css" -> "styles.css"
            "javascript", "js" -> "main.js"
            else -> null
        }

    private fun lastIndexOf(nearby: String, pattern: String): Int {
        val regex = Regex(pattern, RegexOption.IGNORE_CASE)
        var last = -1
        for (match in regex.findAll(nearby)) {
            last = match.range.first
        }
        return last
    }

    private fun labelToPath(nearby: String): String? {
        val html = lastIndexOf(nearby, """\bindex\.html\b""")
        val css = lastIndexOf(nearby, """\bstyles\.css\b""")
        val js = lastIndexOf(nearby, """\bmain\.js\b""")
        var path: String? = null
        var best = -1
        if (html > best) {
            path = "index.html"
            best = html
        }
        if (css > best) {
            path = "styles.css"
            best = css
        }
        if (js > best) {
            path = "main.js"
        }
        return path
    }

    private fun neededSiblings(html: String): List<String> {
        val need = mutableListOf<String>()
        if (STYLES_REF.containsMatchIn(html)) need.add("styles.css")
        if (MAIN_JS_REF.containsMatchIn(html)) need.add("main.js")
        return need
    }
}
