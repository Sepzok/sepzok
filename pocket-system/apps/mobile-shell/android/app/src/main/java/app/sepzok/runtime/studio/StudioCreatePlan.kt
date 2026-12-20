package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject

object StudioCreatePlan {
    private val ICON_HEX = Regex("^#[0-9a-fA-F]{6}$")

    /** Historical JS schema example pair; models copy it. Soft reminder on update_create_plan. */
    const val SCHEMA_ECHO_ICON_COLOR = "#1d3a2d"
    const val SCHEMA_ECHO_ICON_BACKGROUND = "#e8f0ec"

    /** Mirror of JS APP_ICON_PAINT_PRESETS (id · color · background). */
    val ICON_PAINT_PRESETS: List<Triple<String, String, String>> =
        listOf(
            Triple("teal", "#f0f5f2", "#0f766e"),
            Triple("sky", "#f0f5f2", "#0284c7"),
            Triple("indigo", "#f0f5f2", "#4f46e5"),
            Triple("violet", "#f0f5f2", "#7c3aed"),
            Triple("rose", "#f0f5f2", "#e11d48"),
            Triple("amber", "#0f172a", "#f59e0b"),
            Triple("lime", "#0f172a", "#84cc16"),
            Triple("slate", "#f0f5f2", "#334155"),
            Triple("warm", "#0f172a", "#ffe9cf"),
            Triple("mist", "#0f172a", "#e0f2fe"),
            Triple("blush", "#0f172a", "#fce7f3"),
            Triple("forest", "#f0f5f2", "#166534"),
        )

    fun edition(plan: JSONObject?): Int {
        val n = plan?.optInt("edition", 1) ?: 1
        return if (n >= 1) n else 1
    }

    fun showsMeta(plan: JSONObject?): Boolean {
        return edition(plan) <= 1
    }

    fun sealExecuteIfReady(plan: JSONObject): JSONObject {
        if (plan.optLong("confirmedAt", 0L) > 0L) return plan
        if (plan.optLong("executeRequestedAt", 0L) <= 0L) return plan
        if (!StudioIdeaDiscuss.hasUsablePlan(plan)) return plan
        if (!plan.has("confirmedAt") || plan.optLong("confirmedAt", 0L) <= 0L) {
            plan.put("confirmedAt", System.currentTimeMillis())
        }
        return plan
    }

    fun isSealed(plan: JSONObject?): Boolean {
        return (plan?.optLong("editionSealedAt", 0L) ?: 0L) > 0L
    }

    fun parse(raw: String?): JSONObject? {
        if (raw.isNullOrBlank()) return null
        return try {
            JSONObject(raw)
        } catch (_: Exception) {
            null
        }
    }

    fun nameDone(plan: JSONObject?): Boolean {
        return !plan?.optString("name").orEmpty().trim().isEmpty()
    }

    fun iconTick(plan: JSONObject?): String {
        return if (iconReady(plan)) "done" else "todo"
    }

    fun parseIconHex(raw: String?): String? {
        val value = raw?.trim().orEmpty()
        return if (ICON_HEX.matches(value)) value else null
    }

    fun isSchemaEchoIconPaint(color: String?, background: String?): Boolean {
        val c = parseIconHex(color)?.lowercase() ?: return false
        val b = parseIconHex(background)?.lowercase() ?: return false
        return c == SCHEMA_ECHO_ICON_COLOR && b == SCHEMA_ECHO_ICON_BACKGROUND
    }

    fun schemaEchoIconPaintNote(locale: String): String {
        return if (locale == "en") {
            "Note: #1d3a2d on #e8f0ec is the old schema example and often collides. " +
                "Prefer a different color+background from list_icons paintPresets next time."
        } else {
            "提醒：#1d3a2d / #e8f0ec 是旧文档示例配色，容易和其他应用撞色。" +
                "下次可从 list_icons 的 paintPresets 另选一对。"
        }
    }

    fun formatIconPaintPresetsList(): String {
        val lead = "paintPresets（按用途换色相，不要多应用同底）："
        val lines =
            ICON_PAINT_PRESETS.map { (id, color, background) ->
                "- $id：color $color，background $background"
            }
        return (listOf(lead) + lines).joinToString("\n")
    }

