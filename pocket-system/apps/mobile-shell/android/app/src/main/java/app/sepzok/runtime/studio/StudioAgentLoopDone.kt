package app.sepzok.runtime.studio

internal fun finishLoopByStop(s: StudioAgentLoopRunState, stopText: String) {
    val outcome = StudioStopOutcome.resolve(s.workspace, stopText, s.input.locale)
    StudioStopOutcome.apply(s.workspace, outcome)
    s.endReason = outcome.endReason
    s.assistantSummary = outcome.summary
    if (outcome.endReason != "finished") {
        s.onEvent?.invoke(
            StudioAgentLoop.JSONObjectEvent("status", text = stopText, turn = s.turns),
        )
    }
    emitDoneEvent(s, outcome.summary)
}

internal fun emitDoneEvent(s: StudioAgentLoopRunState, text: String) {
    s.onEvent?.invoke(doneLoopEvent(s, text))
}

internal fun doneLoopEvent(
    s: StudioAgentLoopRunState,
    text: String,
): StudioAgentLoop.JSONObjectEvent =
    StudioAgentLoop.JSONObjectEvent(
        type = "done",
        text = text,
        nextSteps = if (s.endReason == "finished") s.workspace.finishNextSteps else null,
    )