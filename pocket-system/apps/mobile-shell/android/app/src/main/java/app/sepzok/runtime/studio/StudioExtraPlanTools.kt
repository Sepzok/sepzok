package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject
import java.io.File

internal object StudioExtraPlanTools {
    // Keep in sync with normalizeChecklistArgs. Never turn the meta card into tasks.
    internal fun normalizeChecklistArgs(args: JSONObject): JSONObject {
        val group = args.optJSONArray("groups")?.takeIf { it.length() == 1 }?.optJSONObject(0)
        val tasks = group?.optJSONArray("items")
        if (group != null && group.optString("kind") == "meta" &&
            group.optString("id").matches(Regex("g[1-9][0-9]*")) &&
            args.isNull("items") && tasks != null && tasks.length() >= 2) {
            val plan = args.optJSONArray("plan")
            if (!args.isNull("plan") && (plan == null || plan.length() != tasks.length())) return args
            val ids = mutableSetOf<String>()
            val labels = mutableSetOf<String>()
            for (i in 0 until tasks.length()) {
                val row = tasks.optJSONObject(i) ?: return args
                val id = row.optString("id")
                val label = (row.opt("label") as? String)?.trim() ?: return args
                if (plan != null && plan.opt(i) != row.opt("label")) return args
                if (!id.matches(Regex("i[1-9][0-9]*")) || label.isEmpty() ||
                    !ids.add(id) || !labels.add(label)) return args
            }
            return JSONObject(args.toString()).apply {
                remove("plan")
                getJSONArray("groups").getJSONObject(0).put("kind", "region")
            }
        }
        val items = args.optJSONArray("items")
        if (args.optJSONArray("plan")?.length() == 0 && items != null && items.length() > 0 &&
            (0 until items.length()).all { !(items.optJSONObject(it)?.opt("label") as? String).isNullOrBlank() }) {
            return JSONObject(args.toString()).apply { remove("plan") }
        }
        return args
    }