    fun iconReady(plan: JSONObject?): Boolean {
        return iconObjectReady(plan?.optJSONObject("icon"))
    }

    fun iconObjectReady(icon: JSONObject?): Boolean {
        if (icon == null) return false
        return icon.optString("id").trim().isNotEmpty() &&
            parseIconHex(icon.optString("color")) != null &&
            parseIconHex(icon.optString("background")) != null
    }

    fun iconPaintKey(icon: JSONObject?): String {
        if (!iconObjectReady(icon)) return ""
        return "${icon!!.optString("id").trim()}\n${icon.optString("color").trim()}\n${icon.optString("background").trim()}"
    }

    /** User this turn asked to change the launcher icon. */
    fun userPromptAllowsIconChange(prompt: String?): Boolean {
        val text = prompt?.trim().orEmpty()
        if (text.isEmpty()) return false
        return Regex("图标|\\bicons?\\b|favicon", RegexOption.IGNORE_CASE).containsMatchIn(text)
    }

    /**
     * Ready launcher icons stay put unless the user asked to change them.
     * @return error message when the change must be rejected or stripped; null when allowed.
     */
    fun iconChangeBlockedMessage(
        locked: JSONObject?,
        nextIcon: JSONObject?,
        allow: Boolean,
        locale: String,
    ): String? {
        if (!iconObjectReady(locked)) return null
        if (allow) return null
        if (iconPaintKey(locked) == iconPaintKey(nextIcon)) return null
        val id = locked!!.optString("id").trim()
        val message =
            if (locale == "en") {
                "Launcher icon $id is already set — leave it. Do not pass icon on update_create_plan unless the user asked to change the icon."
            } else {
                "目录图标 $id 已有，请保持。用户没有要换图标时，不要在 update_create_plan 里传 icon。"
            }
        return message
    }

    fun displayIcon(plan: JSONObject?, workspaceIconJson: String?): JSONObject? {
        plan?.optJSONObject("icon")?.let { return it }
        val raw = workspaceIconJson?.trim().orEmpty()
        if (raw.isEmpty()) return null
        return try {
            JSONObject(raw)
        } catch (_: Exception) {
            null
        }
    }

    fun previewTick(plan: JSONObject?, previewPassed: Boolean): String {
        if (plan?.optString("previewStatus") == "dropped") return "dropped"
        if (previewPassed) return "done"
        if (plan?.optString("previewStatus") == "done" && !previewPassed) return "todo"
        return if (plan?.optString("previewStatus") == "doing") "doing" else "todo"
    }

    fun openLabels(
        plan: JSONObject?,
        previewPassed: Boolean,
        locale: String,
    ): List<String> {
        if (plan == null) return emptyList()
        val en = locale == "en"
        val open = ArrayList<String>()
        if (!nameDone(plan)) open.add(if (en) "Name" else "名称")
        val icon = iconTick(plan)
        if (icon != "done") open.add(if (en) "Icon" else "图标")
        val items = featureItems(plan)
        for (i in 0 until items.length()) {
            val row = items.optJSONObject(i) ?: continue
            val status = row.optString("status", "todo")
            if (status == "todo" || status == "doing") {
                val label = row.optString("label").trim()
                if (label.isNotEmpty()) open.add(label)
            }
        }
        return open
    }

    fun tickExample(plan: JSONObject?, locale: String): String {
        val items = featureItems(plan)
        val ticks = JSONArray()
        for (i in 0 until items.length()) {
            val row = items.optJSONObject(i) ?: continue
            val status = row.optString("status", "todo")
            if (status == "todo" || status == "doing") {
                ticks.put(JSONObject().put("id", row.optString("id")).put("status", "done"))
            }
        }
        if (ticks.length() == 0) return ""
        val args = JSONObject().put("items", ticks)
        return if (locale == "en") {
            "To tick: update_create_plan $args"
        } else {
            "打勾：update_create_plan $args"
        }
    }

