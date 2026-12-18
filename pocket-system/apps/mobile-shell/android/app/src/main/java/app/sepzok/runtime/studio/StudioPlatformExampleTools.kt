package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject
import java.io.File

object StudioPlatformExampleTools {
    fun listPlatformExamples(): String {
        val rows = loadExampleIndex()
        val lines = rows.map { "- ${it.optString("id")}：${it.optString("title")}" }
        return (listOf("平台能力代码参考 ${rows.size} 条。已有 id 直接 read_platform_example。") + lines)
            .joinToString("\n")
    }

    fun readPlatformExample(args: JSONObject): StudioToolResult {
        val id = args.optString("id").trim()
        if (id.isEmpty()) return StudioToolResult("read_platform_example 需要 id", isError = true)
        val row = loadExampleIndex().firstOrNull { it.optString("id") == id }
            ?: return StudioToolResult("未知示例 id：$id", isError = true)
        val filename = row.optString("filename").ifBlank { "$id.js" }
        val body = loadExampleBody(filename, id)
        val header = "${row.optString("title")}\n${row.optString("description")}"
        return StudioToolResult(if (body.isNullOrBlank()) header else "$header\n\n$body")
    }

    private fun loadExampleIndex(): List<JSONObject> {
        val raw = loadIndexJson() ?: return emptyList()
        val arr =
            try {
                JSONArray(raw)
            } catch (_: Exception) {
                return emptyList()
            }
        val out = ArrayList<JSONObject>(arr.length())
        for (i in 0 until arr.length()) {
            arr.optJSONObject(i)?.let { out.add(it) }
        }
        return out
    }

    private fun loadIndexJson(): String? {
        val loader = StudioExtraTools::class.java.classLoader
        val stream =
            loader?.getResourceAsStream("studio/platform-examples-index.json")
                ?: loader?.getResourceAsStream("studio-catalog/platform-examples-index.json")
        if (stream != null) return stream.bufferedReader().use { it.readText() }
        val generated = File("apps/mobile-shell/android/app/src/test/resources/studio/platform-examples-index.json")
        if (generated.isFile) return generated.readText()
        val cwd = File("src/test/resources/studio/platform-examples-index.json")
        if (cwd.isFile) return cwd.readText()
        return null
    }

    private fun loadExampleBody(filename: String, id: String): String? {
        val safe = filename.replace("..", "")
        val loader = StudioExtraTools::class.java.classLoader
        val packed =
            loader?.getResourceAsStream("studio-catalog/examples/$safe")
                ?: loader?.getResourceAsStream("studio-catalog/examples/$id.js")
        if (packed != null) return packed.bufferedReader().use { it.readText() }
        val candidates =
            listOf(
                File("src/lib/agent/platform-examples/$safe"),
                File("../src/lib/agent/platform-examples/$safe"),
                File("../../../../../../../src/lib/agent/platform-examples/$safe"),
            )
        for (file in candidates) {
            if (file.isFile) return file.readText()
        }
        return null
    }
}
