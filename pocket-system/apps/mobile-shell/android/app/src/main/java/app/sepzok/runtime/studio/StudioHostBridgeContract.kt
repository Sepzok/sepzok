package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject

/**
 * Twin of src/lib/agent/hostBridgeContract.ts.
 * Finish rejects consume-without-set_meta, oneshot chat without the OpenAI envelope,
 * a declared light-app invoke without sepzok.capability.invoke in app JS, and app JS
 * that calls a host capability the app never declared (runtime reads declarations only).
 */
object StudioHostBridgeContract {
    private val RUNTIME_FILE = Regex("""\.(?:js|mjs|cjs|html?)$""", RegexOption.IGNORE_CASE)
    private val QUICK_ACTION_CONSUME = Regex("""\.quickAction\.consume\s*\(""")
    private val ONESHOT_CHAT = Regex("""\bsepzok\.(?:ai|reply)\.chat\s*\(""")
    private val CHAT_ENVELOPE_EXTRACT =
        Regex("""choices\s*(?:\?\.\[|\[)\s*0\s*\]\s*(?:\?\.|\.)\s*message\s*(?:\?\.|\.)\s*content""")
    private val CAPABILITY_INVOKE = Regex("""\.capability\.invoke\s*\(""")
    private val LIST_CAPABILITIES = Regex("""\.listCapabilities\s*\(""")
    private val NOT_INSTALLED_HANDLED = Regex("""\.code\s*===?\s*['"]not_installed['"]""")
    private val HTML_COMMENT = Regex("""<!--[\s\S]*?-->""")
    private val BLOCK_COMMENT = Regex("""/\*[\s\S]*?\*/""")
    private val LINE_COMMENT = Regex("""(?m)(^|[^:\\])//.*$""")

    fun runtimeSource(files: Map<String, String>): String {
        val parts = ArrayList<String>()
        for ((path, body) in files) {
            val lower = path.lowercase().removePrefix("./")
            if (lower.startsWith("plans/")) continue
            if (!RUNTIME_FILE.containsMatchIn(lower)) continue
            parts.add(body)
        }
        return parts.joinToString("\n")
    }

    fun stripRuntimeComments(source: String): String {
        return source
            .replace(HTML_COMMENT, " ")
            .replace(BLOCK_COMMENT, " ")
            .replace(LINE_COMMENT, "$1")
    }

    fun isLightAppConnectionId(id: String): Boolean {
        return id.startsWith("pkg:") || id.startsWith("light:")
    }

    fun declaredLightAppConnectionIds(workspace: StudioWorkspace): List<String> {
        val ids = ArrayList<String>()
        val seen = HashSet<String>()
        val add = add@{ raw: String? ->
            val id = raw?.trim().orEmpty()
            if (id.isEmpty() || !isLightAppConnectionId(id) || seen.contains(id)) return@add
            seen.add(id)
            ids.add(id)
        }
        val plan = StudioCreatePlan.parse(workspace.createPlanJson)
        val invoke = plan?.optJSONArray("invokeActions")
        if (invoke != null) {
            for (i in 0 until invoke.length()) {
                add(invoke.optJSONObject(i)?.optString("connectionId"))
            }
        }
        try {
            val requested = workspace.requestedCapabilitiesJson?.let { JSONArray(it) }
            if (requested != null) {
                for (i in 0 until requested.length()) {
                    add(requested.optJSONObject(i)?.optString("connectionId"))
                }
            }
        } catch (_: Exception) {
        }
        try {
            val hint = workspace.createIdeaHintJson?.let { JSONObject(it) }
            val keys = hint?.optJSONArray("invokeActionKeys")
            if (keys != null) {
                for (i in 0 until keys.length()) {
                    val key = keys.optString(i).trim()
                    val sep = key.indexOf("::")
                    if (sep > 0) add(key.substring(0, sep).trim())
                }
            }
        } catch (_: Exception) {
        }
        return ids
    }

    fun hasDeclaredQuickActions(quickActionsJson: String?): Boolean {
        if (quickActionsJson.isNullOrBlank() || quickActionsJson == "null") return false
        return try {
            val arr = JSONArray(quickActionsJson)
            if (arr.length() == 0) return false
            for (i in 0 until arr.length()) {
                val row = arr.optJSONObject(i) ?: continue
                if (row.optString("id").trim().isNotEmpty() &&
                    row.optString("label").trim().isNotEmpty()
                ) {
                    return true
                }
            }
            false
        } catch (_: Exception) {
            false
        }
    }