    fun itemsLine(plan: JSONObject): String {
        val items = featureItems(plan)
        val listed = JSONArray()
        for (i in 0 until items.length()) {
            val row = items.optJSONObject(i) ?: continue
            val obj =
                JSONObject()
                    .put("id", row.optString("id"))
                    .put("label", row.optString("label"))
                    .put("status", row.optString("status", "todo"))
            val skip = row.optString("skipReason").trim()
            if (skip.isNotEmpty()) obj.put("skipReason", skip)
            listed.put(obj)
        }
        return listed.toString()
    }

    fun toolReceipt(plan: JSONObject, locale: String): String {
        val count = featureItems(plan).length()
        val head =
            if (locale == "en") {
                "Updated the plan ($count items). Items: ${itemsLine(plan)}."
            } else {
                "已更新这版要有（$count 项）。项：${itemsLine(plan)}。"
            }
        val extras = ArrayList<String>()
        if (plan.optBoolean("provideActions")) {
            extras.add(if (locale == "en") "Callable is on." else "已勾可供调用。")
        }
        val invoke = plan.optJSONArray("invokeActions")
        if (invoke != null && invoke.length() > 0) {
            val labels = ArrayList<String>()
            for (i in 0 until invoke.length()) {
                val row = invoke.optJSONObject(i) ?: continue
                val label = row.optString("label").trim()
                labels.add(
                    if (label.isNotEmpty()) {
                        label
                    } else {
                        "${row.optString("connectionId")}.${row.optString("name")}"
                    },
                )
            }
            if (labels.isNotEmpty()) {
                extras.add(
                    if (locale == "en") {
                        "Invoke actions: ${labels.joinToString("; ")}. App JS must call sepzok.capability.invoke."
                    } else {
                        "要调用的动作：${labels.joinToString("；")}。应用 JS 须 sepzok.capability.invoke。"
                    },
                )
            }
        }
        val withFlags = if (extras.isEmpty()) head else "$head ${extras.joinToString(" ")}"
        val example = tickExample(plan, locale)
        return if (example.isEmpty()) withFlags else "$withFlags $example"
    }

    fun openItemsMessage(
        plan: JSONObject?,
        previewPassed: Boolean,
        locale: String,
    ): String? {
        val open = openLabels(plan, previewPassed, locale)
        if (open.isEmpty()) return null
        val names = if (locale == "en") open.joinToString(", ") else open.joinToString("、")
        val example = tickExample(plan, locale)
        val parts = mutableListOf(
            if (locale == "en") "Still unchecked: $names." else "还没勾：$names。",
        )
        if (example.isNotEmpty()) {
            parts.add(if (locale == "en") "$example." else "$example。")
        }
        return parts.joinToString(if (locale == "en") " " else "")
    }

    fun seal(plan: JSONObject, at: Long = System.currentTimeMillis()): JSONObject {
        if (isSealed(plan)) return plan
        return JSONObject(plan.toString())
            .put("editionSealedAt", at)
            .put("edition", edition(plan))
    }

    fun markPreviewPassed(plan: JSONObject): JSONObject {
        val status = plan.optString("previewStatus", "todo")
        if (status == "dropped" || status == "done") return plan
        return JSONObject(plan.toString()).put("previewStatus", "done")
    }

    fun openNextEdition(plan: JSONObject): JSONObject {
        if (!isSealed(plan)) return plan
        val next = JSONObject(plan.toString())
        next.put("edition", edition(plan) + 1)
        next.remove("editionSealedAt")
        next.put("editionRewritePending", true)
        next.put("previewStatus", "todo")
        next.put("revision", plan.optInt("revision", 0) + 1)
        next.put("updatedAt", System.currentTimeMillis())
        next.put("submittedRevision", next.optInt("revision"))
        return next
    }

    fun shouldHoldAppFileWrite(toolName: String, path: String?, workspace: StudioWorkspace): Boolean {
        if (toolName !in setOf("write_file", "edit_file", "delete_file")) return false
        if (StudioPlanFiles.isPlanDoc(path)) return false
        val plan = parse(workspace.createPlanJson) ?: return false
        if (plan.optBoolean("editionRewritePending")) return true
        return isSealed(plan)
    }

    fun openEditionBeforeAppWrite(workspace: StudioWorkspace) {
        val plan = parse(workspace.createPlanJson) ?: return
        if (!isSealed(plan)) return
        StudioPlanFiles.persistTaskPlan(workspace, plan)
        val next = openNextEdition(plan)
        workspace.createPlanJson = next.toString()
        StudioPlanFiles.persistTaskPlan(workspace, next)
        workspace.emitCreatePlan = true
    }

