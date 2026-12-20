package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener

object StudioAgentTools {
    val CHROMIUM_TOOLS =
        setOf(
            "check_preview",
            "interact_preview",
            "run_tests",
            "install_generated_sprite",
        )

    val KOTLIN_META_TOOLS =
        setOf(
            "set_icon",
            "list_icons",
            "search_icons",
            "update_create_plan",
            "update_app_spec",
            "suggest_idea",
            "update_idea",
            "adopt_idea",
            "list_platform_examples",
            "read_platform_example",
            "list_asset_kits",
            "ensure_asset_module",
            "list_art_media",
            "ensure_art_media",
            "list_agent_workflows",
            "read_agent_workflow",
            "list_official_templates",
            "read_official_template_file",
            "search_harness_rules",
            "read_harness_rule",
            "list_direction_nodes",
            "expand_direction_node",
            "search_app_history",
            "read_app_history",
            "list_capabilities",
            "call_capability",
            "read_provider_docs",
            "register_http_routes",
            "list_installed_apps",
            "summarize_installed_app",
            "list_app_storage",
            "read_app_storage",
            "run_data_migration",
            "run_db_migration",
            "list_app_versions",
            "restore_app_version",
            "commit_app_version",
        )

    const val CHROMIUM_TOOL_UNAVAILABLE = "预览页还不能完成这个操作。"

    const val TASK_BRIEF_MAX_CHARS = 2_000

    const val WRITE_FILE_MISSING_BODY =
        "缺少文件正文。write_file 必须带 contents。不要传 chars（那是历史占位字数，不是正文）。请把全文放在 contents。"

    const val WRITE_FILE_BODY_NOT_TEXT =
        "contents 必须是文件正文文本。不要传对象或数字；分行请用字符串数组。"

    const val EDIT_FILE_MISSING_PAIR =
        "缺少要替换的原文。edit_file 必须带 old_string 与 new_string。不要传 old_chars / new_chars（那是历史占位字数，不是原文）。请先 read_file，再把文件里的原文原样放入 old_string。"

    const val FILE_TOOL_COMPRESSED_NOTE =
        "正文已从对话历史压缩，不是文件原文。不要抄 _note / _compressed。请 read_file 后再用真实 old_string 或 contents。"

    const val READ_FILE_MAX_CHARS = 12_000

    const val FILE_TOOL_OMITTED_STUB =
        "这是历史压缩标记，不是文件原文。请先 read_file，再把读到的原文放入 old_string / contents，不要抄 _note 或 [omitted … chars]。"

    /** Schema name first; then names models actually send. Keep in sync with tools/aliases.ts. */
    fun canonicalName(name: String): String =
        when (name) {
            "list_platform_example" -> "list_platform_examples"
            "read_platform_examples" -> "read_platform_example"
            "http_get" -> "fetch_web_page"
            "fetch_url" -> "fetch_web_page"
            else -> name
        }

    /** Old in-flight history stub. Keep detecting; do not emit in new slim. */
    fun omittedStub(chars: Int): String =
        "[omitted ${chars.coerceAtLeast(0)} chars — re-read and pass verbatim]"

    fun isOmittedStub(text: String): Boolean {
        val t = text.trim()
        if (Regex("""^\[omitted \d+ chars""").containsMatchIn(t)) return true
        return t.contains("已从对话历史压缩")
    }

    /** Keep in sync with fileTools.ts WRITE_FILE_MAX_CHARS. */
    const val WRITE_FILE_MAX_CHARS = 512_000

    /** Keep in sync with fileTools.ts WRITE_FILE_DATA_URL_MAX_CHARS. */
    const val WRITE_FILE_DATA_URL_MAX_CHARS = 200_000

    private val DATA_URL_IN_FILE =
        Regex("""data:[^\s"'<>]*;base64,[A-Za-z0-9+/=\s]+""")

    data class DirtyPatch(
        val files: Map<String, String>? = null,
        val deletedPaths: List<String>? = null,
    )