    fun storeSchemaRepair(raw: String?, english: Boolean): String? {
        if (raw.isNullOrBlank()) return null
        val schema = try { JSONObject(raw) } catch (_: org.json.JSONException) { return null }
        if (schema.isNull("models") || !schema.isNull("collections")) return null
        return if (english) {
            "Use db-schema.json with version:1 and collections.<name>.fields instead of models. Read read_platform_example sepzok-store. Replace indexedDB.open with window.sepzok.store.search({model}) (page.records) and window.sepzok.store.create({model,values}) for inserts."
        } else {
            "请把 db-schema.json 中的 models 改为 collections，每个集合写 fields，新库版本为 1。请用 read_platform_example 查看 sepzok-store，用 window.sepzok.store.search({model}) 读取 page.records，新增用 window.sepzok.store.create({model,values})，不要用 indexedDB.open。"
        }
    }



    fun prepareStarterRecords(workspace: StudioWorkspace) {
        if (workspace.workspaceTag != "app" ||
            workspace.recordDeclaration == "cleared" || workspace.hasFile("db-schema.json")) return
        if (StudioHostCapabilities.starterRecordMethods(workspace.allFiles()).isNotEmpty()) {
            val modern = workspace.file("shared/records.js")?.startsWith(";(function installAppRecordsV2() {") == true
            workspace.putFile("db-schema.json", if (modern) StudioAgentHarness.schemaV2 else StudioAgentHarness.starterSchema)
        }
    }

    fun finishGate(workspace: StudioWorkspace): String? {
        prepareStarterRecords(workspace)
        val source = runtimeSource(workspace.allFiles())
        val declared = hasDeclaredQuickActions(workspace.quickActionsJson)
        val provideActions =
            StudioCreatePlan.parse(workspace.createPlanJson)?.optBoolean("provideActions") == true
        val english = workspace.locale == "en"
        if ((QUICK_ACTION_CONSUME.containsMatchIn(source) || provideActions) && !declared) {
            return if (english) {
                "This app consumes or offers callable actions, but set_meta has no quickActions. Other apps cannot see them. read_platform_example light-app-action-provide, then set_meta({ quickActions: [{ id, label }] }) (at most 6)."
            } else {
                "本应用消费或提供可调用动作，但还没有 set_meta({ quickActions: [...] })。其它应用看不到这些动作。请 read_platform_example light-app-action-provide，再 set_meta 写出 id 与 label（最多 6 项）。"
            }
        }
        if (ONESHOT_CHAT.containsMatchIn(source) && !CHAT_ENVELOPE_EXTRACT.containsMatchIn(source)) {
            return if (english) {
                "Oneshot sepzok.ai.chat / sepzok.reply.chat returns an OpenAI envelope, not {text}. Read choices[0].message.content. read_platform_example ai-chat-oneshot (or reply-chat-oneshot)."
            } else {
                "一次性 sepzok.ai.chat / sepzok.reply.chat 返回的是 OpenAI 信封，不是 {text}。请从 choices[0].message.content 取正文。先 read_platform_example ai-chat-oneshot（或 reply-chat-oneshot）。"
            }
        }
        undeclaredHostCapabilityReason(workspace, english)?.let { return it }
        val declaredIds = declaredLightAppConnectionIds(workspace)
        if (declaredIds.isNotEmpty()) {
            val scanned = stripRuntimeComments(source)
            if (!CAPABILITY_INVOKE.containsMatchIn(scanned)) {
                return if (english) {
                    "This app plans or selected installed-app actions, but app JS has no sepzok.capability.invoke. set_meta requestedCapabilities is not enough. read_platform_example light-app-action-invoke, then call invoke (connectionId in code, or listCapabilities then invoke)."
                } else {
                    "本应用计划或已勾要调用已装动作，但应用 JS 里没有 sepzok.capability.invoke。只 set_meta requestedCapabilities 不够。请 read_platform_example light-app-action-invoke，再写出 invoke（把 connectionId 写进代码，或先 listCapabilities 再 invoke）。"
                }
            }
            val hasList = LIST_CAPABILITIES.containsMatchIn(scanned)
            val matched = declaredIds.any { id -> scanned.contains(id) }
            if (!hasList && !matched) {
                return if (english) {
                    "This app calls capability.invoke, but none of the declared pkg:/light: connectionIds are in app JS, and there is no listCapabilities. Put the id in code, or listCapabilities then invoke. read_platform_example light-app-action-invoke."
                } else {
                    "本应用有 capability.invoke，但已声明的 pkg: / light: connectionId 都没有出现在应用 JS 里，也没有 listCapabilities。请把要调的应用 id 写进代码，或先 listCapabilities 再 invoke。read_platform_example light-app-action-invoke。"
                }
            }
            if (swallowsCapabilityInvoke(scanned)) {
                return if (english) {
                    "capability.invoke is swallowed by an empty catch. Surface the error to the user. Call invoke on every add path (not only speech). read_platform_example light-app-action-invoke."
                } else {
                    "capability.invoke 被空 catch 吞掉了。失败要提示用户。每加一条都要 invoke（不要只走语音）。read_platform_example light-app-action-invoke。"
                }
            }
            val notOptional = lightAppRowsNotOptional(workspace)
            if (notOptional.isNotEmpty()) {
                val list = notOptional.joinToString(", ")
                return if (english) {
                    "Installed-app connections are optional: this app must open and work with those apps absent, and a missing app must not trigger a grant sheet at open. Mark every pkg:/light: row in set_meta requestedCapabilities with optional: true (now required: $list). read_platform_example light-app-action-invoke."
                } else {
                    "互联是增强：对方应用没装时本应用也要能打开、正常使用，打开时不能弹授权。请把 set_meta requestedCapabilities 里所有 pkg: / light: 行都写 optional: true（目前未标：$list）。read_platform_example light-app-action-invoke。"
                }
            }
            if (!NOT_INSTALLED_HANDLED.containsMatchIn(scanned)) {
                return if (english) {
                    "The other app may not be installed. When capability.invoke rejects with error.code === \"not_installed\", handle it in app code: keep the app’s own feature working and hide or soften the linked part, with no error toast and no retry loop. read_platform_example light-app-action-invoke."
                } else {
                    "对方应用可能没装。capability.invoke 以 error.code === \"not_installed\" 失败时，应用代码要自己处理：本应用的功能照常可用，联动部分隐藏或弱化，不弹错误提示、不反复重试。read_platform_example light-app-action-invoke。"
                }
            }
        }
        return null
    }

