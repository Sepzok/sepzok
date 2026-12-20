package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject
import java.io.File

object StudioExtraTools {
    private val ICON_ROWS =
        listOf(
            "calendar" to "日历 / 日程",
            "checklist" to "待办 / 清单",
            "note" to "笔记 / 备忘",
            "receipt" to "单据 / 记账",
            "cart" to "购物 / 电商",
            "wallet" to "钱包 / 财务",
            "fitness" to "健身 / 运动",
            "food" to "餐饮 / 食谱",
            "travel" to "出行 / 旅行",
            "home" to "家居 / 生活",
            "work" to "工作 / 办公",
            "chat" to "聊天 / 社交",
            "camera" to "拍照 / 影像",
            "music" to "音乐 / 播客",
            "book" to "阅读 / 学习",
            "map" to "地图 / 地点",
            "clock" to "计时 / 闹钟",
            "heart" to "健康 / 心情",
            "star" to "收藏 / 评分",
            "settings" to "设置 / 偏好",
            "tools" to "工具 / 实用",
            "cloud" to "云端 / 同步",
            "code" to "开发 / 代码",
            "photo" to "相册 / 图片",
            "bell" to "提醒 / 通知",
            "folder" to "文件 / 资料",
            "tag" to "标签 / 分类",
            "coffee" to "休息 / 日常",
            "pill" to "用药 / 健康",
            "briefcase" to "商务 / 公文",
            "plus" to "新建 / 添加",
            "mic" to "录音 / 说话",
            "compass" to "探索 / 发现",
            "popal" to "随造 / 默认",
        )