    fun editionRewriteHeldMessage(locale: String): String =
        if (locale == "en") {
            "This edition needs a full plan before app files change. Call update_create_plan with the complete checklist for this round: keep standing items, change what this round needs, drop what no longer applies (not a delta-only patch). Then write app files."
        } else {
            "这一版要先写好完整计划再改应用文件。请用 update_create_plan 提交本轮完整清单：保留仍要做的项，改本轮要动的，去掉不再做的（不要只写增量）。然后再写应用文件。"
        }

    fun markMutated(workspace: StudioWorkspace, path: String? = null) {
        if (StudioPlanFiles.isPlanDoc(path)) return
        if (path != null) workspace.pendingEditionWrites.remove(path)
        workspace.mutatedThisRun = true
        val plan = parse(workspace.createPlanJson) ?: return
        if (plan.optBoolean("editionRewritePending")) return
        if (!isSealed(plan)) return
        StudioPlanFiles.persistTaskPlan(workspace, plan)
        val next = openNextEdition(plan)
        workspace.createPlanJson = next.toString()
        StudioPlanFiles.persistTaskPlan(workspace, next)
        workspace.emitCreatePlan = true
    }

    fun hasRunnableTests(workspace: StudioWorkspace): Boolean = StudioAppTests.hasRunnable(workspace)

    fun previewPassed(workspace: StudioWorkspace): Boolean {
        val previewOk = workspace.lastPreviewCheckOk || workspace.lastPreviewUnsupported
        if (!previewOk) return false
        if (finishBlockReason(workspace) != null) return false
        return StudioAppTests.gateSatisfied(
            workspace,
            requirePresent =
                StudioAppTests.testsRequirePresent(workspace.requireTests, workspace.startedUsable),
            requireUi = StudioAppTests.testsRequireUi(workspace.requireTests, workspace.startedUsable),
        )
    }

    /** Empty starter / empty voxel world remain separate. Open todo/doing items also block finish. */
    fun finishBlockReason(workspace: StudioWorkspace): String? {
        if (workspace.pendingEditionWrites.isNotEmpty()) {
            val files = workspace.pendingEditionWrites.joinToString(", ")
            return if (workspace.locale == "en") {
                "Complete the plan, retry the deferred changes to $files, then check the preview."
            } else {
                "$files 的修改未执行。请补全计划，重新修改这些文件，再检查预览。"
            }
        }
        return StudioAppTests.testsFinishReason(workspace)
    }

    fun featureItems(plan: JSONObject?): JSONArray {
        val groups = plan?.optJSONArray("groups")
        if (groups != null && groups.length() > 0) {
            val out = JSONArray()
            for (i in 0 until groups.length()) {
                val group = groups.optJSONObject(i) ?: continue
                if (group.optString("kind") == "meta") continue
                val items = group.optJSONArray("items") ?: continue
                for (j in 0 until items.length()) {
                    items.optJSONObject(j)?.let { out.put(it) }
                }
            }
            if (out.length() > 0) return out
        }
        return plan?.optJSONArray("items") ?: JSONArray()
    }

    fun featureItemsOpen(plan: JSONObject?): Boolean {
        val items = featureItems(plan)
        for (i in 0 until items.length()) {
            val status = items.optJSONObject(i)?.optString("status", "todo") ?: "todo"
            if (status == "todo" || status == "doing") return true
        }
        return false
    }

    fun droppedMissingReason(plan: JSONObject?): Boolean {
        val items = featureItems(plan)
        for (i in 0 until items.length()) {
            val row = items.optJSONObject(i) ?: continue
            if (row.optString("status") == "dropped" &&
                row.optString("skipReason").trim().isEmpty()
            ) {
                return true
            }
        }
        return false
    }

    fun finishItemsBlock(plan: JSONObject?): Boolean {
        if (hasUsable(plan) && iconTick(plan) != "done") return true
        return featureItemsOpen(plan) || droppedMissingReason(plan)
    }