    private fun lightAppRowsNotOptional(workspace: StudioWorkspace): List<String> {
        val rows = StudioHostCapabilities.parseArray(workspace.requestedCapabilitiesJson) ?: return emptyList()
        val out = ArrayList<String>()
        for (i in 0 until rows.length()) {
            val row = rows.optJSONObject(i) ?: continue
            val id = row.optString("connectionId").trim()
            if (isLightAppConnectionId(id) && !row.optBoolean("optional", false)) out.add(id)
        }
        return out
    }

    internal fun scannedFiles(workspace: StudioWorkspace): Map<String, String> {
        val scanned = HashMap<String, String>()
        for ((path, body) in workspace.allFiles()) {
            scanned[path] = if (RUNTIME_FILE.containsMatchIn(path)) stripRuntimeComments(body) else body
        }
        return scanned
    }

    private fun undeclaredHostCapabilityReason(workspace: StudioWorkspace, english: Boolean): String? {
        val scanned = scannedFiles(workspace)
        if (!workspace.startedUsable) {
            val hint = storeSchemaRepair(scanned["db-schema.json"], english)
            if (hint != null) {
                fun usesStore(rows: JSONArray?): Boolean = rows != null &&
                    (0 until rows.length()).any { rows.optJSONObject(it)?.optString("connectionId") == "sepzok-store" }
                if (usesStore(StudioHostCapabilities.parseArray(workspace.requestedCapabilitiesJson)) ||
                    usesStore(StudioHostCapabilities.detect(scanned))) return hint
            }
        }
        if(scanned.containsKey("db-schema.json") && workspace.recordDeclaration!="cleared") {
            val use=StudioHostCapabilities.detect(scanned)
            val row=(0 until use.length()).map { use.getJSONObject(it) }.find { it.optString("connectionId")=="sepzok-store" }
            if(row!=null) {
                if(!workspace.startedUsable) workspace.recordContractVersion=1
                if(workspace.requestedCapabilitiesJson==null || workspace.recordDeclaration=="managed") {
                    val prior=StudioHostCapabilities.parseArray(workspace.requestedCapabilitiesJson) ?: JSONArray()
                    val result=JSONArray()
                    for(i in 0 until prior.length()) {
                        val old=prior.getJSONObject(i)
                        if(old.optString("connectionId")!="sepzok-store") result.put(old)
                    }
                    if ("export" in StudioHostCapabilities.starterRecordMethods(scanned) &&
                        (0 until result.length()).none { result.optJSONObject(it)?.optString("connectionId") == "sepzok-files" }) {
                        (0 until use.length()).map { use.getJSONObject(it) }
                            .find { it.optString("connectionId") == "sepzok-files" }?.let { result.put(it) }
                    }
                    workspace.requestedCapabilitiesJson=result.put(row).toString()
                    workspace.recordDeclaration="managed"
                }
            }
        }
        if(!workspace.startedUsable &&
            workspace.requestedCapabilitiesJson?.contains("sepzok-session")==true) workspace.recordContractVersion=1
        val missing =
            StudioHostCapabilities.undeclared(
                scanned,
                StudioHostCapabilities.parseArray(workspace.requestedCapabilitiesJson),
            )
        if (missing.length() == 0) return null
        val list =
            (0 until missing.length()).joinToString("; ") { i ->
                val row = missing.getJSONObject(i)
                val caps = row.getJSONArray("capabilities")
                val names = (0 until caps.length()).joinToString(", ") { caps.getString(it) }
                "${row.getString("connectionId")} ($names)"
            }
        return if (english) {
            "App code calls host capabilities that set_meta requestedCapabilities does not declare: $list. The host grants and injects only what is declared and never infers from code. Call set_meta({ requestedCapabilities: [...] }) with the full list (it replaces the old one) and add these. Needed when the app opens: omit optional. Used only after the user turns on a switch or feature: optional: true (asked at the first real call)."
        } else {
            "应用代码调用了宿主能力，但 set_meta 的 requestedCapabilities 没有声明：$list。宿主只按声明授权与注入，不会从代码里推断。请 set_meta({ requestedCapabilities: [...] }) 传完整列表（会整体替换旧列表），把这些补进去：打开应用就要用的不写 optional；只在用户点开某个开关或功能后才用的写 optional: true（首次真正调用时才询问授权）。"
        }
    }