    fun execute(
        name: String,
        arguments: String,
        workspace: StudioWorkspace,
        historyLookup: StudioHistoryLookup? = null,
        ideaComplete: StudioIdeaComplete? = null,
    ): StudioToolResult {
        val args =
            try {
                if (arguments.isBlank()) JSONObject() else JSONObject(arguments)
            } catch (_: Exception) {
                JSONObject()
            }
        return when (name) {
            "list_icons" -> StudioToolResult(formatIconList())
            "search_icons" -> searchIcons(args)
            "set_icon" -> setIcon(args, workspace)
            "update_create_plan" -> StudioExtraPlanTools.updateCreatePlan(args, workspace)
            "update_app_spec" -> StudioExtraPlanTools.updateAppSpec(args, workspace)
            "suggest_idea" -> StudioExtraPlanTools.suggestIdea(args, workspace, ideaComplete)
            "update_idea" -> StudioExtraPlanTools.updateIdea(args, workspace)
            "adopt_idea" -> StudioExtraPlanTools.adoptIdea(workspace)
            "list_platform_examples" -> StudioToolResult(StudioPlatformExampleTools.listPlatformExamples())
            "read_platform_example" -> StudioPlatformExampleTools.readPlatformExample(args)
            "list_asset_kits",
            "ensure_asset_module",
            "list_art_media",
            "ensure_art_media",
            "list_agent_workflows",
            "read_agent_workflow",
            "list_official_templates",
            "read_official_template_file",
            "list_installed_apps",
            "summarize_installed_app",
            "list_capabilities",
            "call_capability",
            "read_provider_docs",
            "register_http_routes",
            -> StudioCatalogTools.execute(name, args, workspace, historyLookup)
            "search_app_history" -> {
                val lookup = historyLookup ?: throw IllegalStateException("缺少当前应用")
                StudioAppHistory.search(
                    lookup,
                    args.optString("query"),
                    args.optInt("limit", StudioAppHistory.SEARCH_DEFAULT),
                ).let { StudioToolResult(it) }
            }
            "read_app_history" -> {
                val lookup = historyLookup ?: throw IllegalStateException("缺少当前应用")
                StudioAppHistory.read(
                    lookup,
                    args.optString("sessionId"),
                    args.optInt("offset", 0),
                    args.optInt("limit", StudioAppHistory.READ_DEFAULT),
                ).let { StudioToolResult(it) }
            }
            "search_harness_rules" ->
                StudioCatalogTools.execute(name, args, workspace, historyLookup)
            "list_direction_nodes" -> {
                val parentId = args.optString("parentId").trim().takeIf { it.isNotEmpty() }
                val tree = args.optString("tree").trim().takeIf { it.isNotEmpty() }
                val limit = args.optInt("limit", 80)
                StudioToolResult(StudioDirectionTaxonomy.list(parentId, tree, limit))
            }
            "expand_direction_node" -> {
                val parentId = args.optString("parentId").trim()
                if (parentId.isEmpty()) {
                    StudioToolResult("expand_direction_node 需要 parentId", isError = true)
                } else {
                    val labels = ArrayList<String>()
                    val arr = args.optJSONArray("labels")
                    if (arr != null) {
                        for (i in 0 until arr.length()) {
                            val row = arr.optString(i).trim()
                            if (row.isNotEmpty()) labels.add(row)
                        }
                    }
                    StudioToolResult(
                        StudioDirectionTaxonomy.expand(parentId, labels, args.optInt("limit", 24)),
                    )
                }
            }
            "read_harness_rule" ->
                StudioCatalogTools.execute(name, args, workspace, historyLookup)
            "list_app_storage" -> {
                val lookup = StudioAppVersions.requireAppId(historyLookup)
                StudioToolResult(StudioAppVersions.listStorage(lookup, workspace))
            }
            "read_app_storage" -> {
                val lookup = StudioAppVersions.requireAppId(historyLookup)
                StudioToolResult(StudioAppVersions.readStorageKey(lookup, args.optString("key")))
            }
            "run_data_migration" -> {
                val lookup = StudioAppVersions.requireAppId(historyLookup)
                val to =
                    if (args.has("to") && !args.isNull("to")) args.optInt("to") else null
                StudioToolResult(StudioAppVersions.runMigration(lookup, workspace, to))
            }
            "run_db_migration" -> {
                val lookup = StudioAppVersions.requireAppId(historyLookup)
                val to =
                    if (args.has("to") && !args.isNull("to")) args.optInt("to") else null
                StudioToolResult(StudioAppDb.runMigration(lookup, workspace, to))
            }
            "list_app_versions" -> {
                val lookup = StudioAppVersions.requireAppId(historyLookup)
                StudioToolResult(StudioAppVersions.listVersions(lookup))
            }
            "restore_app_version" -> {
                val lookup = StudioAppVersions.requireAppId(historyLookup)
                StudioToolResult(
                    StudioAppVersions.restoreVersion(
                        lookup,
                        workspace,
                        args.optString("versionId"),
                    ),
                )
            }
            "commit_app_version" -> {
                val lookup = StudioAppVersions.requireAppId(historyLookup)
                StudioToolResult(
                    StudioAppVersions.commitVersion(
                        lookup,
                        workspace,
                        args.optString("label"),
                    ),
                )
            }
            else -> StudioToolResult("未知工具：$name", isError = true)
        }
    }

    private fun formatIconList(): String {
        val lines = ICON_ROWS.map { "- ${it.first}：${it.second}" }
        return (
            listOf("内置图标 ${ICON_ROWS.size} 个（Lucide 描边）", "把 id 写进 update_create_plan.icon。") +
                lines +
                listOf(StudioCreatePlan.formatIconPaintPresetsList())
            )
            .joinToString("\n")
    }

