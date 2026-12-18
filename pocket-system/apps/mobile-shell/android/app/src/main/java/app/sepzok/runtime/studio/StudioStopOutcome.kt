package app.sepzok.runtime.studio

/**
 * Loop stops (repeated error / empty write) align with
 * `src/lib/agent/kernel/stopOutcome.ts`: edited + finish gates pass → finished.
 */
object StudioStopOutcome {
    data class Outcome(
        val endReason: String,
        val summary: String,
    )

    fun resolve(
        workspace: StudioWorkspace,
        stopText: String,
        locale: String,
    ): Outcome {
        if (workspace.mutatedThisRun && StudioLoopDecide.finishReady(workspace)) {
            val summary =
                if (StudioToolCopy.isEn(locale)) {
                    "The app passed checks; repeated failures stopped further edits this turn."
                } else {
                    "应用已通过检查，后续步骤重复失败，已停止继续修改。"
                }
            return Outcome("finished", summary)
        }
        return Outcome("incomplete", stopText)
    }

    fun apply(
        workspace: StudioWorkspace,
        outcome: Outcome,
    ) {
        if (outcome.endReason == "finished" && workspace.mutatedThisRun) {
            val plan = StudioCreatePlan.parse(workspace.createPlanJson)
            if (plan != null) {
                val sealed = StudioCreatePlan.seal(plan)
                workspace.createPlanJson = sealed.toString()
                StudioPlanFiles.persistTaskPlan(workspace, sealed)
            }
        }
        workspace.finished = true
        workspace.finishSummary = outcome.summary
    }
}