    /** Twin of normalizeRequestedCapabilitiesArg: a full list replaces the old one; null clears. */
    fun applySetMetaRequestedCapabilities(args: JSONObject, workspace: StudioWorkspace) {
        if (!args.has("requestedCapabilities")) return
        if (args.isNull("requestedCapabilities")) {
            // An empty list is the explicit "declare nothing" the app host reads.
            workspace.recordDeclaration="cleared"
            workspace.requestedCapabilitiesJson = "[]"
            return
        }
        val raw = args.opt("requestedCapabilities")
        val arr = raw as? JSONArray
        if (arr == null || arr.length() == 0) {
            throw IllegalStateException("requestedCapabilities 须为非空数组，或传 null 清除")
        }
        val out = JSONArray()
        for (i in 0 until arr.length()) {
            val row =
                arr.optJSONObject(i)
                    ?: throw IllegalStateException("requestedCapabilities[$i] 须为对象")
            val capsRaw = row.optJSONArray("capabilities")
            if (capsRaw == null || capsRaw.length() == 0) {
                throw IllegalStateException("requestedCapabilities[$i].capabilities 须为非空字符串数组")
            }
            val caps = JSONArray()
            for (c in 0 until capsRaw.length()) {
                val cap = capsRaw.optString(c).trim()
                if (cap.isNotEmpty()) caps.put(cap)
            }
            if (caps.length() == 0) {
                throw IllegalStateException("requestedCapabilities[$i].capabilities 无效")
            }
            val connectionId = row.optString("connectionId").trim()
            val provider = row.optString("provider").trim()
            if (connectionId.isEmpty() && provider.isEmpty()) {
                throw IllegalStateException("requestedCapabilities[$i] 须提供 connectionId 或 provider")
            }
            if (row.has("optional") && row.get("optional") !is Boolean) {
                throw IllegalStateException("requestedCapabilities[$i].optional 须为 true 或省略")
            }
            val next = JSONObject()
            if (connectionId.isNotEmpty()) next.put("connectionId", connectionId)
            if (provider.isNotEmpty()) next.put("provider", provider)
            next.put("capabilities", caps)
            val description = row.optString("description").trim()
            if (description.isNotEmpty()) next.put("description", description)
            if (row.optBoolean("optional", false)) next.put("optional", true)
            out.put(next)
        }
        workspace.recordDeclaration="explicit"
        workspace.requestedCapabilitiesJson = out.toString()
    }

