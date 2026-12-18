package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject

/** Twin of src/lib/studio/planFiles.ts + createPlanMarkdown.ts (task-plan subset). */
object StudioPlanFiles {
    const val SPEC_PATH = "plan.md"
    private val RUN_PATH = Regex("""^plans/(\d+)\.md$""")
    private val TASK = Regex("""^\s*[-*]\s+\[([ xX])\]\s+(.*)$""")
    private val ID_COMMENT = Regex("""<!--\s*id:([a-zA-Z0-9._-]+)(?:\s+(todo|doing|done|dropped))?\s*-->""")
    private val SKIP = Regex("""^(?:跳过|Skip)\s*[:：]\s*(.+)$""", RegexOption.IGNORE_CASE)
    private val BOILERPLATE =
        Regex("""^(空态|入口|第一版|做出可玩的第一版|ship a playable first version)$""", RegexOption.IGNORE_CASE)

    fun clean(path: String): String = path.replace(Regex("""^\.?/"""), "").replace('\\', '/')

    fun runPath(edition: Int): String {
        val n = if (edition >= 1) edition else 1
        return "plans/$n.md"
    }

    fun isSpec(path: String?): Boolean = path != null && clean(path) == SPEC_PATH

    fun isRun(path: String?): Boolean = path != null && RUN_PATH.matches(clean(path))

    fun isPlanDoc(path: String?): Boolean = isSpec(path) || isRun(path)

    fun shouldEmit(toolName: String, path: String?): Boolean {
        if (toolName == "update_create_plan") return true
        if (toolName == "write_file" || toolName == "edit_file") return isPlanDoc(path)
        return false
    }

    fun runEdition(path: String): Int? {
        val match = RUN_PATH.matchEntire(clean(path)) ?: return null
        return match.groupValues[1].toIntOrNull()?.takeIf { it >= 1 }
    }

    fun isBoilerplate(label: String): Boolean {
        val key = label.trim()
        return key == "做出可玩的第一版" ||
            key.equals("ship a playable first version", ignoreCase = true) ||
            BOILERPLATE.matches(key)
    }

    fun argsReplaceStructure(args: JSONObject): Boolean {
        if (args.optBoolean("replace")) return true
        if (args.has("plan") || args.has("groups") || args.has("text")) return true
        if (!args.has("items") || args.isNull("items")) return false
        val items = args.optJSONArray("items") ?: return args.opt("items") is String
        for (i in 0 until items.length()) {
            val raw = items.opt(i)
            if (raw is String) return true
            val row = items.optJSONObject(i) ?: continue
            val label = row.optString("label").trim()
            val id = row.optString("id").trim()
            if (label.isNotEmpty() && id.isEmpty()) return true
        }
        return false
    }

    fun qualityError(plan: JSONObject?, locale: String, pitches: List<String> = emptyList()): String? {
        val items = StudioCreatePlan.featureItems(plan)
        val labels = ArrayList<String>()
        val keys = HashSet<String>()
        for (i in 0 until items.length()) {
            val label = items.optJSONObject(i)?.optString("label").orEmpty().trim()
            if (label.isEmpty() || isBoilerplate(label)) continue
            labels.add(label)
            keys.add(label)
        }
        if (keys.size < 2) {
            return if (locale == "en") {
                "Write at least two distinct checkable steps, then retry."
            } else {
                "请至少写出两条互不相同、能勾的步骤，再试。"
            }
        }
        if (pitches.any { StudioExtraTools.labelsRestatePitch(labels, it) }) {
            return if (locale == "en") {
                "Those items just restate the idea or name. Write checkable acceptance lines (one distinct outcome each)."
            } else {
                "这些项只是想法或名称的原文切片。请写成能勾的验收句（每项一件不同的事）。"
            }
        }
        return null
    }