    fun updateCreatePlan(input: JSONObject, workspace: StudioWorkspace): StudioToolResult {
        val args = normalizeChecklistArgs(input)
        val prev =
            try {
                workspace.createPlanJson?.let { JSONObject(it) }
            } catch (_: Exception) {
                null
            }
        val rows = StudioExtraTools.collectPlanRows(args)
        if (!args.isNull("plan") && rows.isEmpty()) {
            return StudioToolResult(
                if (workspace.locale == "en") "Send plan as a list of checkable sentences."
                else "请用短句数组提交计划，每项写一条能验收的要求。",
                isError = true,
            )
        }
        val prevItems = prev?.optJSONArray("items") ?: JSONArray()
        fun prevLabel(id: String?): String {
            if (id.isNullOrBlank()) return ""
            for (i in 0 until prevItems.length()) {
                val row = prevItems.optJSONObject(i) ?: continue
                if (row.optString("id") == id) return row.optString("label").trim()
            }
            return ""
        }
        val prevLabels =
            (0 until prevItems.length()).mapNotNull { i ->
                prevItems.optJSONObject(i)?.optString("label")?.trim()?.takeIf { it.isNotEmpty() }
            }
        val incomingLabels = rows.map { it.label }.filter { it.isNotBlank() }
        val sameLabels = prevLabels.isNotEmpty() && incomingLabels == prevLabels
        val replace = (args.optBoolean("replace") || args.has("plan")) && !sameLabels
        val items = JSONArray()
        if (replace && rows.isNotEmpty()) {
            for (row in rows) {
                val label = row.label.ifBlank { prevLabel(row.id) }
                if (label.isBlank()) continue
                items.put(
                    JSONObject()
                        .put("id", row.id?.ifBlank { null } ?: "i${items.length() + 1}")
                        .put("label", label)
                        .put("status", row.status ?: "todo")
                        .also { StudioExtraTools.applySkipAndNeeds(it, row, null) },
                )
            }
        } else if (rows.isNotEmpty()) {
            val byId = LinkedHashMap<String, JSONObject>()
            for (i in 0 until prevItems.length()) {
                val row = prevItems.optJSONObject(i) ?: continue
                val id = row.optString("id").ifBlank { "i${i + 1}" }
                byId[id] = JSONObject(row.toString()).put("id", id)
            }
            fun findExisting(row: StudioExtraTools.PlanRow): JSONObject? {
                row.id?.let { id ->
                    byId[id]?.let { return it }
                    byId.values.find { it.optString("label") == id }?.let { return it }
                }
                if (row.label.isNotBlank()) {
                    val hits = byId.values.filter { it.optString("label") == row.label }
                    if (hits.size == 1) return hits[0]
                }
                return null
            }
            for (row in rows) {
                val existing = findExisting(row)
                val label = row.label.ifBlank { existing?.optString("label").orEmpty().ifBlank { prevLabel(row.id) } }
                if (label.isBlank()) continue
                if (existing != null) {
                    if (row.label.isNotBlank()) existing.put("label", row.label.take(80))
                    if (row.status != null) existing.put("status", row.status)
                    StudioExtraTools.applySkipAndNeeds(existing, row, existing)
                } else {
                    val id = row.id?.ifBlank { null } ?: "i${byId.size + 1}"
                    byId[id] =
                        JSONObject()
                            .put("id", id)
                            .put("label", label.take(80))
                            .put("status", row.status ?: "todo")
                            .also { StudioExtraTools.applySkipAndNeeds(it, row, null) }
                }
            }
            byId.values.forEach { items.put(it) }
        } else {
            for (i in 0 until prevItems.length()) {
                val row = prevItems.optJSONObject(i) ?: continue
                items.put(JSONObject(row.toString()))
            }
        }
        for (i in 0 until items.length()) {
            val row = items.optJSONObject(i) ?: continue
            if (row.optString("status") == "dropped" &&
                row.optString("skipReason").trim().isEmpty()
            ) {
                return StudioToolResult(
                    if (workspace.locale == "en") {
                        "Skipped items need skipReason."
                    } else {
                        "跳过须写原因 skipReason。"
                    },
                    isError = true,
                )
            }
        }
        val goal = args.optString("goal").trim()
        if (
            items.length() == 0 &&
                goal.isEmpty() &&
                !args.has("previewStatus") &&
                !args.has("iconStatus") &&
                !args.has("groups") &&
                args.optString("name").trim().isEmpty() &&
                !(args.has("icon") && !args.isNull("icon"))
        ) {
            if (!workspace.createPlanJson.isNullOrBlank()) {
                return StudioToolResult("已更新这版要有")
            }
            return StudioToolResult("还没有可用的清单。请传 plan 短句数组，例如 [\"记一笔\",\"按月翻页\"]。", isError = true)
        }
        val nameArg = StudioFileToolShape.clipShortAppName(args.optString("name"))
        val iconArg =
            if (args.has("icon") && !args.isNull("icon")) {
                parseCreatePlanIcon(args.opt("icon"))
            } else {
                null
            }
        val iconEchoNote =
            if (
                iconArg != null &&
                    StudioCreatePlan.isSchemaEchoIconPaint(
                        iconArg.optString("color"),
                        iconArg.optString("background"),
                    )
            ) {
                StudioCreatePlan.schemaEchoIconPaintNote(workspace.locale)
            } else {
                ""
            }
        val nextLabels =
            (0 until items.length()).mapNotNull { i ->
                items.optJSONObject(i)?.optString("label")?.trim()?.takeIf { it.isNotEmpty() }
            }
        val candidateGoal =
            (if (goal.isNotEmpty()) goal else prev?.optString("goal").orEmpty()).take(80)
        val compactGoal =
            if (candidateGoal.isEmpty()) {
                ""
            } else {
                val redundant =
                    nextLabels.any { StudioExtraTools.labelsNearDuplicate(candidateGoal, it) } ||
                        StudioExtraTools.labelsRestateText(nextLabels, candidateGoal)
                if (redundant) "" else candidateGoal
            }
        val labelsChanged = prevLabels != nextLabels
        val replacingItems = args.has("plan") || args.has("items")
        val replacingStructure = StudioPlanFiles.argsReplaceStructure(args)
        val ideaNotes =
            try {
                JSONObject(workspace.createIdeaHintJson ?: "{}").optString("ideaNotes")
            } catch (_: Exception) {
                ""
            }
        val pitchSources =
            listOf(
                nameArg,
                prev?.optString("name").orEmpty(),
                prev?.optString("goal").orEmpty(),
                ideaNotes,
            )
        if (replacingStructure) {
            val probe = JSONObject().put("items", items)
            if (args.has("groups")) probe.put("groups", args.getJSONArray("groups"))
            StudioPlanFiles.qualityError(probe, workspace.locale, pitchSources)?.let {
                return StudioToolResult(it, isError = true)
            }
        }
        if (
            replacingItems &&
                !sameLabels &&
                nextLabels.isNotEmpty() &&
                pitchSources.any { StudioExtraTools.labelsRestatePitch(nextLabels, it) }
        ) {
            return StudioToolResult(
                if (workspace.locale == "en") {
                    "Those items just restate the idea or name. Write checkable acceptance lines (one distinct outcome each), then retry update_create_plan."
                } else {
                    "这些项只是想法或名称的原文切片。请写成能勾的验收句（每项一件不同的事），再 update_create_plan。"
                },
                isError = true,
            )
        }
        val structureReplaced = StudioPlanFiles.argsReplaceStructure(args)
        if (
            prev != null &&
                !labelsChanged &&
                StudioCreatePlan.sameIdentityNoop(
                    prev,
                    nameArg,
                    iconArg?.optString("id").orEmpty(),
                    itemsChanged = false,
                ) &&
                !args.has("previewStatus") &&
                !args.has("iconStatus") &&
                !args.has("items") &&
                !(prev.optBoolean("editionRewritePending") && structureReplaced)
        ) {
            return StudioToolResult(StudioCreatePlan.toolReceipt(prev, workspace.locale))
        }
        val revision = (prev?.optInt("revision", 0) ?: 0) + 1
        val sealed = StudioCreatePlan.isSealed(prev)
        val bumpEdition = sealed && labelsChanged
        val next =
            JSONObject()
                .put("goal", compactGoal)
                .put("items", items)
                .put("revision", revision)
                .put("updatedAt", System.currentTimeMillis())
                .put("edition", if (bumpEdition) StudioCreatePlan.edition(prev) + 1 else StudioCreatePlan.edition(prev))
                .put(
                    "previewStatus",
                    if (bumpEdition) {
                        "todo"
                    } else {
                        val raw = args.optString("previewStatus").trim()
                        when (raw) {
                            "dropped", "todo", "doing" -> raw
                            else -> prev?.optString("previewStatus", "todo") ?: "todo"
                        }
                    },
                )
        val nameKeep = prev?.optString("name").orEmpty().trim()
        when {
            nameArg.isNotEmpty() -> next.put("name", nameArg)
            nameKeep.isNotEmpty() -> next.put("name", nameKeep)
        }
        val descArg = args.optString("description").trim()
        val prevDesc = prev?.optString("description").orEmpty().trim()
        when {
            descArg.isNotEmpty() -> next.put("description", descArg.take(80))
            prevDesc.isNotEmpty() -> next.put("description", prevDesc)
        }
        val lockedIcon = StudioCreatePlan.displayIcon(prev, workspace.iconJson)
        val mergedIcon =
            iconArg?.let { mergeCreatePlanIcon(prev?.optJSONObject("icon") ?: lockedIcon, it) }
                ?: prev?.optJSONObject("icon")
                ?: lockedIcon
        val iconOnlyPatch =
            iconArg != null &&
                items.length() == 0 &&
                goal.isEmpty() &&
                !args.has("groups") &&
                nameArg.isEmpty() &&
                args.optString("description").trim().isEmpty() &&
                !args.has("previewStatus") &&
                !args.has("iconStatus") &&
                !args.has("provideActions") &&
                !args.has("invokeActions")
        val allowIconChange =
            StudioCreatePlan.userPromptAllowsIconChange(workspace.lastUserPrompt)
        var iconStripNote = ""
        if (iconArg != null) {
            val blocked =
                StudioCreatePlan.iconChangeBlockedMessage(
                    lockedIcon,
                    mergedIcon,
                    allowIconChange,
                    workspace.locale,
                )
            if (blocked != null) {
                if (iconOnlyPatch) {
                    return StudioToolResult(blocked, isError = true)
                }
                iconStripNote = blocked
            }
        }
        val icon =
            if (iconStripNote.isNotEmpty()) {
                lockedIcon
            } else {
                mergedIcon
            }
        if (icon != null) next.put("icon", icon)
        val iconStatus = args.optString("iconStatus").trim()
        when {
            iconStatus == "todo" -> next.put("iconStatus", iconStatus)
            prev?.optString("iconStatus").orEmpty().isNotEmpty() &&
                prev?.optString("iconStatus") != "dropped" ->
                next.put("iconStatus", prev!!.optString("iconStatus"))
        }
        val confirmedAt = prev?.optLong("confirmedAt", 0L) ?: 0L
        if (confirmedAt > 0L) next.put("confirmedAt", confirmedAt)
        val executeRequestedAt = prev?.optLong("executeRequestedAt", 0L) ?: 0L
        if (executeRequestedAt > 0L) next.put("executeRequestedAt", executeRequestedAt)
        prev?.optJSONArray("opinions")?.takeIf { it.length() > 0 }?.let {
            next.put("opinions", it)
        }
        if (args.has("groups") && !args.isNull("groups")) {
            next.put("groups", args.getJSONArray("groups"))
        } else {
            StudioExtraTools.syncGroupsFromItems(prev?.optJSONArray("groups"), items)?.let { next.put("groups", it) }
        }
        if (args.has("provideActions") && !args.isNull("provideActions")) {
            next.put("provideActions", args.optBoolean("provideActions"))
        } else if (prev?.has("provideActions") == true) {
            next.put("provideActions", prev.optBoolean("provideActions"))
        }
        if (args.has("invokeActions") && !args.isNull("invokeActions")) {
            next.put("invokeActions", parseInvokeActions(args.optJSONArray("invokeActions")))
        } else {
            prev?.optJSONArray("invokeActions")?.let { next.put("invokeActions", it) }
        }
        if (sealed && !bumpEdition) {
            next.put("editionSealedAt", prev!!.optLong("editionSealedAt"))
        }
        if (prev?.optBoolean("editionRewritePending") == true) {
            if (structureReplaced && StudioCreatePlan.hasUsable(next)) {
                next.remove("editionRewritePending")
            } else {
                next.put("editionRewritePending", true)
            }
        }
        next.put("submittedRevision", revision)
        StudioCreatePlan.sealExecuteIfReady(next)
        val hadUsable = StudioCreatePlan.hasUsable(prev)
        workspace.createPlanJson = next.toString()
        if (bumpEdition && prev != null) {
            StudioPlanFiles.persistTaskPlan(workspace, prev)
        }
        StudioPlanFiles.persistTaskPlan(workspace, next)
        if (nameArg.isNotEmpty()) workspace.name = nameArg
        val descKeep = next.optString("description").trim()
        if (descKeep.isNotEmpty()) workspace.description = descKeep
        next.optJSONObject("icon")?.let { workspace.iconJson = it.toString() }
        StudioEventReduce.emitModelPlan(hadUsable, next.toString())
        val baseReceipt = StudioCreatePlan.toolReceipt(next, workspace.locale)
        val receipt =
            if (StudioIdeaDiscuss.shouldBlockAskWhileWaiting(workspace)) {
                "$baseReceipt\n${StudioIdeaDiscuss.writeHeldMessage(workspace.locale)}"
            } else {
                baseReceipt
            }
        val notes =
            listOf(iconStripNote, iconEchoNote).filter { it.isNotEmpty() }.joinToString("\n")
        return StudioToolResult(
            if (notes.isNotEmpty()) "$receipt\n$notes" else receipt,
        )
    }

