package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject

/**
 * Mirrors src/lib/hostCapabilityDeclaration.ts. Create-time detection only: the finish
 * gate reads it. Runtime and persistence use the declared requestedCapabilities and
 * never scan code.
 */
object StudioHostCapabilities {
    private val CODE_FILE = Regex("""\.(js|mjs|cjs|html|htm)$""", RegexOption.IGNORE_CASE)

    fun starterRecordMethods(files: Map<String, String>): Set<String> {
        val script = files["shared/records.js"] ?: return emptySet()
        val modern = script.startsWith(";(function installAppRecordsV2() {")
        if (!modern && !script.startsWith(";(function installAppRecordsV1() {")) return emptySet()
        val raw = files.filterKeys { it != "shared/records.js" && !StudioAppTests.isTestAsset(it) && CODE_FILE.containsMatchIn(it) }.values.joinToString("\n")
        val code = raw.replace(Regex("""<!--[\s\S]*?-->|/\*[\s\S]*?\*/|//[^\n]*|`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'""")) { token ->
                if (token.value in setOf("'attachments'", "\"attachments\"") &&
                    raw.substring(token.range.last + 1).trimStart().startsWith(":")) " attachments "
                else if (!token.value.startsWith("`")) " " else
                    Regex("""\$\{([^}]*)\}""").findAll(token.value.replace(Regex("""\\."""), " ")).joinToString(" ") {
                        it.groupValues[1].replace(Regex(""""(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'"""), " ")
                    }
            }
        val aliases = mutableMapOf("appRecords" to "rows")
        if (modern) aliases["records"] = "rows"
        Regex("""\b(?:const|let|var)\s+([\w$]+)\s*=\s*(?:window\.)?(appRecords|records)\b(?:\.(table|settings|drafts|state|files|cache)\b)?""")
            .findAll(code).forEach {
                val (_, name, root, group) = it.groupValues
                if (root in aliases) aliases[name] = group.ifEmpty { "rows" }
            }
        val methods = mutableSetOf<String>()
        Regex("""(?:^|[^\w$.])(?:window\.)?([\w$]+)(?:\.(?:table\([^)]*\)|(settings|drafts|state|files)))?\.(\w+)\s*\(""")
            .findAll(code).forEach {
                val (_, name, group, op) = it.groupValues
                val root = aliases[name] ?: return@forEach
                if (root == "cache") return@forEach
                if (group.ifEmpty { root } == "files") {
                    if (op != "release" && op != "pick") methods.add("blob")
                    if (op == "export") methods.add("export")
                } else if (op in setOf("list", "page", "get", "count", "sum")) methods.add("list")
                else if (op in setOf("add", "prepareAdd", "update", "remove", "set")) methods.add("write")
            }
        if (modern && "write" in methods && Regex("""\battachments\b""").containsMatchIn(code)) methods.add("blob")
        return methods
    }