    private fun searchIcons(args: JSONObject): StudioToolResult {
        val query = args.optString("query").trim().lowercase()
        if (query.isEmpty()) return StudioToolResult("search_icons 需要 query，如 alarm", isError = true)
        val tokens = query.split(Regex("[\\s/_]+")).filter { it.isNotEmpty() }
        if (tokens.isEmpty()) return StudioToolResult("search_icons 需要 query，如 alarm", isError = true)
        val joined = tokens.joinToString(" ")
        val hyphen = tokens.joinToString("-")
        data class Hit(val id: String, val rank: Int, val title: String?)
        val seen = HashSet<String>()
        val scored = ArrayList<Hit>()
        fun consider(id: String, hay: String, title: String?) {
            if (tokens.any { tok -> !hay.contains(tok) }) return
            if (!seen.add(id)) return
            val rank =
                when {
                    id == joined || id == hyphen -> 0
                    tokens.size == 1 && id.startsWith(tokens[0]) -> 1
                    tokens.size == 1 && id.contains(tokens[0]) -> 2
                    hay.startsWith(joined) -> 3
                    else -> 4
                }
            scored.add(Hit(id, rank, title))
        }
        val seedTitle = ICON_ROWS.associate { it.first to it.second }
        for ((id, hay) in LucideIconSearch.rows) {
            consider(id, hay, seedTitle[id])
        }
        for ((id, title) in ICON_ROWS) {
            consider(id, "$id ${title.lowercase()}", title)
        }
        if (scored.isEmpty()) {
            return StudioToolResult(
                "未找到与「$query」匹配的 lucide 图标。换个关键词再 search_icons，或 list_icons 看内置种子。",
            )
        }
        val hits = scored.sortedWith(compareBy<Hit> { it.rank }.thenBy { it.id }).take(24)
        val lines =
            hits.map { hit ->
                if (hit.title.isNullOrBlank()) "- ${hit.id}" else "- ${hit.id}：${hit.title}"
            }
        return StudioToolResult(
            (listOf("搜索「$query」共 ${hits.size} 条（集合 lucide）。把 id 写进 update_create_plan.icon。") + lines)
                .joinToString("\n"),
        )
    }

    private fun setIcon(_args: JSONObject, workspace: StudioWorkspace): StudioToolResult {
        return StudioToolResult(StudioIdeaDiscuss.identityBlockMessage(workspace.locale), isError = true)
    }

    private fun splitPlanPhrases(text: String): List<String> {
        val cleaned =
            text
                .replace(Regex("^(点子|想法|目标|Idea|Goal|这版要有)\\s*[:：]\\s*"), "")
                .replace(Regex("^【这版要有】\\s*"), "")
                .trim()
        if (cleaned.isEmpty()) return emptyList()
        return listOf(cleaned.take(80))
    }

    private fun planTextKey(text: String): String {
        return text
            .replace(Regex("[、，,;；。.!！？?\\s]"), "")
            .replace("以及", "")
            .replace("和", "")
            .lowercase()
    }

    private fun labelsCoverText(labels: List<String>, text: String): Boolean {
        val textKey = planTextKey(text)
        if (textKey.isEmpty()) return false
        val keys = labels.map { planTextKey(it) }.filter { it.isNotEmpty() }
        if (keys.isEmpty()) return false
        val joined = keys.joinToString("")
        if (joined == textKey) return true
        if (!keys.all { textKey.contains(it) }) return false
        return joined.length >= (textKey.length * 0.8).toInt()
    }

    private fun labelsContainedInText(labels: List<String>, text: String): Boolean {
        val textKey = planTextKey(text)
        if (textKey.isEmpty()) return false
        val keys = labels.map { planTextKey(it) }.filter { it.isNotEmpty() }
        if (keys.size < 2) return false
        return keys.all { textKey.contains(it) }
    }

    internal fun labelsRestateText(labels: List<String>, text: String): Boolean {
        return labelsCoverText(labels, text) || labelsContainedInText(labels, text)
    }

    /** Pitch quality: only reject items that reconstruct the whole brief. */
    internal fun labelsRestatePitch(labels: List<String>, text: String): Boolean {
        return labelsCoverText(labels, text)
    }

    internal fun labelsNearDuplicate(a: String, b: String): Boolean {
        val ka = planTextKey(a)
        val kb = planTextKey(b)
        if (ka.isEmpty() || kb.isEmpty()) return false
        if (ka == kb) return true
        val shorter = if (ka.length <= kb.length) ka else kb
        val longer = if (ka.length <= kb.length) kb else ka
        if (!longer.contains(shorter)) return false
        return shorter.length >= (longer.length * 0.7)
    }

