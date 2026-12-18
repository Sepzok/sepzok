package app.sepzok.runtime.studio

import org.json.JSONObject

/** Twin of src/lib/studio/ideaDiscuss.ts write gate and createMakePhase. */
object StudioIdeaDiscuss {
    private val WORKSPACE_HINT_MARKERS =
        arrayOf(
            "【工作区提示】",
            "[Workspace]",
            "【独立网页】",
            "[Skin workspace]",
            "【皮肤工作区】",
            "【场景工作区】",
            "[Scene workspace]",
            "【用户可见语言】",
            "[User-visible language]",
        )

    enum class CreateMakePhase {
        draft,
        ready,
        making,
        built,
    }

    val BLOCKED_TOOLS =
        setOf(
            "write_file",
            "edit_file",
            "delete_file",
            "set_meta",
            "set_icon",
            "check_preview",
        )

    fun shouldBlock(name: String, workspace: StudioWorkspace, path: String? = null): Boolean {
        if (name !in BLOCKED_TOOLS) return false
        if (StudioVoxelIdentity.isVoxelWorkspace(workspace)) return false
        val started = isPlanConfirmed(workspace) || isExecuteRequested(workspace)
        val phase = phase(workspace)
        val block =
            when {
                phase == CreateMakePhase.making -> false
                phase == CreateMakePhase.built && started && hasUsablePlan(workspace) -> false
                (name == "write_file" || name == "edit_file") && StudioPlanFiles.isPlanDoc(path) -> false
                workspace.ideaDiscussActive -> true
                (phase == CreateMakePhase.draft || phase == CreateMakePhase.ready) &&
                    isAppCreatePack(workspace.packId) -> true
                else -> false
            }
        return block
    }

    /**
     * Same four phases as src/lib/studio/createPlan.ts createMakePhase.
     * making = checkable plan + make stamp + still the blank starter.
     */
    fun phase(workspace: StudioWorkspace): CreateMakePhase {
        if (!StudioEmptyStarter.isEmpty(workspace)) return CreateMakePhase.built
        if (!hasUsablePlan(workspace)) return CreateMakePhase.draft
        if (isPlanConfirmed(workspace) || isExecuteRequested(workspace)) {
            return CreateMakePhase.making
        }
        return CreateMakePhase.ready
    }

    fun isAppCreatePack(packId: String): Boolean {
        val id = packId.trim()
        if (id.isEmpty()) return true
        return id == "official.app" || id == "official.page"
    }

    fun isExecuteRequested(workspace: StudioWorkspace): Boolean {
        if (workspace.hostMakeFromPrompt) return true
        val meta = StudioCreatePlan.parse(workspace.createPlanJson)
        if ((meta?.optLong("executeRequestedAt", 0L) ?: 0L) > 0L) return true
        val plan = hydratedPlan(workspace) ?: return false
        return plan.optLong("executeRequestedAt", 0L) > 0L
    }

    /**
     * Host already sent the start-making prompt for this run.
     * Unusable prompts still say to write the plan first and stay closed.
     */
    fun hostMakePrompt(userPrompt: String): Boolean {
        val intent = stripWorkspaceHint(userPrompt)
        if (
            intent.contains("先写 plans/1.md") ||
                intent.contains("任务计划还不能勾")
        ) {
            return false
        }
        return intent.contains("按这份计划开始做")
    }

    private fun stripWorkspaceHint(user: String): String {
        var cut = user
        for (marker in WORKSPACE_HINT_MARKERS) {
            val idx = cut.indexOf(marker)
            if (idx >= 0) cut = cut.substring(0, idx)
        }
        return cut.trim()
    }

    fun isPlanConfirmed(workspace: StudioWorkspace): Boolean {
        val meta = StudioCreatePlan.parse(workspace.createPlanJson)
        if ((meta?.optLong("confirmedAt", 0L) ?: 0L) > 0L) return true
        val plan = hydratedPlan(workspace) ?: return false
        return plan.optLong("confirmedAt", 0L) > 0L
    }

    fun hasUsablePlan(workspace: StudioWorkspace): Boolean {
        val plan = hydratedPlan(workspace) ?: return false
        return hasUsablePlan(plan)
    }

    fun hydratedPlan(workspace: StudioWorkspace): JSONObject? {
        val current = StudioCreatePlan.parse(workspace.createPlanJson)
        val edition = StudioCreatePlan.edition(current ?: JSONObject())
        val body = workspace.file(StudioPlanFiles.runPath(edition)) ?: workspace.file("plans/1.md")
        if (body.isNullOrBlank()) return current
        val parsed = StudioPlanFiles.parseTaskPlan(body, current)
        // A thin plans file must not knock a usable checklist back to draft.
        return StudioCreatePlan.mergePreserved(current, parsed)
    }

