package app.sepzok.runtime.studio

/**
 * Twin of src/lib/agent/htmlIdPreserve.ts.
 * HTML must keep ids that JS / tests still reference with string literals.
 * write/edit reject only when this write removes such an id.
 * JS may name ids the page does not have yet; check_preview still fails until they match.
 */
object StudioHtmlIdPreserve {
    private val HTML_ID =
        Regex("""\bid\s*=\s*["']([A-Za-z][\w:.-]*)["']""")
    private val GET_BY_ID =
        Regex("""\b(?:getElementById|byId)\(\s*['"]([A-Za-z][\w:.-]*)['"]""")
    private val HASH_ID_IN_STRING =
        Regex("""['"`](?:[^'"`]*?)#([A-Za-z][\w:.-]*)""")
    private val HEX_COLOR = Regex("""^[0-9a-fA-F]{3,8}$""")

    private fun isHtmlPath(path: String): Boolean {
        val lower = path.lowercase().removePrefix("./")
        return lower.endsWith(".html") || lower.endsWith(".htm")
    }

    private fun isScriptPath(path: String): Boolean {
        val lower = path.lowercase().removePrefix("./")
        return lower.endsWith(".js") || lower.endsWith(".mjs")
    }

    fun collectHtmlIds(html: String): Set<String> =
        HTML_ID.findAll(html).map { it.groupValues[1] }.toSet()

    fun collectLiteralIdRefs(source: String, hashSelectors: Boolean = true): Set<String> {
        val refs = LinkedHashSet<String>()
        GET_BY_ID.findAll(source).forEach { refs.add(it.groupValues[1]) }
        if (!hashSelectors) return refs
        HASH_ID_IN_STRING.findAll(source).forEach { match ->
            val id = match.groupValues[1]
            if (!HEX_COLOR.matches(id)) refs.add(id)
        }
        return refs
    }

    fun missingIds(files: Map<String, String>): List<String> {
        val hasHtml = files.keys.any { isHtmlPath(it) }
        if (!hasHtml) return emptyList()
        val ids = LinkedHashSet<String>()
        for ((path, body) in files) {
            if (isHtmlPath(path)) ids.addAll(collectHtmlIds(body))
        }
        val refs = LinkedHashSet<String>()
        for ((path, body) in files) {
            if (isHtmlPath(path)) {
                refs.addAll(collectLiteralIdRefs(body, hashSelectors = false))
            } else if (isScriptPath(path)) {
                refs.addAll(collectLiteralIdRefs(body))
            }
        }
        return refs.filter { it !in ids }.sorted()
    }

    /** Ids this HTML write removed that no remaining page still has, and JS/tests still reference. */
    fun idsDroppedWhileReferenced(
        before: Map<String, String>,
        path: String,
        nextBody: String,
    ): List<String> {
        if (!isHtmlPath(path)) return emptyList()
        val oldIds = collectHtmlIds(before[path] ?: "")
        if (oldIds.isEmpty()) return emptyList()
        val proposed = HashMap(before)
        proposed[path] = nextBody
        val stillThere = LinkedHashSet<String>()
        for ((filePath, body) in proposed) {
            if (isHtmlPath(filePath)) stillThere.addAll(collectHtmlIds(body))
        }
        val refs = LinkedHashSet<String>()
        for ((filePath, body) in proposed) {
            if (isHtmlPath(filePath)) {
                refs.addAll(collectLiteralIdRefs(body, hashSelectors = false))
            } else if (isScriptPath(filePath)) {
                refs.addAll(collectLiteralIdRefs(body))
            }
        }
        return oldIds.filter { it !in stillThere && it in refs }.sorted()
    }

    fun missingNote(missing: List<String>, locale: String): String? {
        if (missing.isEmpty()) return null
        val list = missing.joinToString(", ")
        return if (locale == "en") {
            "JS/tests still reference ids that are not in HTML yet: $list. " +
                "Add them to the page, or drop the references. check_preview fails until then."
        } else {
            "JS/测试仍引用这些 id，但页面上还没有：$list。" +
                "请写进 HTML，或先去掉引用。在这之前 check_preview 不会通过。"
        }
    }

    fun message(missing: List<String>, locale: String): String {
        val list = missing.joinToString(", ")
        return if (locale == "en") {
            "HTML must keep ids still referenced by JS/tests: $list. " +
                "Restore those ids, or update JS/tests first to drop the references, then change HTML."
        } else {
            "HTML 里不能去掉 JS/测试仍在用的 id：$list。" +
                "请把这些 id 留在页面上，或先改 JS/测试去掉引用再改 HTML。"
        }
    }

    fun error(files: Map<String, String>, locale: String): String? {
        val missing = missingIds(files)
        if (missing.isEmpty()) return null
        return message(missing, locale)
    }

    fun assertFiles(files: Map<String, String>, locale: String) {
        val err = error(files, locale) ?: return
        throw IllegalStateException(err)
    }
}