    fun serializeTaskPlan(plan: JSONObject): String {
        val lines = ArrayList<String>()
        lines.add("---")
        if (StudioCreatePlan.showsMeta(plan)) {
            val name = plan.optString("name").trim()
            if (name.isNotEmpty()) lines.add("name: $name")
            val iconId = plan.optJSONObject("icon")?.optString("id").orEmpty().trim()
            if (iconId.isNotEmpty()) lines.add("icon: $iconId")
            val iconColor = StudioCreatePlan.parseIconHex(plan.optJSONObject("icon")?.optString("color"))
            if (!iconColor.isNullOrEmpty()) lines.add("iconColor: ${yamlEscape(iconColor)}")
            val iconBackground = StudioCreatePlan.parseIconHex(plan.optJSONObject("icon")?.optString("background"))
            if (!iconBackground.isNullOrEmpty()) lines.add("iconBackground: ${yamlEscape(iconBackground)}")
            val description = plan.optString("description").trim()
            if (description.isNotEmpty()) lines.add("description: $description")
        }
        lines.add("edition: ${StudioCreatePlan.edition(plan)}")
        if (plan.optBoolean("editionRewritePending")) {
            lines.add("editionRewritePending: true")
        }
        if (plan.has("provideActions")) {
            lines.add("provideActions: ${plan.optBoolean("provideActions")}")
        }
        val invoke = plan.optJSONArray("invokeActions")
        if (invoke != null) {
            lines.add("invokeActions: ${yamlEscape(invoke.toString())}")
        }
        val confirmed = plan.optLong("confirmedAt", 0L)
        if (confirmed > 0L) lines.add("confirmedAt: $confirmed")
        val executeRequested = plan.optLong("executeRequestedAt", 0L)
        if (executeRequested > 0L) lines.add("executeRequestedAt: $executeRequested")
        lines.add("---")
        lines.add("")
        val goal = plan.optString("goal").trim()
        if (goal.isNotEmpty()) {
            lines.add(goal)
            lines.add("")
        }
        val groups = plan.optJSONArray("groups")
        if (groups != null && groups.length() > 0) {
            for (i in 0 until groups.length()) {
                val group = groups.optJSONObject(i) ?: continue
                if (group.optString("kind") == "meta") continue
                val title = group.optString("title").ifBlank { "功能" }
                val id = group.optString("id").ifBlank { "g${i + 1}" }
                lines.add("## $title <!-- id:$id -->")
                lines.add("")
                val desc = group.optString("description").trim()
                if (desc.isNotEmpty()) {
                    lines.add(desc)
                    lines.add("")
                }
                val items = group.optJSONArray("items") ?: JSONArray()
                for (j in 0 until items.length()) {
                    val item = items.optJSONObject(j) ?: continue
                    lines.addAll(formatItem(item))
                }
                if (items.length() > 0) lines.add("")
            }
        } else {
            val items = plan.optJSONArray("items") ?: JSONArray()
            if (items.length() > 0) {
                lines.add("## 功能 <!-- id:features -->")
                lines.add("")
                for (i in 0 until items.length()) {
                    val item = items.optJSONObject(i) ?: continue
                    lines.addAll(formatItem(item))
                }
                lines.add("")
            }
        }
        return lines.joinToString("\n").trimEnd() + "\n"
    }

    fun serializeSpec(spec: JSONObject): String {
        val lines = ArrayList<String>()
        lines.add("---")
        val name = spec.optString("name").trim()
        if (name.isNotEmpty()) lines.add("name: $name")
        val iconId = spec.optJSONObject("icon")?.optString("id").orEmpty().trim()
        if (iconId.isNotEmpty()) lines.add("icon: $iconId")
        val iconColor = StudioCreatePlan.parseIconHex(spec.optJSONObject("icon")?.optString("color"))
        if (!iconColor.isNullOrEmpty()) lines.add("iconColor: ${yamlEscape(iconColor)}")
        val iconBackground = StudioCreatePlan.parseIconHex(spec.optJSONObject("icon")?.optString("background"))
        if (!iconBackground.isNullOrEmpty()) lines.add("iconBackground: ${yamlEscape(iconBackground)}")
        lines.add("---")
        lines.add("")
        val purpose = spec.optString("purpose").trim()
        if (purpose.isNotEmpty()) {
            lines.add(purpose)
            lines.add("")
        }
        val features = spec.optJSONArray("features")
        if (features != null && features.length() > 0) {
            lines.add("## 已有能力")
            lines.add("")
            for (i in 0 until features.length()) lines.add("- ${features.optString(i)}")
            lines.add("")
        }
        val out = spec.optJSONArray("outOfScope")
        if (out != null && out.length() > 0) {
            lines.add("## 先不做")
            lines.add("")
            for (i in 0 until out.length()) lines.add("- ${out.optString(i)}")
            lines.add("")
        }
        return lines.joinToString("\n").trimEnd() + "\n"
    }

