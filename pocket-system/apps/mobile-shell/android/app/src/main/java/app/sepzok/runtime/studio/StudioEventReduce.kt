package app.sepzok.runtime.studio

import org.json.JSONObject

/**
 * Chip tap (`chipId: resume`) or typed text that exactly equals an option
 * label. No fuzzy / intent match — free prose stays a normal resume.
 */
object StudioEventReduce {
    data class Result(
        val createPlanJson: String? = null,
        val pendingAskCleared: Boolean = false,
        val loop: String? = null,
        val hint: String? = null,
    )

    fun hostActionForAskChip(
        chipId: String?,
        answer: String,
        options: List<String>?,
        optionActions: List<String>?,
    ): String? {
        if (chipId != null && chipId != "resume") return null
        if (options.isNullOrEmpty() || optionActions.isNullOrEmpty()) return null
        val idx = options.indexOf(answer)
        if (idx < 0 || idx >= optionActions.size) return null
        val next = optionActions[idx]
        if (next.isBlank() || !StudioEventCatalog.isHostEmittable(next)) return null
        return next
    }

    fun reduce(
        action: String,
        from: String,
        createPlanJson: String?,
        at: Long = System.currentTimeMillis(),
    ): Result {
        if (!StudioEventCatalog.exists(action)) {
            throw IllegalArgumentException("Unknown studio action: $action")
        }
        if (!StudioEventCatalog.canEmit(action, from)) {
            throw IllegalArgumentException("Action $action cannot be emitted by $from")
        }
        return when (action) {
            "studio.ask" -> Result(loop = "pause")
            "studio.ask.dismiss" -> Result(pendingAskCleared = true, loop = "resume")
            "studio.app.make" -> {
                val plan = StudioCreatePlan.parse(createPlanJson) ?: JSONObject()
                // Match web confirmCreatePlanOnApp: only seal when the plan is usable.
                if (
                    StudioIdeaDiscuss.hasUsablePlan(plan) &&
                        plan.optLong("confirmedAt", 0L) <= 0L
                ) {
                    plan.put("confirmedAt", at)
                }
                Result(
                    createPlanJson = plan.toString(),
                    pendingAskCleared = true,
                    loop = "continue",
                    hint = "make",
                )
            }
            "studio.app.modify" -> {
                val plan = StudioCreatePlan.parse(createPlanJson)
                val next =
                    if (
                        plan != null &&
                            plan.optLong("executeRequestedAt", 0L) <= 0L &&
                            plan.optLong("confirmedAt", 0L) <= 0L
                    ) {
                        plan.put("executeRequestedAt", at)
                        plan.toString()
                    } else {
                        createPlanJson
                    }
                Result(
                    createPlanJson = next,
                    pendingAskCleared = true,
                    loop = "continue",
                    hint = "modify",
                )
            }
            "studio.turn.finish" -> Result(pendingAskCleared = true, loop = "finish")
            "studio.plan.write",
            "studio.plan.revise",
            "studio.idea.adopt",
            -> Result()
            "studio.run.continue" -> Result(loop = "continue")
            else -> Result()
        }
    }

    fun emitModelAsk() {
        reduce("studio.ask", "model", null)
    }

    fun emitModelPlan(hadUsable: Boolean, createPlanJson: String?) {
        if (!StudioCreatePlan.hasUsable(StudioCreatePlan.parse(createPlanJson))) return
        reduce(StudioEventCatalog.planGateAction(hadUsable), "model", createPlanJson)
    }
}