    fun detect(files: Map<String, String>): JSONArray {
        val blob =
            files
                .filterKeys { CODE_FILE.containsMatchIn(it) }
                .values
                .joinToString("\n")
        val out = JSONArray()
        fun add(connectionId: String, capabilities: List<String>, description: String) {
            out.put(
                JSONObject()
                    .put("connectionId", connectionId)
                    .put("capabilities", JSONArray(capabilities))
                    .put("description", description),
            )
        }
        if (
            Regex("""\b(?:sepzok|pocket|zaoget|sepzap)\.ai\.(?:chat|chatStream|getProviders|selectProvider|onProvidersChange)\b""")
                .containsMatchIn(blob) ||
                Regex("""invoke(?:Stream)?\(\s*['"](?:sepzok|pocket|zaoget|sepzap)-llm['"]""").containsMatchIn(blob)
        ) {
            add("sepzok-llm", listOf("chat_completions"), "宿主 OpenAI 兼容 chat")
        }
        if (
            Regex("""\b(?:sepzok|pocket|zaoget|sepzap)\.(?:slm|reply)\.(?:chat|chatStream|getProviders|selectProvider|onProvidersChange)\b""")
                .containsMatchIn(blob) ||
                Regex("""invoke(?:Stream)?\(\s*['"](?:sepzok|pocket|zaoget|sepzap)-(?:slm|reply)['"]""").containsMatchIn(blob)
        ) {
            add("sepzok-reply", listOf("chat_completions"), "本地 AI")
        }
        if (
            Regex("""\b(?:sepzok|pocket|zaoget|sepzap)\.image\.generate\b""").containsMatchIn(blob) ||
                Regex("""invoke(?:Stream)?\(\s*['"](?:sepzok|pocket|zaoget|sepzap)-image['"]""").containsMatchIn(blob)
        ) {
            add("sepzok-image", listOf("image_generation"), "本机出图")
        }
        if (
            Regex("""\b(?:sepzok|pocket|zaoget|sepzap)\.ocr\.recognize\b""").containsMatchIn(blob) ||
                Regex("""invoke(?:Stream)?\(\s*['"](?:sepzok|pocket|zaoget|sepzap)-ocr['"]""").containsMatchIn(blob)
        ) {
            add("sepzok-ocr", listOf("recognize"), "本机识字")
        }
        if (
            Regex("""\b(?:sepzok|pocket|zaoget|sepzap)\.video\.edit\b""").containsMatchIn(blob) ||
                Regex("""invoke(?:Stream)?\(\s*['"](?:sepzok|pocket|zaoget|sepzap)-video['"]""").containsMatchIn(blob)
        ) {
            add("sepzok-video", listOf("edit"), "本机视频剪辑")
        }
        val speechCaps = ArrayList<String>()
        if (
            Regex("""\b(?:sepzok|pocket|zaoget|sepzap)\.speech\.(?:recognize|listen|record)\b""").containsMatchIn(blob) ||
                Regex("""['"]speech_recognize['"]""").containsMatchIn(blob)
        ) {
            speechCaps.add("speech_recognize")
        }
        if (
            Regex("""\b(?:sepzok|pocket|zaoget|sepzap)\.speech\.speak\b""").containsMatchIn(blob) ||
                Regex("""['"]speech_synthesis['"]""").containsMatchIn(blob)
        ) {
            speechCaps.add("speech_synthesis")
        }
        if (speechCaps.isNotEmpty()) {
            add("sepzok-speech", speechCaps, "语音")
        }
        if (Regex("""\b(?:sepzok|pocket|zaoget|sepzap)\.camera\b""").containsMatchIn(blob)) {
            add("sepzok-camera", listOf("camera_preview"), "实时开镜")
        }
        if (Regex("""\b(?:sepzok|pocket|zaoget|sepzap)\.detect\b""").containsMatchIn(blob)) {
            val detectCaps = mutableListOf("detect")
            if (Regex("""\.watch\b""").containsMatchIn(blob) || Regex("""['"]watch['"]""").containsMatchIn(blob)) {
                detectCaps.add("watch")
            }
            add("sepzok-detect", detectCaps, "找脸与物体")
        }
        if (
            Regex("""\bsepzok\.decision\b""").containsMatchIn(blob) ||
                Regex("""invoke(?:Stream)?\(\s*['"]sepzok-decision['"]""").containsMatchIn(blob)
        ) {
            add("sepzok-decision", listOf("systemOne"), "本机决策")
        }
        if (Regex("""\b(?:sepzok|pocket|zaoget|sepzap)\.media\b""").containsMatchIn(blob)) {
            add("sepzok-media", listOf("media_pick"), "拍照、相册选图或实时扫码")
        }
        if ("export" in starterRecordMethods(files) || Regex("""\b(?:sepzok|pocket|zaoget|sepzap)\.files\b""").containsMatchIn(blob)) {
            add("sepzok-files", listOf("files_save"), "保存图片、视频或文件到这台设备")
        }
        if (Regex("""\b(?:sepzok|pocket|zaoget|sepzap)\.activity\b""").containsMatchIn(blob)) {
            add("sepzok-activity", listOf("activity_steps"), "读取本机步数")
        }
        if (Regex("""\b(?:sepzok|pocket|zaoget|sepzap)\.motion\b""").containsMatchIn(blob)) {
            add("sepzok-motion", listOf("motion"), "读取本机体感")
        }
        val voxelFile =
            files.keys.any { name ->
                Regex("""(^|/)voxel\.json$""", RegexOption.IGNORE_CASE).containsMatchIn(name) ||
                    Regex("""(^|/)world\.pvox$""", RegexOption.IGNORE_CASE).containsMatchIn(name)
            }
        if (Regex("""\b(?:sepzok|pocket|zaoget|sepzap)\.voxel\b""").containsMatchIn(blob) || voxelFile) {
            add("sepzok-voxel", listOf("world"), "体素世界")
        }
        if (Regex("""\b(?:sepzok|pocket|zaoget|sepzap)\.shake\b""").containsMatchIn(blob)) {
            add("sepzok-shake", listOf("shake"), "读取本机摇动")
        }
        if (
            Regex("""\b(?:sepzok|pocket|zaoget|sepzap)\.translate\b""").containsMatchIn(blob) ||
                Regex("""invoke(?:Stream)?\(\s*['"](?:sepzok|pocket|zaoget|sepzap)-translate['"]""").containsMatchIn(blob)
        ) {
            add("sepzok-translate", listOf("translate"), "中英互译")
        }
        if (
            Regex("""\b(?:sepzok|pocket|zaoget|sepzap)\.web\b""").containsMatchIn(blob) ||
                Regex("""invoke(?:Stream)?\(\s*['"](?:sepzok|pocket|zaoget|sepzap)-web['"]""").containsMatchIn(blob)
        ) {
            val webCaps = mutableListOf("web_search")
            if (
                Regex("""['"]news_headlines['"]""").containsMatchIn(blob) ||
                    Regex("""\b(?:sepzok|pocket|zaoget|sepzap)\.web\.news\b""").containsMatchIn(blob)
            ) {
                webCaps.add("news_headlines")
            }
            add("sepzok-web", webCaps, "联网搜索与时效新闻")
        }
        val appCode = files.filterKeys { !StudioAppTests.isTestAsset(it) && CODE_FILE.containsMatchIn(it) }.values.joinToString("\n")
        val methods = Regex("""\b(?:sepzok|pocket|zaoget|sepzap)\.store\.(\w+)\s*\(""")
            .findAll(appCode).map { it.groupValues[1] }.toSet()
        val starter = starterRecordMethods(files)
        val caps = mutableListOf<String>()
        if("list" in starter || methods.any { it in setOf("read","search") }) caps.add("store_read")
        if("write" in starter || methods.any { it in setOf("create","write","unlink") }) caps.add("store_write")
        if("blob" in starter || methods.any { it in setOf("putBlob","getBlob","deleteBlob") }) caps.add("store_blob")
        if(caps.isNotEmpty()) add("sepzok-store",caps,"应用记录")
        return out
    }