    fun hasUsable(plan: JSONObject?): Boolean {
        if (plan == null) return false
        val items = featureItems(plan)
        val labels = mutableSetOf<String>()
        for (i in 0 until items.length()) {
            val label = items.optJSONObject(i)?.optString("label").orEmpty().trim()
            if (label.isEmpty() || StudioPlanFiles.isBoilerplate(label)) continue
            labels.add(label)
        }
        return labels.size >= 2
    }

    /** Sole replace rule: only a usable checklist may become the plan document. */
    fun shouldReplace(keep: JSONObject?, incoming: JSONObject?): Boolean {
        if (incoming == null) return false
        return hasUsable(incoming)
    }

    /**
     * Keep execute/confirm stamps; never install a non-usable plan document.
     * Missing / thin incoming is not a plan update (returns keep, or null).
     */
    fun mergePreserved(keep: JSONObject?, incoming: JSONObject?): JSONObject? {
        if (incoming == null) return keep
        if (!shouldReplace(keep, incoming)) {
            if (keep == null) return null
            // Legacy thin↔thin: take incoming; usable keep: fold identity only.
            val base =
                if (hasUsable(keep)) {
                    val kept = JSONObject(keep.toString())
                    if (incoming.optString("name").trim().isNotEmpty()) {
                        kept.put("name", incoming.optString("name").trim())
                    }
                    if (incoming.has("description")) {
                        kept.put("description", incoming.optString("description"))
                    }
                    if (incoming.optJSONObject("icon") != null) {
                        kept.put("icon", incoming.getJSONObject("icon"))
                    }
                    kept.put(
                        "revision",
                        maxOf(keep.optInt("revision", 0), incoming.optInt("revision", 0)),
                    )
                    kept.put(
                        "updatedAt",
                        maxOf(keep.optLong("updatedAt", 0L), incoming.optLong("updatedAt", 0L)),
                    )
                    kept
                } else {
                    JSONObject(incoming.toString())
                }
            val executeAt =
                when {
                    incoming.optLong("executeRequestedAt", 0L) > 0L ->
                        incoming.optLong("executeRequestedAt")
                    keep.optLong("executeRequestedAt", 0L) > 0L ->
                        keep.optLong("executeRequestedAt")
                    else -> 0L
                }
            if (executeAt > 0L) base.put("executeRequestedAt", executeAt)
            val confirmedAt =
                when {
                    incoming.optLong("confirmedAt", 0L) > 0L -> incoming.optLong("confirmedAt")
                    keep.optLong("confirmedAt", 0L) > 0L -> keep.optLong("confirmedAt")
                    else -> 0L
                }
            if (confirmedAt > 0L) base.put("confirmedAt", confirmedAt)
            return base
        }
        if (keep == null) return incoming
        val next = JSONObject(incoming.toString())
        if (next.optLong("executeRequestedAt", 0L) <= 0L &&
            keep.optLong("executeRequestedAt", 0L) > 0L
        ) {
            next.put("executeRequestedAt", keep.optLong("executeRequestedAt"))
        }
        if (next.optLong("confirmedAt", 0L) <= 0L && keep.optLong("confirmedAt", 0L) > 0L) {
            next.put("confirmedAt", keep.optLong("confirmedAt"))
        }
        return next
    }

    /** Confirmed usable plan still has open (todo/doing) or skip-without-reason rows. */
    fun hasOpenChecklist(plan: JSONObject?): Boolean {
        if (plan == null) return false
        if ((plan.optLong("confirmedAt", 0L)) <= 0L) return false
        if (!hasUsable(plan)) return false
        return finishItemsBlock(plan)
    }

    fun iconRequiredMessage(locale: String): String =
        if (locale == "en") "Still unchecked: Icon." else "还没勾：图标。"

    fun finishItemsReason(workspace: StudioWorkspace): String? {
        if (!workspace.mutatedThisRun) return null
        val plan = parse(workspace.createPlanJson)
        if (StudioVoxelIdentity.isVoxelWorkspace(workspace)) {
            if (iconTick(plan) == "done") return null
            return iconRequiredMessage(workspace.locale)
        }
        if (plan == null) return null
        if (!finishItemsBlock(plan)) return null
        val locale = workspace.locale
        return openItemsMessage(plan, previewPassed(workspace), locale)
            ?: if (locale == "en") {
                "Close every plan item (done or skipped with skipReason) before finish."
            } else {
                "功能项须完成或跳过并写 skipReason，才能 finish。"
            }
    }

