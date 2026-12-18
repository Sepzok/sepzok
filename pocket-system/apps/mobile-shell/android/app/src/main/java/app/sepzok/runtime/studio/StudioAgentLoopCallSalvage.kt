package app.sepzok.runtime.studio

internal object StudioAgentLoopCallSalvage {
    data class Result(
        val calls: List<StudioToolCallJson>,
        val continueAfterSalvage: Boolean,
        val lastRecoveredWritePaths: List<String>,
    )

    fun apply(
        s: StudioAgentLoopRunState,
        response: StudioLlmResponse,
        calls: List<StudioToolCallJson>,
    ): Result {
        var outCalls = calls
        var continueAfterSalvage = false
        var lastRecoveredWritePaths = emptyList<String>()
            if (!StudioLoopDecide.isSuite(s.workspace.packId)) {
                if (response.finishReason == "length") {
                    val resolved = StudioToolCallParse.resolveLengthTruncate(calls)
                    if (resolved.toolCalls.isNotEmpty()) {
                        s.lengthContinues += 1
                        continueAfterSalvage = true
                        lastRecoveredWritePaths = resolved.recoveredPaths
                        outCalls = resolved.toolCalls
                        s.workspace.pendingPartialWritePaths.addAll(resolved.recoveredPaths)
                        val text =
                            when {
                                resolved.recoveredCount > 0 ->
                                    StudioToolCallParse.recoveredTruncatedWriteStatus(
                                        s.input.locale,
                                        resolved.recoveredPaths,
                                        resolved.intactCount,
                                    )
                                resolved.intactCount > 0 ->
                                    StudioToolCallParse.salvageTruncatedStatus(
                                        s.input.locale,
                                        resolved.intactCount,
                                        response.toolCalls.size.coerceAtLeast(resolved.intactCount),
                                    )
                                else -> StudioToolCallParse.lengthTruncateContinueStatus(s.input.locale)
                            }
                        s.onEvent?.invoke(StudioAgentLoop.JSONObjectEvent("status", text = text, turn = s.turns))
                    }
                } else {
                    val recovered = StudioToolCallParse.recoverWriteFileCalls(calls)
                    if (recovered.recoveredIds.isNotEmpty()) {
                        outCalls = recovered.toolCalls
                        lastRecoveredWritePaths = recovered.recoveredPaths
                        s.workspace.pendingPartialWritePaths.addAll(recovered.recoveredPaths)
                        s.onEvent?.invoke(
                            StudioAgentLoop.JSONObjectEvent(
                                "status",
                                text =
                                    StudioToolCallParse.recoveredTruncatedWriteStatus(
                                        s.input.locale,
                                        recovered.recoveredPaths,
                                        recovered.toolCalls.size - recovered.recoveredIds.size,
                                    ),
                                turn = s.turns,
                            ),
                        )
                    }
                }
            }

        return Result(outCalls, continueAfterSalvage, lastRecoveredWritePaths)
    }
}