    fun rewriteConnectionId(id: String): String {
        val trimmed = id.trim()
        for (leg in listOf("pocket-", "zaoget-", "sepzap-", "suyzoy-", "sepzod-")) {
            if (trimmed.startsWith(leg)) {
                return "sepzok-" + trimmed.removePrefix(leg)
            }
        }
        return trimmed
    }

    fun parseArray(raw: String?): JSONArray? {
        if (raw.isNullOrBlank()) return null
        return try {
            JSONArray(raw)
        } catch (_: Exception) {
            null
        }
    }

    /** Detected host uses that `declared` does not cover (connection + capability). */
    fun undeclared(files: Map<String, String>, declared: JSONArray?): JSONArray {
        val have = HashMap<String, MutableSet<String>>()
        if (declared != null) {
            for (i in 0 until declared.length()) {
                val row = declared.optJSONObject(i) ?: continue
                val id = rewriteConnectionId(row.optString("connectionId"))
                if (id.isEmpty()) continue
                val set = have.getOrPut(id) { HashSet() }
                val caps = row.optJSONArray("capabilities") ?: continue
                for (c in 0 until caps.length()) set.add(caps.optString(c))
            }
        }
        val out = JSONArray()
        val detected = detect(files)
        for (i in 0 until detected.length()) {
            val use = detected.optJSONObject(i) ?: continue
            val id = rewriteConnectionId(use.optString("connectionId"))
            if (id.isEmpty()) continue
            val caps = use.optJSONArray("capabilities") ?: continue
            val missing = JSONArray()
            for (c in 0 until caps.length()) {
                val cap = caps.optString(c)
                if (have[id]?.contains(cap) != true) missing.put(cap)
            }
            if (missing.length() > 0) {
                out.put(
                    JSONObject(use.toString())
                        .put("connectionId", id)
                        .put("capabilities", missing),
                )
            }
        }
        return out
    }
}