    fun parseSpec(text: String): JSONObject? {
        val split = splitYaml(text)
        val yaml = split.first
        val body = split.second
        val next = JSONObject()
        yaml["name"]?.trim()?.takeIf { it.isNotEmpty() }?.let { next.put("name", it) }
        val features = JSONArray()
        val outOfScope = JSONArray()
        val purpose = StringBuilder()
        var section = "purpose"
        for (line in body.split('\n')) {
            val trimmed = line.trim()
            if (trimmed.startsWith("## ")) {
                val title = trimmed.removePrefix("## ").trim()
                section =
                    when {
                        title.contains("已有能力") || title.equals("Features", ignoreCase = true) -> "features"
                        title.contains("用法") || title.equals("Usage", ignoreCase = true) -> "usage"
                        title.contains("数据") || title.equals("Data", ignoreCase = true) -> "data"
                        title.contains("先不做") || title.equals("Out of scope", ignoreCase = true) -> "out"
                        else -> "purpose"
                    }
                continue
            }
            val bullet = Regex("""^\s*[-*]\s+(.*)$""").find(line)
            if (bullet != null && (section == "features" || section == "out")) {
                val label = bullet.groupValues[1].trim()
                if (label.isNotEmpty()) {
                    if (section == "features") features.put(label) else outOfScope.put(label)
                }
                continue
            }
            if (section == "purpose" && trimmed.isNotEmpty()) {
                if (purpose.isNotEmpty()) purpose.append('\n')
                purpose.append(trimmed)
            }
        }
        purpose.toString().trim().takeIf { it.isNotEmpty() }?.let { next.put("purpose", it) }
        if (features.length() > 0) next.put("features", features)
        if (outOfScope.length() > 0) next.put("outOfScope", outOfScope)
        return if (next.length() == 0) null else next
    }

    fun parseTaskPlan(text: String, current: JSONObject?): JSONObject {
        val split = splitYaml(text)
        val yaml = split.first
        val body = split.second
        val items = JSONArray()
        val groups = JSONArray()
        var currentGroup: JSONObject? = null
        var lastItem: JSONObject? = null
        var itemSeq = 0
        for (raw in body.split('\n')) {
            val line = raw.trim()
            if (line.startsWith("## ")) {
                val parsed = parseIdComment(line.removePrefix("## ").trim())
                currentGroup =
                    JSONObject()
                        .put("id", parsed.first ?: "g${groups.length() + 1}")
                        .put("kind", "region")
                        .put("title", parsed.second.ifBlank { "功能" })
                        .put("items", JSONArray())
                groups.put(currentGroup)
                lastItem = null
                continue
            }
            val task = TASK.matchEntire(raw)
            if (task != null) {
                val checked = task.groupValues[1].equals("x", ignoreCase = true)
                val parsed = parseIdComment(task.groupValues[2])
                val label = parsed.second.trim()
                if (label.isEmpty()) continue
                itemSeq += 1
                val item =
                    JSONObject()
                        .put("id", parsed.first ?: "i$itemSeq")
                        .put("label", label.take(80))
                        .put("status", if (checked) "done" else "todo")
                items.put(item)
                currentGroup?.optJSONArray("items")?.put(item)
                lastItem = item
                continue
            }
            val skip = SKIP.matchEntire(line)
            if (skip != null && lastItem != null) {
                lastItem.put("skipReason", skip.groupValues[1].trim().take(80))
                lastItem.put("status", "dropped")
            }
        }
        val next = JSONObject(current?.toString() ?: "{}")
        yaml["name"]?.let { next.put("name", StudioFileToolShape.clipDocumentTitle(it)) }
        yaml["icon"]?.let { id ->
            val icon = JSONObject().put("kind", "catalog").put("id", id)
            StudioCreatePlan.parseIconHex(yaml["iconColor"])?.let { icon.put("color", it) }
            StudioCreatePlan.parseIconHex(yaml["iconBackground"])?.let { icon.put("background", it) }
            next.put("icon", icon)
        }
        yaml["description"]?.let { next.put("description", it.take(200)) }
        yaml["provideActions"]?.let { raw ->
            val v = raw.trim().lowercase()
            if (v == "true" || v == "false") next.put("provideActions", v == "true")
        }
        yaml["invokeActions"]?.let { raw ->
            try {
                next.put("invokeActions", JSONArray(raw))
            } catch (_: Exception) {
                current?.optJSONArray("invokeActions")?.let { next.put("invokeActions", it) }
            }
        } ?: current?.optJSONArray("invokeActions")?.let { next.put("invokeActions", it) }
        if (!next.has("provideActions") && current?.has("provideActions") == true) {
            next.put("provideActions", current.optBoolean("provideActions"))
        }
        yaml["confirmedAt"]?.toLongOrNull()?.takeIf { it > 0L }?.let {
            next.put("confirmedAt", it)
        }
        yaml["executeRequestedAt"]?.toLongOrNull()?.takeIf { it > 0L }?.let {
            next.put("executeRequestedAt", it)
        }
        yaml["editionRewritePending"]?.let { raw ->
            val v = raw.trim().lowercase()
            when (v) {
                "true", "yes", "1" -> next.put("editionRewritePending", true)
                "false", "no", "0" -> next.remove("editionRewritePending")
            }
        }
        if (items.length() > 0) next.put("items", items)
        if (groups.length() > 0) next.put("groups", groups)
        next.put("revision", (current?.optInt("revision", 0) ?: 0) + 1)
        next.put("updatedAt", System.currentTimeMillis())
        return next
    }