    fun appendOpenItemsReceipt(content: String, workspace: StudioWorkspace): String {
        val nag =
            openItemsMessage(
                parse(workspace.createPlanJson),
                previewPassed(workspace),
                workspace.locale,
            )
        return if (nag.isNullOrBlank()) content else "$content\n$nag"
    }

    fun tickPreviewIfReady(workspace: StudioWorkspace) {
        if (!previewPassed(workspace)) return
        val plan = parse(workspace.createPlanJson) ?: return
        workspace.createPlanJson = markPreviewPassed(plan).toString()
    }

    fun applyBrief(plan: JSONObject?, brief: String): JSONObject {
        val lines =
            brief
                .split(Regex("\\n+"))
                .map { it.replace(Regex("^\\s*[-•*]\\s*"), "").trim() }
                .filter { it.length >= 2 }
        val items = JSONArray()
        val labels =
            if (lines.size <= 1) {
                listOfNotNull(lines.firstOrNull()?.takeIf { it.isNotBlank() })
            } else {
                lines.drop(1)
            }
        for ((index, label) in labels.take(8).withIndex()) {
            if (label.isBlank()) continue
            items.put(
                JSONObject()
                    .put("id", "i${index + 1}")
                    .put("label", label.take(80))
                    .put("status", "todo"),
            )
        }
        val next = JSONObject()
        val prevRev = plan?.optInt("revision", 0) ?: 0
        next.put("goal", (lines.firstOrNull() ?: "").take(80))
        next.put("items", items)
        next.put("revision", prevRev + 1)
        next.put("updatedAt", System.currentTimeMillis())
        next.put("previewStatus", "todo")
        val sealed = isSealed(plan)
        val prevLabels = itemLabels(plan)
        val nextLabels = labels.take(8).filter { it.isNotBlank() }
        val labelsChanged = sealed && prevLabels != nextLabels
        next.put("edition", if (labelsChanged) edition(plan) + 1 else edition(plan))
        if (sealed && !labelsChanged) {
            next.put("editionSealedAt", plan!!.optLong("editionSealedAt"))
        }
        copyIdentity(plan, next)
        return next
    }

    fun sameIdentityNoop(prev: JSONObject?, name: String, iconId: String, itemsChanged: Boolean): Boolean {
        if (prev == null || itemsChanged) return false
        val prevName = prev.optString("name").trim()
        val prevIcon = prev.optJSONObject("icon")?.optString("id").orEmpty()
        val nameSame = name.isEmpty() || name == prevName
        val iconSame = iconId.isEmpty() || iconId == prevIcon
        return nameSame && iconSame && name.isNotEmpty() == prevName.isNotEmpty()
    }

    private fun itemLabels(plan: JSONObject?): List<String> {
        val items = plan?.optJSONArray("items") ?: return emptyList()
        return (0 until items.length()).mapNotNull { i ->
            items.optJSONObject(i)?.optString("label")?.trim()?.takeIf { it.isNotEmpty() }
        }
    }

    private fun copyIdentity(plan: JSONObject?, next: JSONObject) {
        val name = plan?.optString("name").orEmpty().trim()
        if (name.isNotEmpty()) next.put("name", name)
        val desc = plan?.optString("description").orEmpty().trim()
        if (desc.isNotEmpty()) next.put("description", desc)
        val icon = plan?.optJSONObject("icon")
        if (icon != null) next.put("icon", icon)
        val confirmedAt = plan?.optLong("confirmedAt", 0L) ?: 0L
        if (confirmedAt > 0L) next.put("confirmedAt", confirmedAt)
        val executeRequestedAt = plan?.optLong("executeRequestedAt", 0L) ?: 0L
        if (executeRequestedAt > 0L) next.put("executeRequestedAt", executeRequestedAt)
        val iconStatus = plan?.optString("iconStatus").orEmpty()
        if (iconStatus.isNotEmpty()) next.put("iconStatus", iconStatus)
    }
}