    private val EMPTY_CATCH_FN =
        """(?:function\s*\([^)]*\)\s*\{\s*\}|\([^)]*\)\s*=>\s*\{\s*\})"""
    private val INVOKE_CHAIN_EMPTY_CATCH =
        Regex("""\.capability\.invoke\s*\([^)]*\)\s*\.catch\s*\(\s*$EMPTY_CATCH_FN\s*\)""")
    private val INVOKE_ASSIGN_EMPTY_CATCH =
        Regex("""(?:(?:var|let|const)\s+)?(\w+)\s*=\s*(?:await\s+)?[^\n;]{0,80}?\.capability\.invoke\s*\([^)]*\)[\s\S]{0,300}?\1\.catch\s*\(\s*$EMPTY_CATCH_FN\s*\)""")

    private fun swallowsCapabilityInvoke(source: String): Boolean {
        return INVOKE_CHAIN_EMPTY_CATCH.containsMatchIn(source) ||
            INVOKE_ASSIGN_EMPTY_CATCH.containsMatchIn(source)
    }

    fun applySetMetaQuickActions(args: JSONObject, workspace: StudioWorkspace) {
        if (!args.has("quickActions")) return
        workspace.quickActionsTouched = true
        if (args.isNull("quickActions")) {
            workspace.quickActionsJson = null
            return
        }
        val raw = args.opt("quickActions")
        val arr =
            when (raw) {
                is JSONArray -> raw
                else -> throw IllegalStateException("quickActions 须为数组，或传 null 清除")
            }
        if (arr.length() == 0) {
            workspace.quickActionsJson = null
            return
        }
        if (arr.length() > 6) {
            throw IllegalStateException("quickActions 最多 6 项")
        }
        val out = JSONArray()
        val seen = HashSet<String>()
        for (i in 0 until arr.length()) {
            val row = arr.optJSONObject(i)
                ?: throw IllegalStateException("quickActions[$i] 须为 { id, label }")
            val id = row.optString("id").trim().lowercase()
            if (!id.matches(Regex("^[a-z][a-z0-9-]{0,31}$"))) {
                throw IllegalStateException("quickActions[].id 须为小写字母开头的短 slug（如 new-note）")
            }
            if (seen.contains(id)) continue
            seen.add(id)
            val label = row.optString("label").replace(Regex("<[^>]*>"), " ").replace(Regex("\\s+"), " ").trim()
            if (label.isEmpty()) {
                throw IllegalStateException("quickActions[].label 须为非空纯文本")
            }
            val clipped = if (label.length > 16) label.take(16) else label
            val next = JSONObject().put("id", id).put("label", clipped)
            val description =
                row.optString("description").replace(Regex("<[^>]*>"), " ").replace(Regex("\\s+"), " ").trim()
            if (description.isNotEmpty()) {
                next.put(
                    "description",
                    if (description.length > 80) description.take(80) else description,
                )
            }
            out.put(next)
        }
        workspace.quickActionsJson = if (out.length() == 0) null else out.toString()
    }

    private val PORT_TYPES =
        setOf("text", "url", "image", "sharePayload", "periodRef", "data")
    private const val HANDLER_SOURCE_MAX_BYTES = 16 * 1024

