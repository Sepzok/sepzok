package app.sepzok.runtime.studio

import org.json.JSONObject

/**
 * Portable Studio tool-loop control flow (effort cap, context trim, abort,
 * finish / ask_user). Production Android uses this from [StudioAgentCore].
 */
internal object StudioAgentLoopRun {
    fun run(
        input: StudioLoopInput,
        llm: StudioLlmClient,
        tools: StudioToolExecutor,
        aborted: () -> Boolean = { false },
        onEvent: ((StudioAgentLoop.JSONObjectEvent) -> Unit)? = null,
        onHeapSample: (
            (
                gate: String,
                messages: List<StudioLlmMessage>,
                rawFileCalls: List<StudioToolCallJson>?,
            ) -> Unit
        )? = null,
        trace: StudioAgentEventSink? = null,
        jobs: StudioAgentJobs? = null,
        pullLiveInjects: (() -> List<String>)? = null,
    ): StudioLoopResult {
        val workspace =
            StudioWorkspace(
                files = input.files,
                entry = input.entry,
                name = input.name,
                description = input.description,
                tools = input.tools,
                maxCheckPreview = input.limits.maxCheckPreview,
                requirePreview = input.requirePreview,
                requireTests = input.requireTests,
                workspaceTag = input.workspaceTag,
                createIdeaHintJson = input.createIdeaHintJson,
                locale = input.locale,
                packId = input.packId,
                maxRunTests = input.limits.maxRunTests,
            )
        workspace.cloudApiBase = input.cloudApiBase
        workspace.taskBrief = input.taskBrief
        workspace.createPlanJson = input.createPlanJson
        workspace.iconJson = input.iconJson
        workspace.recordDeclaration = input.recordDeclaration
        workspace.recordContractVersion = input.recordContractVersion
        workspace.requestedCapabilitiesJson = input.requestedCapabilitiesJson
        workspace.quickActionsJson = input.quickActionsJson
        workspace.packageKey = input.packageKey
        workspace.packageVersion = input.packageVersion
        workspace.bindingEnvId = input.bindingEnvId
        workspace.portsJson = input.portsJson
        workspace.appSpecJson = input.appSpecJson
        workspace.ideaDiscussActive = input.ideaDiscussActive
        workspace.hostMakeFromPrompt = StudioIdeaDiscuss.hostMakePrompt(input.userPrompt)
        workspace.lastUserPrompt = input.userPrompt
        workspace.workingSet.backend = input.fileBackend
        if (StudioVoxelIdentity.isVoxelWorkspace(workspace)) {
            StudioEmptyStarter.dropPrefabOverlay(workspace)
        }
        // Native start sends a path index, not file bodies. Emptiness has to
        // see the disk backend; an empty hot map is not an already-built app.
        workspace.startedUsable = !StudioEmptyStarter.isEmpty(workspace)
        val messages = ArrayList<StudioLlmMessage>()
        messages.add(StudioLlmMessage("system", input.systemPrompt))
        messages.addAll(input.history)
        messages.add(
            StudioLlmMessage("user", input.userPrompt, images = input.userImages),
        )
        var turns = 0
        var endReason = "finished"
        var assistantSummary = ""
        var lastEmittedLiveAsk = ""
        val toolCallsSeen = ArrayList<StudioToolCallJson>()
        val maxTurns = input.limits.maxTurns
        var lengthContinues = 0
        var finishNudged = false
        var pageRetried = false
        var emptyWriteStreak = 0
        var stopEmptyWrite = false
        val errorRepeat = StudioErrorRepeat.State()
        var stopErrorRepeat = false
        val compactState = StudioAgentCompact.CompactState()
        onHeapSample?.invoke("run_start", messages, null)
        trace?.append("run_start", JSONObject().put("workspaceTag", input.workspaceTag))


        val loopState =
            StudioAgentLoopRunState(
                input = input,
                llm = llm,
                tools = tools,
                aborted = aborted,
                onEvent = onEvent,
                onHeapSample = onHeapSample,
                trace = trace,
                jobs = jobs,
                pullLiveInjects = pullLiveInjects,
                workspace = workspace,
                messages = messages,
                turns = turns,
                endReason = endReason,
                assistantSummary = assistantSummary,
                lastEmittedLiveAsk = lastEmittedLiveAsk,
                toolCallsSeen = toolCallsSeen,
                maxTurns = maxTurns,
                lengthContinues = lengthContinues,
                finishNudged = finishNudged,
                pageRetried = pageRetried,
                emptyWriteStreak = emptyWriteStreak,
                stopEmptyWrite = stopEmptyWrite,
                errorRepeat = errorRepeat,
                stopErrorRepeat = stopErrorRepeat,
                compactState = compactState,
            )
        StudioAgentLoopWhile.run(loopState)
        turns = loopState.turns
        endReason = loopState.endReason
        assistantSummary = loopState.assistantSummary
        lastEmittedLiveAsk = loopState.lastEmittedLiveAsk
        lengthContinues = loopState.lengthContinues
        finishNudged = loopState.finishNudged
        pageRetried = loopState.pageRetried
        emptyWriteStreak = loopState.emptyWriteStreak
        stopEmptyWrite = loopState.stopEmptyWrite
        stopErrorRepeat = loopState.stopErrorRepeat
        jobs?.cancelAll()
        return StudioLoopResult(
            endReason = endReason,
            turns = turns,
            assistantSummary = assistantSummary,
            files = HashMap(workspace.files),
            messages = messages,
            toolCallsSeen = toolCallsSeen,
            awaitingQuestion = workspace.awaitingQuestion,
            awaitingOptions = workspace.awaitingOptions,
            awaitingPurpose = workspace.awaitingPurpose,
            awaitingOptionActions = workspace.awaitingOptionActions,
            finishNextSteps = workspace.finishNextSteps,
        )
    }
}
