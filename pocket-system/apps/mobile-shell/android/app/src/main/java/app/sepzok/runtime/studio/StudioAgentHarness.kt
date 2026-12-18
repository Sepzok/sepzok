package app.sepzok.runtime.studio

import java.io.File
import java.nio.charset.StandardCharsets

/** Same classic scripts as src/lib/runtime/agentHarness (copied into APK resources). */
object StudioAgentHarness {
    const val HELPERS_PATH = "__sepzok-agent-helpers.js"
    const val INTERACT_PATH = "__sepzok-agent-interact.js"
    const val TEST_PATH = "__sepzok-agent-test.js"

    fun helpers(): String = load("helpers.js")

    fun interact(): String = load("interact.js")

    fun test(): String = load("test.js")

    fun scriptFor(path: String): String? {
        return when (path) {
            HELPERS_PATH -> helpers()
            INTERACT_PATH -> interact()
            TEST_PATH -> test()
            else -> null
        }
    }

    fun inject(
        html: String,
        helpers: Boolean,
        interact: Boolean = false,
        test: Boolean = false,
        extras: List<String> = emptyList(),
    ): String {
        val tags = StringBuilder()
        if (helpers) tags.append("""<script src="$HELPERS_PATH"></script>""")
        if (test) tags.append("""<script src="$TEST_PATH"></script>""")
        if (interact) tags.append("""<script src="$INTERACT_PATH"></script>""")
        for (extra in extras) tags.append(embedScript(extra))
        val block = tags.toString()
        if (block.isEmpty()) return html
        val close = Regex("</body>", RegexOption.IGNORE_CASE)
        val match = close.find(html)
        return if (match != null) {
            html.substring(0, match.range.first) + block + html.substring(match.range.first)
        } else {
            html + block
        }
    }

    fun embedScript(body: String): String {
        val safe = body.replace("</script", "<\\/script", ignoreCase = true)
        return "<script>\n$safe\n</script>"
    }

    private fun load(name: String): String {
        val resourceNames =
            listOf(
                "studio-agent-harness/$name",
                "studio-catalog/studio-agent-harness/$name",
            )
        val loader = StudioAgentHarness::class.java.classLoader
        for (res in resourceNames) {
            val stream = loader?.getResourceAsStream(res) ?: continue
            return stream.use { it.readBytes().toString(StandardCharsets.UTF_8) }
        }
        var dir: File? = File(System.getProperty("user.dir") ?: ".")
        repeat(8) {
            val current = dir ?: return@repeat
            val candidates =
                listOf(
                    File(current, "src/lib/runtime/agentHarness/$name"),
                    File(
                        current,
                        "apps/mobile-shell/android/app/build/generated/studioCatalog/studio-agent-harness/$name",
                    ),
                )
            for (file in candidates) {
                if (file.isFile) return file.readText(StandardCharsets.UTF_8)
            }
            dir = current.parentFile
        }
        throw IllegalStateException("missing Studio agent harness $name")
    }
}