    /** UI / process log: path only on success; fail rows add keys + rejectKind. */
    fun slimFileToolArguments(name: String, arguments: String, isError: Boolean = false): String {
        if (name != "write_file" && name != "edit_file") return arguments
        val trimmed = arguments.trim()
        if (trimmed.isEmpty()) return arguments
        return StudioFileToolShape.slimLogArgs(name, trimmed, isError).toString()
    }

    /**
     * Path + marker only. Not for LLM request history — the next turn copies
     * that stub as file text. Heap sample and stub-shape tests only.
     */
    fun slimFileToolArgumentsForLlm(name: String, arguments: String): String {
        if (name != "write_file" && name != "edit_file") return arguments
        val trimmed = arguments.trim()
        if (trimmed.isEmpty()) return arguments
        val path = workspacePathFromArgs(trimmed)
        val parsed =
            try {
                parseFileToolArgs(trimmed)
            } catch (_: Exception) {
                JSONObject()
            }
        val body = workspaceFileBodyFromArgs(parsed)
        val pair = workspaceEditPairFromArgs(parsed)
        val omitted = if (name == "edit_file") pair != null else body != null
        return JSONObject()
            .apply {
                if (path.isNotEmpty()) put("path", path)
                if (omitted) {
                    put("_compressed", true)
                    put("_note", FILE_TOOL_COMPRESSED_NOTE)
                }
            }
            .toString()
    }

    fun openaiToolsJson(names: Set<String>, schemas: JSONArray): JSONArray {
        val out = JSONArray()
        val seen = HashSet<String>()
        for (i in 0 until schemas.length()) {
            val row = schemas.optJSONObject(i) ?: continue
            val toolName = row.optJSONObject("function")?.optString("name")?.trim().orEmpty()
            if (toolName.isNotEmpty() && toolName in names) {
                out.put(row)
                seen.add(toolName)
            }
        }
        val missing = names.filter { it !in seen }.sorted()
        if (missing.isNotEmpty()) {
            throw IllegalStateException("缺少工具 schema：${missing.joinToString()}")
        }
        return out
    }

    fun assertWorkspaceFileBudget(path: String, text: String) {
        val body = text
        if (body.length > WRITE_FILE_MAX_CHARS) {
            throw IllegalStateException(
                "文件 $path 太大（${body.length} 字符，上限 $WRITE_FILE_MAX_CHARS）。请拆成多个文件，不要把大图写成 data URL。",
            )
        }
        for (match in DATA_URL_IN_FILE.findAll(body)) {
            if (match.value.length <= WRITE_FILE_DATA_URL_MAX_CHARS) continue
            throw IllegalStateException(
                "文件 $path 里的 data URL 太大（${match.value.length} 字符，上限 $WRITE_FILE_DATA_URL_MAX_CHARS）。请用图标目录或拆出资源，不要把整图嵌进页面。",
            )
        }
    }

    fun dirtyFromDiff(
        before: Map<String, String>,
        after: Map<String, String>,
    ): DirtyPatch {
        val files = LinkedHashMap<String, String>()
        val deleted = ArrayList<String>()
        for ((path, body) in after) {
            if (before[path] != body) files[path] = body
        }
        for (path in before.keys) {
            if (!after.containsKey(path)) deleted.add(path)
        }
        return DirtyPatch(
            files = files.takeIf { it.isNotEmpty() },
            deletedPaths = deleted.takeIf { it.isNotEmpty() },
        )
    }

    fun dirtyPatch(
        name: String,
        arguments: String,
        workspace: StudioWorkspace,
        isError: Boolean,
    ): DirtyPatch {
        if (isError) return DirtyPatch()
        if (name != "write_file" && name != "edit_file" && name != "delete_file") {
            return DirtyPatch()
        }
        val path =
            try {
                cleanPath(workspacePathFromArgs(parseFileToolArgs(arguments)))
            } catch (_: Exception) {
                return DirtyPatch()
            }
        if (path.isEmpty()) return DirtyPatch()
        if (name == "delete_file") return DirtyPatch(deletedPaths = listOf(path))
        val body = workspace.file(path) ?: return DirtyPatch()
        return DirtyPatch(files = mapOf(path to body))
    }