    fun persistTaskPlan(workspace: StudioWorkspace, plan: JSONObject) {
        if (!hasPersistableItems(plan)) return
        workspace.putFile(runPath(StudioCreatePlan.edition(plan)), serializeTaskPlan(plan))
    }

    fun hasPersistableItems(plan: JSONObject): Boolean {
        val items = StudioCreatePlan.featureItems(plan)
        for (i in 0 until items.length()) {
            val label = items.optJSONObject(i)?.optString("label").orEmpty().trim()
            if (label.isNotEmpty()) return true
        }
        return false
    }

    fun persistSpec(workspace: StudioWorkspace, spec: JSONObject) {
        workspace.putFile(SPEC_PATH, serializeSpec(spec))
    }

    fun applyWritten(workspace: StudioWorkspace, path: String, body: String): String? {
        if (isSpec(path)) {
            // Spec body is free-form; keep existing JSON spec if parse is thin.
            return null
        }
        if (!isRun(path)) return null
        val current = StudioCreatePlan.parse(workspace.createPlanJson)
        val parsed = parseTaskPlan(body, current)
        runEdition(path)?.let { parsed.put("edition", it) }
        val newEdition = StudioCreatePlan.edition(parsed)
        if (current != null && newEdition > StudioCreatePlan.edition(current)) {
            persistTaskPlan(workspace, current)
        }
        val pitches =
            listOf(
                parsed.optString("name"),
                parsed.optString("goal"),
                workspace.name,
            )
        qualityError(parsed, workspace.locale, pitches)?.let { return it }
        val lockedIcon = StudioCreatePlan.displayIcon(current, workspace.iconJson)
        val nextIcon = parsed.optJSONObject("icon")
        val iconBlocked =
            StudioCreatePlan.iconChangeBlockedMessage(
                lockedIcon,
                nextIcon,
                allow = StudioCreatePlan.userPromptAllowsIconChange(workspace.lastUserPrompt),
                locale = workspace.locale,
            )
        if (iconBlocked != null && lockedIcon != null) {
            parsed.put("icon", lockedIcon)
        }
        parsed.optString("name").trim().takeIf { it.isNotEmpty() }?.let { workspace.name = it }
        parsed.optJSONObject("icon")?.let { workspace.iconJson = it.toString() }
        StudioCreatePlan.sealExecuteIfReady(parsed)
        workspace.createPlanJson = parsed.toString()
        if (iconBlocked != null && lockedIcon != null) {
            persistTaskPlan(workspace, parsed)
        }
        return null
    }

    private fun formatItem(item: JSONObject): List<String> {
        val status = item.optString("status", "todo")
        val checked = if (status == "done") "x" else " "
        val extra = if (status == "doing" || status == "dropped") " $status" else ""
        val id = item.optString("id").ifBlank { "i1" }
        val lines = ArrayList<String>()
        lines.add("- [$checked] ${item.optString("label")} <!-- id:$id$extra -->")
        val skip = item.optString("skipReason").trim()
        if (status == "dropped" && skip.isNotEmpty()) lines.add("  跳过：$skip")
        return lines
    }

    private fun parseIdComment(text: String): Pair<String?, String> {
        val match = ID_COMMENT.find(text)
        if (match == null) return null to text.trim()
        return match.groupValues[1] to text.replace(match.value, "").trim()
    }

    private fun splitYaml(text: String): Pair<Map<String, String>, String> {
        val src = text.removePrefix("\uFEFF")
        if (!src.startsWith("---")) return emptyMap<String, String>() to src
        val end = src.indexOf("\n---", 3)
        if (end < 0) return emptyMap<String, String>() to src
        val raw = src.substring(3, end).trimStart('\n')
        val rest = src.substring(end + 4).trimStart('\n')
        val yaml = LinkedHashMap<String, String>()
        for (line in raw.split('\n')) {
            val trimmed = line.trim()
            if (trimmed.isEmpty() || trimmed.startsWith("#")) continue
            val colon = trimmed.indexOf(':')
            if (colon <= 0) continue
            yaml[trimmed.substring(0, colon).trim()] = yamlUnquote(trimmed.substring(colon + 1).trim())
        }
        return yaml to rest
    }

    private fun yamlEscape(value: String): String {
        return if (value.any { it == ':' || it == '#' || it == '"' || it == '\'' || it == '\n' } || value != value.trim()) {
            JSONObject.quote(value)
        } else {
            value
        }
    }

    private fun yamlUnquote(raw: String): String {
        val s = raw.trim()
        if (s.length >= 2 && s.startsWith("\"") && s.endsWith("\"")) {
            return s.substring(1, s.length - 1).replace("\\\"", "\"")
        }
        return s.trim('"')
    }
}