    fun hasUsablePlan(plan: JSONObject): Boolean {
        val items = StudioCreatePlan.featureItems(plan)
        val labels = HashSet<String>()
        for (i in 0 until items.length()) {
            val label = items.optJSONObject(i)?.optString("label").orEmpty().trim()
            if (label.isEmpty() || StudioPlanFiles.isBoilerplate(label)) continue
            labels.add(label)
        }
        return labels.size >= 2
    }

    fun shouldBlockAskAfterConfirm(workspace: StudioWorkspace): Boolean {
        return phase(workspace) == CreateMakePhase.making
    }

    fun confirmedAskBlockMessage(locale: String): String =
        if (locale == "en") {
            "The user already sent a making request. Write app files now (index.html). Do not ask whether to start. If they want to change the main path, call ask_user(purpose=choice) with then [\"studio.app.modify\",\"studio.ask.dismiss\"]."
        } else {
            "用户已经发出需求。立刻写应用文件（index.html），不要再问要不要开始。若要换主路径，调用 ask_user(purpose=choice)，then: [\"studio.app.modify\",\"studio.ask.dismiss\"]。"
        }

    /**
     * Unconfirmed usable plan: none — host countdown owns start.
     * Confirmed empty starter: only studio.app.modify.
     * plan/feedback asks do not stand in for those buttons.
     */
    fun hostAskBlocked(
        purpose: String,
        optionActions: List<String>,
        waitingUnconfirmed: Boolean,
        confirmedEmpty: Boolean,
    ): Boolean {
        if (!waitingUnconfirmed && !confirmedEmpty) return false
        if (purpose == "plan" || purpose == "feedback") return true
        // Host auto-start countdown is the confirm path; start-make chips block it.
        if (waitingUnconfirmed) return true
        return !optionActions.contains("studio.app.modify")
    }

    fun shouldBlockAskWhileWaiting(workspace: StudioWorkspace): Boolean {
        if (isPlanConfirmed(workspace) || isExecuteRequested(workspace)) return false
        return StudioEmptyStarter.unconfirmedPlanFinishGate(workspace) != null &&
            hasUsablePlan(workspace)
    }

    fun unconfirmedAskBlockMessage(locale: String): String =
        if (locale == "en") {
            "The plan is on the card. Revise one item with update_create_plan, then stop. The host countdown starts making — do not ask_user whether to start."
        } else {
            "计划已写在卡片上。改某一条用 update_create_plan 后停。宿主会倒计时后开始做，不要 ask_user 问要不要开始。"
        }

    fun suggestIdeaBlockedByPlanMessage(locale: String): String =
        if (locale == "en") {
            "A plan already exists. Change the existing idea, plan, and files (update_create_plan / edit_file). Do not suggest_idea."
        } else {
            "已经有计划。请改现有点子、计划和文件（update_create_plan / edit_file）。不要 suggest_idea。"
        }

    /** Plan is usable and waits for the host start: a held write is not a failure. */
    fun writeHeldMessage(locale: String): String =
        if (locale == "en") {
            "The plan is on the card and waits for the user to start. This write was held, not applied. End this turn now; the host starts making from the plan, then you write app files."
        } else {
            "计划已在卡片上，等用户开始。这次写入已暂缓，没有生效。本轮到此结束，宿主开始做之后再写应用文件。"
        }

    fun blockMessage(locale: String): String =
        if (locale == "en") {
            "Empty app: write plans/1.md (or call update_create_plan with at least two checkable steps). Do not write app files. When the plan is usable, stop — the host countdown starts making. Do not ask_user whether to start. adopt_idea does not replace a making request."
        } else {
            "空应用先写 plans/1.md（或 update_create_plan，至少两条能勾的步骤）。不要写应用文件。计划可勾后停下，由宿主倒计时开始做。不要 ask_user 问要不要开始。adopt_idea 不能代替用户发出要做的需求。"
        }

    fun identityBlockMessage(locale: String): String =
        if (locale == "en") {
            "App name, description, and icon belong on the plan. Call update_create_plan. Do not use set_meta or set_icon for them."
        } else {
            "应用名称、简介和图标写在计划上。请用 update_create_plan，不要用 set_meta 或 set_icon 改这些。"
        }
}