    fun updateAppSpec(args: JSONObject, workspace: StudioWorkspace): StudioToolResult {
        if (StudioAppSpec.looksLikeSourceDump(args)) {
            return StudioToolResult(
                if (workspace.locale == "en") {
                    "Could not update the app blueprint. Write purpose / usage / data in plain language, not source or tool names."
                } else {
                    "写不成应用蓝图。请用白话写用途、用法、数据，不要贴源码或工具名。"
                },
                isError = true,
            )
        }
        val next = StudioAppSpec.applyPatch(StudioAppSpec.parse(workspace.appSpecJson), args)
        if (next == null) {
            return StudioToolResult(
                if (workspace.locale == "en") {
                    "App blueprint is still empty. Pass purpose, usage, data, or features."
                } else {
                    "应用蓝图还是空的。请传 purpose / usage / data 或 features。"
                },
                isError = true,
            )
        }
        workspace.appSpecJson = next.toString()
        StudioPlanFiles.persistSpec(workspace, next)
        return StudioToolResult(
            if (workspace.locale == "en") "Updated the app blueprint." else "已更新应用蓝图。",
        )
    }

    fun parseInvokeActions(raw: JSONArray?): JSONArray {
        val out = JSONArray()
        if (raw == null) return out
        val seen = HashSet<String>()
        for (i in 0 until raw.length()) {
            val row = raw.optJSONObject(i) ?: continue
            val connectionId = row.optString("connectionId").trim()
            val name = row.optString("name").trim()
            if (!isLightAppConnectionId(connectionId) || name.isEmpty()) continue
            val token = "$connectionId::$name"
            if (!seen.add(token)) continue
            val next = JSONObject().put("connectionId", connectionId).put("name", name)
            val label = row.optString("label").trim()
            if (label.isNotEmpty()) next.put("label", label)
            out.put(next)
        }
        return out
    }