    const val EMPTY_WORKSPACE_PATH_HINT =
        "空路径。请先 list_files，再传入已有相对路径（如 index.html）。"

    /** Schema field first; then aliases models actually send. Keep in sync with paths.ts. */
    private val WORKSPACE_PATH_KEYS =
        listOf("path", "file", "filename", "filepath", "file_path")
    private val GREP_QUERY_KEYS = listOf("query", "pattern")
    private val FILE_BODY_KEYS = listOf("contents", "content", "text", "body")
    private val EDIT_OLD_KEYS = listOf("old_string", "old_text")
    private val EDIT_NEW_KEYS = listOf("new_string", "new_text")

    /** Ported in Kotlin. Chromium tools go through StudioToolHost, not executeTool. */
    val KOTLIN_DATA_TOOLS =
        setOf(
            "list_files",
            "read_file",
            "grep_file",
            "explore_readonly",
            "write_file",
            "edit_file",
            "delete_file",
            "rename_file",
            "run_command",
            "show_diff",
            "set_meta",
            "ask_user",
            "request_http_gateway",
            "finish",
            "check_preview",
            "fetch_web_page",
            "update_task_brief",
        ) + KOTLIN_META_TOOLS

    val MUTATING_TOOLS =
        setOf(
            "write_file",
            "edit_file",
            "delete_file",
            "rename_file",
            "set_meta",
            "set_icon",
            "update_task_brief",
            "run_data_migration",
            "run_db_migration",
            "restore_app_version",
            "commit_app_version",
        )

    fun invalidWorkspacePathReason(path: String?): String? {
        if (path.isNullOrBlank()) {
            return "path 不能为空。$EMPTY_WORKSPACE_PATH_HINT"
        }
        return null
    }