    internal fun dropCoveredLabels(labels: List<String>): List<String> {
        if (labels.size <= 1) return labels
        return labels.filterIndexed { index, label ->
            val others = labels.filterIndexed { i, _ -> i != index }
            !labelsRestateText(others, label)
        }
    }

    internal data class PlanRow(
        val id: String?,
        val label: String,
        val status: String?,
        val skipReason: String? = null,
        val needs: JSONArray? = null,
        val opinions: JSONArray? = null,
        val groupId: String? = null,
        val groupTitle: String? = null,
    )

    private fun parseOpinionArray(raw: JSONArray?): JSONArray? {
        if (raw == null || raw.length() == 0) return null
        val out = JSONArray()
        for (i in 0 until raw.length().coerceAtMost(8)) {
            val row = raw.optJSONObject(i) ?: continue
            val label = row.optString("label").trim()
            if (label.isEmpty()) continue
            out.put(
                JSONObject()
                    .put("id", row.optString("id").ifBlank { "op${out.length() + 1}" })
                    .put("label", label.take(80)),
            )
        }
        return if (out.length() == 0) null else out
    }

    private fun parseNeedArray(raw: JSONArray?): JSONArray? {
        if (raw == null || raw.length() == 0) return null
        val out = JSONArray()
        for (i in 0 until raw.length().coerceAtMost(6)) {
            val row = raw.optJSONObject(i) ?: continue
            val label = row.optString("label").trim()
            if (label.isEmpty()) continue
            val kind =
                when (row.optString("kind")) {
                    "permission" -> "permission"
                    else -> "capability"
                }
            val obj =
                JSONObject()
                    .put("id", row.optString("id").ifBlank { "n${out.length() + 1}" })
                    .put("label", label.take(80))
                    .put("kind", kind)
            parseOpinionArray(row.optJSONArray("opinions"))?.let { obj.put("opinions", it) }
            out.put(obj)
        }
        return if (out.length() == 0) null else out
    }

    internal fun applySkipAndNeeds(target: JSONObject, row: PlanRow, existing: JSONObject?) {
        if (row.status == "dropped") {
            val reason =
                row.skipReason?.trim().orEmpty().ifBlank {
                    existing?.optString("skipReason").orEmpty().trim()
                }
            if (reason.isNotEmpty()) target.put("skipReason", reason.take(80))
            else target.remove("skipReason")
        } else if (row.status != null) {
            target.remove("skipReason")
        }
        if (row.needs != null) target.put("needs", row.needs)
        when {
            row.opinions != null -> target.put("opinions", row.opinions)
            existing?.optJSONArray("opinions") != null ->
                target.put("opinions", existing.optJSONArray("opinions"))
        }
    }

    internal fun syncGroupsFromItems(prevGroups: JSONArray?, items: JSONArray): JSONArray? {
        if (prevGroups == null || prevGroups.length() == 0) return null
        val byId = HashMap<String, JSONObject>()
        for (i in 0 until items.length()) {
            val row = items.optJSONObject(i) ?: continue
            val id = row.optString("id")
            if (id.isNotEmpty()) byId[id] = row
        }
        val next = JSONArray()
        for (i in 0 until prevGroups.length()) {
            val group = prevGroups.optJSONObject(i) ?: continue
            val copy = JSONObject(group.toString())
            val groupItems = copy.optJSONArray("items") ?: JSONArray()
            for (j in 0 until groupItems.length()) {
                val item = groupItems.optJSONObject(j) ?: continue
                val updated = byId[item.optString("id")]
                if (updated != null) groupItems.put(j, JSONObject(updated.toString()))
            }
            copy.put("items", groupItems)
            next.put(copy)
        }
        return next
    }