    fun isLightAppConnectionId(id: String): Boolean {
        return id.startsWith("pkg:") || id.startsWith("light:")
    }

    fun parseCreatePlanIcon(raw: Any?): JSONObject? {
        val obj = raw as? JSONObject
        val id =
            when (raw) {
                is String -> raw.trim()
                is JSONObject ->
                    sequenceOf("id", "icon", "iconId")
                        .map { raw.optString(it).trim() }
                        .firstOrNull { it.isNotEmpty() }
                        .orEmpty()
                else -> ""
            }
        if (id.isEmpty()) return null
        val icon = JSONObject().put("kind", "catalog").put("id", id)
        StudioCreatePlan.parseIconHex(obj?.optString("color"))?.let { icon.put("color", it) }
        StudioCreatePlan.parseIconHex(obj?.optString("background"))?.let { icon.put("background", it) }
        return icon
    }

    fun mergeCreatePlanIcon(prev: JSONObject?, patch: JSONObject): JSONObject {
        val sameId = prev?.optString("id") == patch.optString("id")
        val color =
            StudioCreatePlan.parseIconHex(patch.optString("color"))
                ?: if (sameId) StudioCreatePlan.parseIconHex(prev?.optString("color")) else null
        val background =
            StudioCreatePlan.parseIconHex(patch.optString("background"))
                ?: if (sameId) StudioCreatePlan.parseIconHex(prev?.optString("background")) else null
        val icon = JSONObject().put("kind", "catalog").put("id", patch.optString("id"))
        if (!color.isNullOrEmpty()) icon.put("color", color)
        if (!background.isNullOrEmpty()) icon.put("background", background)
        return icon
    }