    fun workspacePathFromArgs(args: Any?): String {
        when (args) {
            is String -> {
                val trimmed = args.trim()
                if (trimmed.isEmpty()) return ""
                if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
                    return try {
                        workspacePathFromArgs(JSONTokener(trimmed).nextValue())
                    } catch (_: Exception) {
                        ""
                    }
                }
                return trimmed
            }
            is JSONObject -> {
                for (key in WORKSPACE_PATH_KEYS) {
                    val value = jsonTrimmedString(args, key)
                    if (value.isNotEmpty()) return value
                }
                val nested =
                    when {
                        args.has("arguments") && !args.isNull("arguments") -> args.get("arguments")
                        args.has("parameters") && !args.isNull("parameters") -> args.get("parameters")
                        else -> null
                    }
                if (nested != null && nested !== args) {
                    return workspacePathFromArgs(nested)
                }
                return ""
            }
            else -> return ""
        }
    }

    fun workspaceQueryFromArgs(args: Any?): String {
        return when (args) {
            is JSONObject -> {
                for (key in GREP_QUERY_KEYS) {
                    val value = jsonTrimmedString(args, key)
                    if (value.isNotEmpty()) return value
                }
                ""
            }
            is String -> args.trim()
            else -> ""
        }
    }

    fun workspaceFileBodyFromArgs(args: Any?): String? {
        when (args) {
            is String -> {
                val trimmed = args.trim()
                if (trimmed.isEmpty()) return null
                if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
                    return try {
                        workspaceFileBodyFromArgs(JSONTokener(trimmed).nextValue())
                    } catch (_: Exception) {
                        null
                    }
                }
                return null
            }
            is JSONObject -> {
                val direct = firstStringField(args, FILE_BODY_KEYS)
                if (direct != null) return direct
                val nested =
                    when {
                        args.has("arguments") && !args.isNull("arguments") -> args.get("arguments")
                        args.has("parameters") && !args.isNull("parameters") -> args.get("parameters")
                        else -> null
                    }
                if (nested != null && nested !== args) {
                    return workspaceFileBodyFromArgs(nested)
                }
                return null
            }
            else -> return null
        }
    }

    data class EditPair(val oldText: String, val newText: String)

    fun workspaceEditPairFromArgs(args: Any?): EditPair? {
        val rec =
            when (args) {
                is String -> {
                    val trimmed = args.trim()
                    if (!trimmed.startsWith("{")) return null
                    try {
                        JSONTokener(trimmed).nextValue() as? JSONObject
                    } catch (_: Exception) {
                        null
                    }
                }
                is JSONObject -> args
                else -> null
            } ?: return null
        val oldText = firstStringField(rec, EDIT_OLD_KEYS) ?: return null
        val newText = firstStringField(rec, EDIT_NEW_KEYS, allowEmpty = true) ?: return null
        return EditPair(oldText, newText)
    }

    fun parseFileToolArgs(raw: String): JSONObject {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return JSONObject()
        return try {
            when (val value = JSONTokener(trimmed).nextValue()) {
                is String -> unwrapJsonObjectString(value)
                is JSONObject -> value
                else -> JSONObject()
            }
        } catch (_: Exception) {
            if (workspacePathFromArgs(trimmed).isNotEmpty()) {
                JSONObject().put("path", trimmed)
            } else {
                throw IllegalArgumentException("工具参数不是合法 JSON：${trimmed.take(120)}")
            }
        }
    }

    fun cleanPath(path: String): String {
        val empty = invalidWorkspacePathReason(path)
        if (empty != null) {
            throw IllegalArgumentException("非法路径：$EMPTY_WORKSPACE_PATH_HINT")
        }
        val p = path.trim().removePrefix("./").trimStart('/')
        if (p.isEmpty() || p.contains("..") || p.contains('\\')) {
            throw IllegalArgumentException("非法路径：$path")
        }
        return p
    }

    fun parseArgs(raw: String): JSONObject {
        return try {
            if (raw.isBlank()) JSONObject() else JSONObject(raw)
        } catch (_: Exception) {
            throw IllegalArgumentException("工具参数不是合法 JSON：${raw.take(120)}")
        }
    }

    private fun jsonTrimmedString(obj: JSONObject, key: String): String {
        if (!obj.has(key) || obj.isNull(key)) return ""
        val value = obj.opt(key)
        return if (value is String) value.trim() else ""
    }

    /** Keep in sync with officialSse.mergeToolArguments / paths.parseFileToolArgs. */
    fun jsonFunctionArguments(fn: JSONObject): String {
        if (!fn.has("arguments") || fn.isNull("arguments")) return ""
        return when (val value = fn.get("arguments")) {
            is String -> value
            is JSONObject, is JSONArray -> value.toString()
            else -> ""
        }
    }

    private fun unwrapJsonObjectString(value: String): JSONObject {
        val inner = value.trim()
        if (inner.startsWith("{") || inner.startsWith("[")) {
            try {
                val nested = JSONTokener(inner).nextValue()
                if (nested is JSONObject) return nested
            } catch (_: Exception) {
                /* bare path that happens to look like JSON */
            }
        }
        return if (inner.isNotEmpty()) JSONObject().put("path", inner) else JSONObject()
    }

    private fun coerceTextField(value: Any?, allowEmpty: Boolean): String? {
        when (value) {
            is String -> return if (value.isNotEmpty() || allowEmpty) value else null
            is JSONArray -> {
                val parts = ArrayList<String>(value.length())
                for (i in 0 until value.length()) {
                    val item = value.opt(i)
                    if (item !is String) return null
                    parts.add(item)
                }
                val joined = parts.joinToString("\n")
                return if (joined.isNotEmpty() || allowEmpty) joined else null
            }
            else -> return null
        }
    }

    private fun firstStringField(
        obj: JSONObject,
        keys: List<String>,
        allowEmpty: Boolean = false,
    ): String? {
        for (key in keys) {
            if (!obj.has(key) || obj.isNull(key)) continue
            val text = coerceTextField(obj.opt(key), allowEmpty)
            if (text != null) return text
        }
        return null
    }

    fun fileBodyWrongTypeReason(args: JSONObject): String? {
        for (key in FILE_BODY_KEYS) {
            if (!args.has(key) || args.isNull(key)) continue
            if (coerceTextField(args.opt(key), allowEmpty = true) != null) return null
            return WRITE_FILE_BODY_NOT_TEXT
        }
        return null
    }
    fun executeDataTool(
        name: String,
        arguments: String,
        workspace: StudioWorkspace,
        preview: StudioPreviewRunner? = null,
        http: StudioHttpRunner? = null,
        historyLookup: StudioHistoryLookup? = null,
        ideaComplete: StudioIdeaComplete? = null,
        syntaxChecker: StudioScriptSyntaxChecker? = null,
    ): StudioToolResult =
        StudioAgentToolExec.executeDataTool(
            name,
            arguments,
            workspace,
            preview,
            http,
            historyLookup,
            ideaComplete,
            syntaxChecker,
        )

    fun dispatch(
        rawName: String,
        arguments: String,
        workspace: StudioWorkspace,
        preview: StudioPreviewRunner? = null,
        http: StudioHttpRunner? = null,
        chromium: StudioChromiumRunner? = null,
        historyLookup: StudioHistoryLookup? = null,
        ideaComplete: StudioIdeaComplete? = null,
        syntaxChecker: StudioScriptSyntaxChecker? = null,
    ): StudioToolResult {
        val name = canonicalName(rawName)
        val pathHint =
            if (name == "write_file" || name == "edit_file" || name == "delete_file") {
                try {
                    workspacePathFromArgs(parseFileToolArgs(arguments))
                } catch (_: Exception) {
                    ""
                }
            } else {
                ""
            }
        if (StudioIdeaDiscuss.shouldBlock(name, workspace, pathHint.ifBlank { null })) {
            if (StudioIdeaDiscuss.shouldBlockAskWhileWaiting(workspace)) {
                workspace.writeHeldForPlanStart = true
                return StudioToolResult(StudioIdeaDiscuss.writeHeldMessage(workspace.locale))
            }
            return StudioToolResult(StudioIdeaDiscuss.blockMessage(workspace.locale), isError = true)
        }
        if (StudioCreatePlan.shouldHoldAppFileWrite(name, pathHint.ifBlank { null }, workspace)) {
            val path = try {
                cleanPath(pathHint)
            } catch (e: IllegalArgumentException) {
                return StudioToolResult(e.message ?: "Invalid path", isError = true)
            }
            if (name != "write_file" && workspace.projectRootPath.isNullOrBlank() && !workspace.hasFile(path)) {
                return StudioToolResult(StudioToolCopy.fileMissing(workspace.locale, path), isError = true)
            }
            StudioCreatePlan.openEditionBeforeAppWrite(workspace)
            if (!path.startsWith("tests/")) workspace.pendingEditionWrites.add(path)
            workspace.writeHeldForPlanStart = true
            return StudioToolResult(StudioCreatePlan.editionRewriteHeldMessage(workspace.locale))
        }
        if (name in CHROMIUM_TOOLS && name != "check_preview") {
            val runner = chromium ?: throw IllegalStateException(CHROMIUM_TOOL_UNAVAILABLE)
            return when (name) {
                "interact_preview" -> runner.interact(workspace, arguments)
                "run_tests" -> {
                    val maxTests = workspace.maxRunTests
                    if (maxTests != null && workspace.runTestsCount >= maxTests) {
                        workspace.lastRunTestsOk = false
                        return StudioToolResult(
                            "本轮 run_tests 已达上限（$maxTests）。\n勿再空转。有测试未通过时禁止 finish；请下轮修复后再 run_tests → finish。",
                            isError = true,
                        )
                    }
                    workspace.runTestsCount += 1
                    val suite = parseArgs(arguments).optString("suite").ifBlank { "all" }
                    workspace.lastRunTestsSuite = suite
                    val result = runner.runTests(workspace, arguments)
                    workspace.lastRunTestsUnsupported =
                        result.content.contains("无法运行应用测试")
                    val empty = result.content.contains("未找到可跑测试文件")
                    workspace.lastRunTestsOk =
                        StudioAppTests.evaluateRunTestsOk(
                            workspace,
                            resultOk = !result.isError,
                            empty = empty,
                            unsupported = workspace.lastRunTestsUnsupported,
                            suite = suite,
                        )
                    StudioCreatePlan.tickPreviewIfReady(workspace)
                    result
                }
                else -> runner.runModuleTool(name, arguments, workspace)
            }
        }
        if (name in KOTLIN_DATA_TOOLS) {
            return executeDataTool(
                name,
                arguments,
                workspace,
                preview = preview,
                http = http,
                historyLookup = historyLookup,
                ideaComplete = ideaComplete,
                syntaxChecker = syntaxChecker,
            )
        }
        return StudioToolResult("未知工具：$name", isError = true)
    }

    fun formatRead(
        path: String,
        text: String,
        offset: Int? = null,
        limit: Int? = null,
        maxChars: Int = READ_FILE_MAX_CHARS,
    ): String {
        if (text.startsWith("/* sepzap-asset-kit:") || StudioWorkspaceCrossing.isExternalBinStub(text)) {
            return "// 文件 $path · 官方或外置资源 · ${text.length} 字符\n// [stub · 勿通读]"
        }
        if (StudioWorkspaceCrossing.isDataUrlBody(text)) {
            val comma = text.indexOf(',')
            val meta = if (comma > 0) text.substring(0, minOf(comma, 64)) else "data:"
            return "// 文件 $path · 共 1 行 · ${text.length} 字符\n// [inline data URL · $meta · 请勿通读]"
        }
        val allLines = text.split('\n')
        val totalLines = allLines.size
        val start = maxOf(1, offset ?: 1)
        if (start > totalLines) {
            return "// 文件 $path · 共 $totalLines 行 · ${text.length} 字符\n// [offset=$start 超出文件末尾]"
        }
        val maxLines = limit ?: (totalLines - start + 1)
        val endExclusive = minOf(totalLines, start - 1 + maxOf(1, maxLines))
        val numbered = ArrayList<String>()
        var chars = 0
        var lastLine = start - 1
        var midLineTruncated = false
        var i = start - 1
        while (i < endExclusive) {
            val raw = allLines[i]
            val prefix = "${i + 1}|"
            val sep = if (numbered.isEmpty()) 0 else 1
            val fullLen = sep + prefix.length + raw.length
            if (chars + fullLen > maxChars) {
                val room = maxChars - chars - sep - prefix.length
                if (numbered.isEmpty() && room > 0) {
                    numbered.add(prefix + raw.take(room))
                    lastLine = i + 1
                    midLineTruncated = true
                }
                break
            }
            numbered.add(prefix + raw)
            chars += fullLen
            lastLine = i + 1
            i += 1
        }
        val header = "// 文件 $path · 共 $totalLines 行 · ${text.length} 字符 · 本次 $start–$lastLine 行"
        val parts = ArrayList<String>()
        parts.add(header)
        parts.addAll(numbered)
        if (midLineTruncated) {
            parts.add("// [truncated: 单行过长，已截到字符上限。不要为通读再 offset；请用 grep_file]")
        } else if (lastLine < endExclusive || lastLine < totalLines) {
            val nextOffset = lastLine + 1
            val hint =
                if (limit != null) {
                    "read_file path=\"$path\" offset=$nextOffset limit=$limit"
                } else {
                    "read_file path=\"$path\" offset=$nextOffset"
                }
            parts.add("// [truncated: 还有内容未返回，$hint]")
        }
        return parts.joinToString("\n")
    }
}

interface StudioPreviewRunner {
    fun run(
        workspace: StudioWorkspace,
        entry: String,
        waitMs: Int,
    ): StudioPreviewResult
}

interface StudioChromiumRunner {
    fun interact(workspace: StudioWorkspace, arguments: String): StudioToolResult

    fun runTests(workspace: StudioWorkspace, arguments: String): StudioToolResult

    fun runModuleTool(
        name: String,
        arguments: String,
        workspace: StudioWorkspace,
    ): StudioToolResult
}

fun interface StudioHttpRunner {
    fun getText(url: String): String
}

data class StudioPreviewResult(
    val ok: Boolean,
    val errors: List<String>,
    val consoles: List<String> = emptyList(),
    val unsupported: Boolean? = null,
    val srcdoc: String = "",
    val interactPayload: String? = null,
    val screenshotDataUrl: String? = null,
)