    internal fun parsePlanRow(row: JSONObject, groupId: String? = null, groupTitle: String? = null): PlanRow? {
        val id = row.optString("id").ifBlank { null }
        val label =
            sequenceOf("label", "title", "name", "text", "content")
                .map { (row.opt(it) as? String).orEmpty().trim() }
                .firstOrNull { it.isNotEmpty() }
                .orEmpty()
        if (label.isEmpty() && id == null) return null
        val status =
            when {
                row.optBoolean("done") || row.optBoolean("completed") -> "done"
                row.has("status") && row.optString("status").isNotBlank() ->
                    row.optString("status")
                else -> null
            }
        val skip = row.optString("skipReason").trim().takeIf { it.isNotEmpty() }
        return PlanRow(
            id = id,
            label = label.take(80),
            status = status,
            skipReason = skip,
            needs = parseNeedArray(row.optJSONArray("needs")),
            opinions = parseOpinionArray(row.optJSONArray("opinions")),
            groupId = groupId ?: row.optString("groupId").ifBlank { null },
            groupTitle = groupTitle ?: row.optString("groupTitle").ifBlank { null },
        )
    }

    internal fun collectPlanRows(args: JSONObject): List<PlanRow> {
        val explicit = !args.isNull("plan")
        val planRows = if (explicit) readPlanRows(args.opt("plan")) else emptyList()
        if (explicit && planRows.isEmpty()) return emptyList()
        val groupsArr = args.optJSONArray("groups")
        if (groupsArr != null) {
            val rows = mutableListOf<PlanRow>()
            for (i in 0 until groupsArr.length()) {
                val group = groupsArr.optJSONObject(i) ?: continue
                if (group.optString("kind") == "meta") continue
                val groupId = group.optString("id").ifBlank { null }
                val groupTitle = group.optString("title").trim().ifBlank { null }
                val items = group.optJSONArray("items") ?: continue
                for (j in 0 until items.length()) {
                    val row = items.optJSONObject(j) ?: continue
                    parsePlanRow(row, groupId, groupTitle)?.let { rows.add(it) }
                }
            }
            if (rows.isNotEmpty()) return rows
        }

        return if (explicit) planRows else readPlanRows(null, args.optJSONArray("items"))
    }

    private fun readPlanRows(plan: Any?, items: JSONArray? = null): List<PlanRow> {
        // JSONObject.optString serializes objects. Read the label before
        // applying the display limit, including rows encoded as JSON strings.
        val rawItems = when (plan) {
            is JSONArray -> plan
            is String -> {
                val text = plan.trim()
                if (text.startsWith("[") && !text.matches(Regex("""(?s)^\[[ xX]].*"""))) {
                    try { JSONArray(text) } catch (_: org.json.JSONException) { return emptyList() }
                } else JSONArray(text.lines())
            }
            null -> items ?: return emptyList()
            else -> return emptyList()
        }
        val rows = mutableListOf<PlanRow>()
        for (i in 0 until rawItems.length()) {
            val value = rawItems.opt(i)
            val row = when (value) {
                is JSONObject -> value
                is String -> {
                    val line = value.trim().removePrefix("- ").removePrefix("* ").removePrefix("• ").trim()
                    if (line.isBlank()) continue
                    if (line.startsWith("{")) {
                        try { JSONObject(line) } catch (_: org.json.JSONException) { return emptyList() }
                    } else {
                        val check = Regex("""^\[([ xX])]\s*(.*)$""").matchEntire(line)
                        if (line.startsWith("[") && check == null) return emptyList()
                        JSONObject().put("label", check?.groupValues?.get(2) ?: line).also {
                            if (check != null) it.put("status", if (check.groupValues[1] == " ") "todo" else "done")
                        }
                    }
                }
                else -> return emptyList()
            }
            val parsed = parsePlanRow(row) ?: return emptyList()
            if (plan != null && parsed.label.isEmpty()) return emptyList()
            rows.add(parsed)
        }
        if (rows.any { it.label.isEmpty() }) return rows
        val kept = dropCoveredLabels(rows.map { it.label }).toSet()
        return rows.filter { it.label.isEmpty() || kept.contains(it.label) }
    }

}