    fun updateIdea(args: JSONObject, workspace: StudioWorkspace): StudioToolResult {
        val title = args.optString("title").trim()
        val goal = args.optString("goal").trim()
        if (title.isEmpty() || goal.isEmpty()) {
            return StudioToolResult(
                if (workspace.locale == "en") {
                    "update_idea needs title and goal."
                } else {
                    "update_idea 需要 title 和 goal。"
                },
                isError = true,
            )
        }
        return StudioToolResult(JSONObject().put("title", title).put("goal", goal).toString())
    }

    fun adoptIdea(workspace: StudioWorkspace): StudioToolResult {
        workspace.ideaDiscussAdopted = true
        workspace.ideaDiscussActive = false
        val waitForConfirm = StudioIdeaDiscuss.shouldBlock("write_file", workspace)
        val payload = JSONObject().put("adopted", true).put("writesUnlocked", !waitForConfirm)
        if (waitForConfirm) {
            payload.put(
                "wait",
                if (workspace.locale == "en") {
                    "Idea adopted. Write plans/1.md (or update_create_plan with two checkable steps), then wait for a making request. Do not write app files yet."
                } else {
                    "想法已采纳。请写 plans/1.md（或 update_create_plan，两条能勾的步骤），等用户发出要做的需求后再写应用文件。"
                },
            )
        }
        return StudioToolResult(payload.toString())
    }

    fun suggestIdea(
        args: JSONObject,
        workspace: StudioWorkspace,
        ideaComplete: StudioIdeaComplete?,
    ): StudioToolResult {
        if (StudioIdeaDiscuss.hasUsablePlan(workspace)) {
            return StudioToolResult(
                StudioIdeaDiscuss.suggestIdeaBlockedByPlanMessage(workspace.locale),
                isError = true,
            )
        }
        val note = args.optString("note").trim()
        val complete = ideaComplete ?: return StudioToolResult("想词失败", isError = true)
        return try {
            val idea =
                StudioSuggestIdeaGen.generate(
                    hintJson = workspace.createIdeaHintJson,
                    note = note,
                    locale = workspace.locale,
                    complete = complete,
                    packId = workspace.packId,
                )
            StudioToolResult(StudioSuggestIdeaGen.cardJson(idea))
        } catch (e: Exception) {
            val code = e.message?.trim().orEmpty()
            StudioToolResult(code.ifEmpty { "想词失败" }, isError = true)
        }
    }

}