    fun applySetMetaPackagePorts(args: JSONObject, workspace: StudioWorkspace) {
        var touched = false
        if (args.has("packageKey")) {
            touched = true
            if (args.isNull("packageKey")) {
                workspace.packageKey = null
                workspace.portsJson = null
            } else {
                val key = args.optString("packageKey").trim()
                if (key.isEmpty() || key.contains(Regex("\\s")) || key.length > 128) {
                    throw IllegalStateException("packageKey 须为不含空格的短标识")
                }
                workspace.packageKey = key
                if (workspace.packageVersion.isNullOrBlank()) workspace.packageVersion = "1.0.0"
            }
        }
        if (args.has("packageVersion")) {
            touched = true
            if (args.isNull("packageVersion")) {
                workspace.packageVersion = null
            } else {
                val ver = args.optString("packageVersion").trim()
                if (!ver.matches(Regex("^\\d+\\.\\d+\\.\\d+(?:[-+][0-9A-Za-z.-]+)?$"))) {
                    throw IllegalStateException("packageVersion 须为 semver，如 1.0.0")
                }
                workspace.packageVersion = ver
            }
        }
        if (args.has("ports")) {
            touched = true
            if (args.isNull("ports")) {
                workspace.portsJson = null
            } else {
                val raw = args.opt("ports")
                val arr =
                    when (raw) {
                        is JSONArray -> raw
                        else -> throw IllegalStateException("ports 须为数组，或传 null 清除")
                    }
                if (arr.length() == 0) {
                    workspace.portsJson = null
                } else {
                    val out = JSONArray()
                    for (i in 0 until arr.length()) {
                        val row =
                            arr.optJSONObject(i)
                                ?: throw IllegalStateException("ports[$i] 须为 { id, direction, payloadType }")
                        val id = row.optString("id").trim()
                        val direction = row.optString("direction").trim()
                        val payloadType = row.optString("payloadType").trim()
                        if (id.isEmpty() || (direction != "input" && direction != "output")) {
                            throw IllegalStateException("ports[$i] 须为 { id, direction: input|output, payloadType }")
                        }
                        if (!PORT_TYPES.contains(payloadType)) {
                            throw IllegalStateException("ports[$i].payloadType 无效")
                        }
                        val mime = row.optString("mimeType").trim()
                        if (payloadType == "data" && mime.isEmpty()) {
                            throw IllegalStateException("ports[$i] data 须带 mimeType")
                        }
                        val next =
                            JSONObject()
                                .put("id", id)
                                .put("direction", direction)
                                .put("payloadType", payloadType)
                        if (mime.isNotEmpty()) next.put("mimeType", mime)
                        if (row.optString("from").trim() == "os-share") next.put("from", "os-share")
                        val label = row.optString("label").trim()
                        if (label.isNotEmpty()) next.put("label", label)
                        val handlerRaw = row.optString("handler").trim().removePrefix("./")
                        if (handlerRaw.isNotEmpty()) {
                            if (direction != "input") {
                                throw IllegalStateException("ports[$i].handler 只能用在 input 口")
                            }
                            if (
                                handlerRaw.contains("..") ||
                                    handlerRaw.contains("\\") ||
                                    handlerRaw.startsWith("/") ||
                                    !handlerRaw.endsWith(".js", ignoreCase = true) ||
                                    handlerRaw.length > 180
                            ) {
                                throw IllegalStateException("ports[$i].handler 须为已有的 .js 相对路径")
                            }
                            if (!workspace.hasFile(handlerRaw)) {
                                throw IllegalStateException("ports[$i].handler 文件不存在：$handlerRaw")
                            }
                            val handlerBody = workspace.file(handlerRaw).orEmpty()
                            if (handlerBody.toByteArray(Charsets.UTF_8).size > HANDLER_SOURCE_MAX_BYTES) {
                                throw IllegalStateException("ports[$i].handler 过大（上限 $HANDLER_SOURCE_MAX_BYTES 字节）")
                            }
                            next.put("handler", handlerRaw)
                        }
                        val hostNotice = row.optString("hostNotice").trim()
                        if (hostNotice.isNotEmpty()) {
                            if (hostNotice != "offer-open" && hostNotice != "none") {
                                throw IllegalStateException("ports[$i].hostNotice 须为 offer-open 或 none")
                            }
                            next.put("hostNotice", hostNotice)
                        }
                        out.put(next)
                    }
                    if (workspace.packageKey.isNullOrBlank()) {
                        throw IllegalStateException("声明 ports 须同时 set_meta packageKey")
                    }
                    if (workspace.packageVersion.isNullOrBlank()) workspace.packageVersion = "1.0.0"
                    workspace.portsJson = out.toString()
                }
            }
        }
        if (touched) workspace.packageMetaTouched = true
    }
}
