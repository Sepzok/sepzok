package app.sepzok.runtime.studio

import org.json.JSONObject


internal object StudioAgentLoopWhile {
    fun run(s: StudioAgentLoopRunState) {
        while (s.maxTurns == null || s.turns < s.maxTurns) {
            if (s.aborted()) {
                s.jobs?.cancelAll()
                s.trace?.append("abort")
                throw StudioAgentAbortException()
            }
            val finishedJobs = s.jobs?.awaitCompleted().orEmpty()
            if (s.aborted()) {
                s.jobs?.cancelAll()
                s.trace?.append("abort")
                throw StudioAgentAbortException()
            }
            if (finishedJobs.isNotEmpty()) {
                for (job in finishedJobs) {
                    s.trace?.append(
                        "job_done",
                        JSONObject()
                            .put("id", job.id)
                            .put("name", job.name)
                            .put("isError", job.isError),
                    )
                    s.onEvent?.invoke(
                        StudioAgentLoop.JSONObjectEvent(
                            "tool_end",
                            toolName = job.name,
                            toolResult = job.content,
                            isError = job.isError,
                            previewCheckOk =
                                if (job.name == "check_preview") s.workspace.lastPreviewCheckOk else null,
                        ),
                    )
                    if (StudioErrorRepeat.note(s.errorRepeat, job.name, job.isError, job.content)) {
                        s.stopErrorRepeat = true
                    }
                }
                s.messages.add(
                    run {
                        val rawImages = finishedJobs.flatMap { it.images }
                        val omitted =
                            StudioVision.omitToolImages(
                                StudioAgentJobs.formatDone(finishedJobs),
                                rawImages,
                                s.input.canReadImages,
                                s.input.locale,
                            )
                        StudioLlmMessage(
                            "user",
                            omitted.first,
                            images = omitted.second,
                        )
                    },
                )
            }
            if (s.stopErrorRepeat) {
                s.turns += 1
                val text = StudioErrorRepeat.message(s.input.locale, s.errorRepeat.stop)
                finishLoopByStop(s, text)
                break
            }
            val liveInjects = s.pullLiveInjects?.invoke().orEmpty()
            if (liveInjects.isNotEmpty()) {
                for (text in liveInjects) {
                    s.trace?.append("live_inject", JSONObject().put("kind", "supplement"))
                    s.messages.add(StudioLlmMessage("user", StudioAgentLoop.formatLiveInject(text)))
                }
            }
            s.turns += 1
            s.onEvent?.invoke(StudioAgentLoop.JSONObjectEvent("turn", turn = s.turns))
            val compactOutcome =
                StudioAgentCompact.applyBudget(
                    s.messages,
                    s.input.limits.contextCharBudget,
                    s.input.userPrompt,
                    s.workspace,
                    s.compactState,
                    s.assistantSummary,
                    s.input.shortCtx,
                )
            if (compactOutcome == StudioAgentCompact.CompactOutcome.EffortCap) {
                s.endReason = "effort_cap"
                s.workspace.finished = true
                s.workspace.finishSummary = s.assistantSummary.ifEmpty { "这轮额度用完了" }
                emitDoneEvent(s, s.workspace.finishSummary)
                break
            }
            s.onHeapSample?.invoke("before_llm", s.messages, null)
            StudioVision.applyHint(s.messages, s.input.canReadImages, s.input.locale)
            s.trace?.appendRequest(s.messages, s.turns)
            val finishReadyNow = StudioLoopDecide.finishReady(s.workspace)
            val constrainFinish =
                s.finishNudged &&
                    finishReadyNow &&
                    s.input.tools.contains("finish") &&
                    !StudioCreatePlan.finishItemsBlock(
                        StudioCreatePlan.parse(s.workspace.createPlanJson),
                    )
            val previewReady =
                s.workspace.lastPreviewCheckOk || s.workspace.lastPreviewUnsupported
            val disclosed =
                if (s.input.shortCtx?.discloseToolsByTurn == true) {
                    StudioMinicpmShortCtx.discloseTools(previewReady).toSet()
                        .intersect(s.input.tools)
                } else {
                    s.input.tools
                }
            val requestTools =
                if (constrainFinish) setOf("finish") else disclosed
            val disclosePrompt =
                if (s.input.shortCtx?.discloseToolsByTurn == true) {
                    StudioMinicpmShortCtx.disclosePrompt(requestTools)
                } else {
                    ""
                }
            val llmMessages =
                if (disclosePrompt.isNotEmpty()) {
                    val copy = ArrayList(s.messages)
                    val lastUser = copy.indexOfLast { it.role == "user" }
                    if (lastUser >= 0) {
                        val cur = copy[lastUser]
                        val body = cur.content.orEmpty()
                        if (!body.contains(disclosePrompt)) {
                            copy[lastUser] =
                                cur.copy(
                                    content =
                                        if (body.isBlank()) disclosePrompt else "$body\n$disclosePrompt",
                                )
                        }
                    }
                    copy
                } else {
                    s.messages
                }
            val response =
                try {
                    StudioAgentLoop.chatWithTransientRetry(
                        llm = s.llm,
                        messages = llmMessages,
                        tools = requestTools,
                        enableThinking = s.input.limits.enableThinking,
                        toolChoice = if (constrainFinish) "required" else "auto",
                        locale = s.input.locale,
                        turn = s.turns,
                        aborted = s.aborted,
                        onEvent = s.onEvent,
                    )
                } catch (e: StudioAgentAbortException) {
                    throw e
                } catch (e: Throwable) {
                    if (StudioFileToolShape.isSessionExpired(e.message)) {
                        val loginText = StudioFileToolShape.sessionExpiredUserText(s.input.locale)
                        s.endReason = "incomplete"
                        s.workspace.finished = true
                        s.workspace.finishSummary = loginText
                        s.assistantSummary = loginText
                        s.onEvent?.invoke(StudioAgentLoop.JSONObjectEvent("error", text = loginText, turn = s.turns))
                        s.onEvent?.invoke(StudioAgentLoop.JSONObjectEvent("status", text = loginText, turn = s.turns))
                        emitDoneEvent(s, loginText)
                        break
                    }
                    if (StudioLlmTransient.isTransient(e)) {
                        val text = StudioLlmTransient.networkUserText(s.input.locale)
                        s.endReason = "incomplete"
                        s.workspace.finished = true
                        s.workspace.finishSummary = text
                        s.assistantSummary = text
                        s.onEvent?.invoke(StudioAgentLoop.JSONObjectEvent("error", text = text, turn = s.turns))
                        s.onEvent?.invoke(StudioAgentLoop.JSONObjectEvent("status", text = text, turn = s.turns))
                        emitDoneEvent(s, text)
                        break
                    }
                    throw e
                }
            s.trace?.append(
                "llm_response",
                JSONObject()
                    .put("turn", s.turns)
                    .put("finishReason", response.finishReason)
                    .put("toolCount", response.toolCalls.size),
            )
            if (response.thinking.isNotBlank()) {
                s.onEvent?.invoke(
                    StudioAgentLoop.JSONObjectEvent("thinking", text = response.thinking.trim(), turn = s.turns),
                )
            }
            if (response.content.isNotBlank()) {
                s.assistantSummary = response.content.trim()
                s.onEvent?.invoke(
                    StudioAgentLoop.JSONObjectEvent("text", text = s.assistantSummary, turn = s.turns),
                )
            }
            var continueAfterSalvage = false
            var lastRecoveredWritePaths = emptyList<String>()
            s.workspace.pendingPartialWritePaths.clear()
            var calls =
                if (StudioLoopDecide.isSuite(s.workspace.packId) && !s.workspace.ideaDiscussActive) {
                    emptyList()
                } else {
                    response.toolCalls.map { it.copy(name = StudioAgentTools.canonicalName(it.name)) }
                }
            run {
                val salvaged = StudioAgentLoopCallSalvage.apply(s, response, calls)
                calls = salvaged.calls
                continueAfterSalvage = salvaged.continueAfterSalvage
                lastRecoveredWritePaths = salvaged.lastRecoveredWritePaths
            }
            if (calls.isEmpty()) {
                if (StudioLoopDecide.isSuite(s.workspace.packId) && !s.workspace.ideaDiscussActive) {
                    val salvaged =
                        StudioMinicpmSalvage.apply(response.content, s.workspace)
                    if (salvaged != null) {
                        s.workspace.mutatedThisRun = true
                        val files = salvaged.associateWith { s.workspace.file(it).orEmpty() }
                        s.onEvent?.invoke(
                            StudioAgentLoop.JSONObjectEvent(
                                "status",
                                text =
                                    if (s.input.locale == "en") {
                                        "Took files from the chat: ${salvaged.joinToString(", ")}."
                                    } else {
                                        "已从对话收下：${salvaged.joinToString("、")}。"
                                    },
                                turn = s.turns,
                            ),
                        )
                        s.onEvent?.invoke(
                            StudioAgentLoop.JSONObjectEvent(
                                "tool_end",
                                toolName = "write_file",
                                toolArgs = """{"path":"${salvaged.joinToString(", ")}"}""",
                                toolResult =
                                    if (s.input.locale == "en") {
                                        "Took from chat: ${salvaged.joinToString(", ")}"
                                    } else {
                                        "已从对话收下：${salvaged.joinToString("、")}"
                                    },
                                turn = s.turns,
                                files = files,
                                dirtyPaths = salvaged,
                                entry = s.workspace.entry,
                                name = s.workspace.name,
                                icon = s.workspace.iconJson,
                                recordDeclaration = s.workspace.recordDeclaration,
                            recordContractVersion = s.workspace.recordContractVersion,
                            requestedCapabilities = s.workspace.requestedCapabilitiesJson,
                                appSpec = s.workspace.appSpecJson,
                            ),
                        )
                    }
                    if (response.content.isNotBlank()) {
                        s.messages.add(StudioAgentLoop.assistantMessage(response, response.content))
                    }
                    val emptyStarter = StudioEmptyStarter.isEmpty(s.workspace)
                    val afterSalvage =
                        StudioLoopDecide.decideSuiteChatAfterReply(
                            locale = s.input.locale,
                            salvaged = salvaged != null,
                            emptyStarter = emptyStarter,
                            truncated = response.finishReason == "length",
                            lengthContinues = s.lengthContinues,
                        )
                    when (afterSalvage) {
                        is StudioLoopDecide.Decision.PreviewAndFinish -> {
                            try {
                                s.tools.execute("check_preview", "{}", s.workspace)
                            } catch (_: Throwable) {
                                // Host still shows the landed files; user sends the next turn.
                            }
                            s.endReason = "finished"
                            s.workspace.finished = true
                            s.workspace.finishSummary =
                                if (s.input.locale == "en") "The page is ready." else "页面已更新。"
                            s.onEvent?.invoke(
                                doneLoopEvent(s, s.workspace.finishSummary),
                            )
                            break
                        }
                        is StudioLoopDecide.Decision.LengthContinue -> {
                            s.lengthContinues += 1
                            s.messages.add(StudioLlmMessage("user", afterSalvage.hint))
                            continue
                        }
                        else -> {
                            s.endReason = "incomplete"
                            s.workspace.finished = true
                            s.workspace.finishSummary =
                                StudioLoopDecide.suiteChatIncompleteSummary(
                                    s.input.locale,
                                    emptyStarter,
                                )
                            s.onEvent?.invoke(
                                doneLoopEvent(s, s.workspace.finishSummary),
                            )
                            break
                        }
                    }
                }
                val decision =
                    StudioLoopDecide.decideNoToolCalls(
                        StudioLoopDecide.NoToolCallsInput(
                            locale = s.input.locale,
                            workspaceTag = s.workspace.workspaceTag,
                            mutated = s.workspace.mutatedThisRun,
                            hasFiles = s.workspace.hasAnyFiles(),
                            hasAssistantText = s.assistantSummary.isNotEmpty(),
                            assistantText = response.content.ifBlank { s.assistantSummary },
                            finishReason = response.finishReason,
                            lengthContinues = s.lengthContinues,
                            finishNudged = s.finishNudged,
                            retryNoToolTextOnce = s.input.retryNoToolTextOnce,
                            pageRetried = s.pageRetried,
                            awaiting = s.workspace.awaitingQuestion != null,
                            finished = s.workspace.finished,
                            previewOk =
                                s.workspace.lastPreviewCheckOk || s.workspace.lastPreviewUnsupported,
                            finishReady = StudioLoopDecide.finishReady(s.workspace),
                            skipNudge = s.input.skipEndCheck,
                            packId = s.workspace.packId,
                            emptyVoxelIsland = StudioVoxelIdentity.finishGate(s.workspace) != null,
                        ),
                    )
                when (decision) {
                    is StudioLoopDecide.Decision.LengthContinue -> {
                        s.lengthContinues += 1
                        s.messages.add(
                            StudioAgentLoop.assistantMessage(
                                response,
                                response.content.ifBlank { s.assistantSummary },
                            ),
                        )
                        s.messages.add(StudioLlmMessage("user", decision.hint))
                        continue
                    }
                    is StudioLoopDecide.Decision.PageRetry -> {
                        s.pageRetried = true
                        if (response.content.isNotBlank()) {
                            s.messages.add(StudioAgentLoop.assistantMessage(response, response.content))
                        }
                        s.messages.add(StudioLlmMessage("user", decision.hint))
                        continue
                    }
                    is StudioLoopDecide.Decision.NudgeFinish,
                    is StudioLoopDecide.Decision.ForceFinish,
                    -> {
                        s.finishNudged = true
                        if (response.content.isNotBlank()) {
                            s.messages.add(StudioAgentLoop.assistantMessage(response, response.content))
                        }
                        val hint =
                            when (decision) {
                                is StudioLoopDecide.Decision.NudgeFinish -> decision.hint
                                is StudioLoopDecide.Decision.ForceFinish -> decision.hint
                                else -> ""
                            }
                        s.messages.add(StudioLlmMessage("user", hint))
                        continue
                    }
                    is StudioLoopDecide.Decision.AwaitingUser -> {
                        s.workspace.awaitingQuestion = decision.question
                        s.endReason = "awaiting_user"
                        s.assistantSummary = decision.question
                        s.onEvent?.invoke(
                            StudioAgentLoop.JSONObjectEvent(
                                "needs_input",
                                text = decision.question,
                                question = decision.question,
                            ),
                        )
                        break
                    }
                    is StudioLoopDecide.Decision.Done -> {
                        s.endReason = decision.endReason
                        s.workspace.finished = true
                        s.workspace.finishSummary =
                            when (decision.summaryKind) {
                                "incomplete" -> s.assistantSummary.ifEmpty { "这轮尚未完成" }
                                "effort_cap" -> s.assistantSummary.ifEmpty { "这轮额度用完了" }
                                "replied" -> s.assistantSummary.ifEmpty { "已回复" }
                                else -> s.assistantSummary.ifEmpty { "已回复" }
                            }
                        emitDoneEvent(s, s.workspace.finishSummary)
                        break
                    }
                    is StudioLoopDecide.Decision.ErrorKind -> {
                        throw IllegalStateException(
                            when (decision.kind) {
                                "no_answer_no_files" -> "没有回答，也没有文件"
                                "page_need_tool" -> "单页这一轮必须调用工具"
                                else -> "没有回答，也没有改文件"
                            },
                        )
                    }
                    StudioLoopDecide.Decision.Continue -> continue
                    StudioLoopDecide.Decision.PreviewAndFinish,
                    StudioLoopDecide.Decision.DoneIncomplete,
                    -> continue
                }
            }
            if (!StudioAgentLoop.assertToolCallShape(calls)) {
                throw IllegalStateException("tool_call JSON 形态无效")
            }
            s.toolCallsSeen.addAll(calls)
            s.messages.add(
                StudioAgentLoop.assistantMessage(
                    response,
                    response.content.ifBlank { null },
                    calls,
                ),
            )
            val planned =
                calls.mapIndexed { index, call ->
                    ToolSchedule.PlannedCall(call.name, call.arguments, index)
                }
            val groups =
                ToolSchedule.planToolGroups(
                    planned,
                    s.input.workspaceTag,
                    s.input.maxParallelToolCalls,
                )
            var planTouchedThisTurn = false
            for (group in groups) {
                val groupCalls = group.map { calls[it.index] }
                for (call in groupCalls) {
                    if (s.aborted()) {
                        s.trace?.append("abort")
                        throw StudioAgentAbortException()
                    }
                    val slimArgs = StudioAgentTools.slimFileToolArguments(call.name, call.arguments)
                    s.onEvent?.invoke(
                        StudioAgentLoop.JSONObjectEvent(
                            "tool_start",
                            toolName = call.name,
                            toolArgs = slimArgs,
                            turn = s.turns,
                        ),
                    )
                    s.trace?.append(
                        "tool_call",
                        JSONObject()
                            .put("name", call.name)
                            .put("args", StudioAgentEventLog.slimToolArgs(call.name, call.arguments)),
                    )
                }
                val groupResults = ArrayList<Pair<StudioToolResult, StudioAgentTools.DirtyPatch>>()
                for (call in groupCalls) {
                    if (s.aborted()) {
                        s.trace?.append("abort")
                        throw StudioAgentAbortException()
                    }
                    val previewReadyNow =
                        s.workspace.lastPreviewCheckOk || s.workspace.lastPreviewUnsupported
                    val result =
                        if (s.input.shortCtx?.discloseToolsByTurn == true &&
                            !StudioMinicpmShortCtx.isDisclosed(call.name, previewReadyNow)
                        ) {
                            StudioToolResult(
                                StudioMinicpmShortCtx.discloseBlockedReceipt(call.name),
                                isError = true,
                            )
                        } else if (call.name !in s.input.tools) {
                            StudioToolResult(
                                StudioUnknownTool.message(call.name, s.input.tools, s.input.locale),
                                isError = true,
                            )
                        } else if (s.jobs != null && StudioAgentJobs.isBackground(call.name)) {
                            val started =
                                s.jobs.tryStart(call.name) {
                                    s.tools.execute(call.name, call.arguments, s.workspace)
                                }
                            if (started.ok) {
                                s.trace?.append(
                                    "job_start",
                                    JSONObject().put("id", started.id).put("name", call.name),
                                )
                                StudioToolResult(started.content)
                            } else {
                                StudioToolResult(started.content, isError = true)
                            }
                        } else {
                            s.tools.execute(call.name, call.arguments, s.workspace)
                        }
                    val dirty =
                        if (result.isError) {
                            s.workspace.workingSet.takeDirty()
                            StudioAgentTools.DirtyPatch()
                        } else {
                            s.workspace.workingSet.takeDirty()
                        }
                    groupResults.add(result to dirty)
                }
                for (i in groupCalls.indices) {
                    val call = groupCalls[i]
                    val (result, dirty) = groupResults[i]
                    if (call.name == "write_file" || call.name == "edit_file") {
                        if (result.isError) {
                            val kind = StudioFileToolShape.emptyWriteStreakKind(call.name, call.arguments)
                            s.emptyWriteStreak =
                                if (kind != null) {
                                    s.emptyWriteStreak + 1
                                } else {
                                    0
                                }
                        } else {
                            s.emptyWriteStreak = 0
                        }
                        if (s.emptyWriteStreak >= StudioFileToolShape.EMPTY_WRITE_STREAK_LIMIT) {
                            s.stopEmptyWrite = true
                        }
                        if (call.name == "write_file" && !result.isError) {
                            StudioFileToolShape.applyFirstWriteReveal(
                                s.workspace,
                                StudioAgentTools.workspacePathFromArgs(call.arguments),
                                s.input.userPrompt,
                            )
                        }
                    }
                    val jobStarted =
                        s.jobs != null &&
                            StudioAgentJobs.isBackground(call.name) &&
                            !result.isError
                    if (!jobStarted &&
                        StudioErrorRepeat.note(
                            s.errorRepeat,
                            call.name,
                            result.isError,
                            result.content,
                        )
                    ) {
                        s.stopErrorRepeat = true
                    }
                    val slimArgs =
                        StudioAgentTools.slimFileToolArguments(
                            call.name,
                            call.arguments,
                            result.isError,
                        )
                    s.workspace.evictCold()
                    val toolPathForPlan =
                        StudioAgentTools.workspacePathFromArgs(call.arguments)
                    val emitCreatePlanThisTool =
                        StudioPlanFiles.shouldEmit(call.name, toolPathForPlan) ||
                            s.workspace.emitCreatePlan
                    if (s.workspace.emitCreatePlan) s.workspace.emitCreatePlan = false
                    val heap = StudioHeapPressure.runtimeUsedAndMax()
                    if (StudioHeapPressure.shouldCompact(heap.first, heap.second)) {
                        s.onEvent?.invoke(
                            StudioAgentLoop.JSONObjectEvent(
                                "studio_heap_compact",
                                text = "heap",
                                turn = s.turns,
                            ),
                        )
                    }
                    s.onEvent?.invoke(
                        StudioAgentLoop.JSONObjectEvent(
                            "tool_end",
                            toolName = call.name,
                            toolArgs = slimArgs,
                            toolResult = result.content,
                            isError = result.isError,
                            turn = s.turns,
                            files = dirty.files,
                            dirtyPaths = dirty.files?.keys?.toList(),
                            deletedPaths = dirty.deletedPaths,
                            entry = s.workspace.entry,
                            name = s.workspace.name,
                            icon = s.workspace.iconJson,
                            recordDeclaration = s.workspace.recordDeclaration,
                            recordContractVersion = s.workspace.recordContractVersion,
                            requestedCapabilities = s.workspace.requestedCapabilitiesJson,
                            quickActions = s.workspace.quickActionsJson,
                            emitQuickActions =
                                call.name == "set_meta" &&
                                    !result.isError &&
                                    s.workspace.quickActionsTouched,
                            packageKey = s.workspace.packageKey,
                            packageVersion = s.workspace.packageVersion,
                            ports = s.workspace.portsJson,
                            emitPackageMeta =
                                call.name == "set_meta" &&
                                    !result.isError &&
                                    s.workspace.packageMetaTouched,
                            appSpec = s.workspace.appSpecJson,
                            previewCheckOk =
                                if (call.name == "check_preview") s.workspace.lastPreviewCheckOk else null,
                            taskBrief =
                                if (call.name == "update_task_brief") s.workspace.taskBrief else null,
                            createPlan =
                                if (emitCreatePlanThisTool) {
                                    s.workspace.createPlanJson
                                } else {
                                    null
                                },
                        ),
                    )
                    if (call.name == "set_meta") {
                        s.workspace.quickActionsTouched = false
                        s.workspace.packageMetaTouched = false
                    }
                    if (!result.isError && emitCreatePlanThisTool) {
                        planTouchedThisTurn = true
                    }
                    val resultPayload =
                        JSONObject()
                            .put("name", call.name)
                            .put("isError", result.isError)
                            .put(
                                "args",
                                StudioAgentEventLog.slimToolArgs(
                                    call.name,
                                    call.arguments,
                                    result.isError,
                                ),
                            )
                    StudioFileToolShape.wireArguments(
                        call.name,
                        call.arguments,
                        result.isError,
                    )?.let {
                        resultPayload.put("wireArguments", it)
                        resultPayload.put("turn", s.turns)
                    }
                    StudioFileToolShape.httpArgPieces(
                        call.name,
                        call.httpArgPieces,
                        result.isError,
                    )?.let {
                        resultPayload.put("httpArgPieces", it)
                    }
                    s.trace?.append("tool_result", resultPayload)
                    val omitted =
                        StudioVision.omitToolImages(
                            result.content,
                            result.images,
                            s.input.canReadImages,
                            s.input.locale,
                        )
                    val receipt =
                        if (s.input.shortCtx?.capToolReceipts == true) {
                            StudioMinicpmShortCtx.capToolReceipt(omitted.first)
                        } else {
                            omitted.first
                        }
                    s.messages.add(
                        StudioLlmMessage(
                            role = "tool",
                            content = receipt,
                            toolCallId = call.id,
                            images = omitted.second,
                        ),
                    )
                    s.onHeapSample?.invoke("after_tool", s.messages, listOf(call))
                }
                if (s.stopEmptyWrite || s.stopErrorRepeat) break
            }
            if (
                !s.stopEmptyWrite &&
                    !s.stopErrorRepeat &&
                    StudioFileToolShape.shouldRemindEmptyWrite(s.emptyWriteStreak)
            ) {
                s.messages.add(
                    StudioLlmMessage(
                        "user",
                        StudioFileToolShape.emptyWriteStreakReminder(s.input.locale),
                    ),
                )
            }
            if (s.stopEmptyWrite) {
                val text = StudioFileToolShape.emptyWriteStreakMessage(s.input.locale)
                finishLoopByStop(s, text)
                break
            }
            if (s.stopErrorRepeat) {
                val text = StudioErrorRepeat.message(s.input.locale, s.errorRepeat.stop)
                finishLoopByStop(s, text)
                break
            }
            if (continueAfterSalvage) {
                s.messages.add(
                    StudioLlmMessage(
                        "user",
                        StudioToolCallParse.lengthTruncateUserHint(
                            s.input.locale,
                            lastRecoveredWritePaths,
                        ),
                    ),
                )
            }
            val waitingConfirm =
                StudioEmptyStarter.unconfirmedPlanFinishGate(s.workspace) != null &&
                    StudioIdeaDiscuss.hasUsablePlan(s.workspace) &&
                    (planTouchedThisTurn || s.workspace.writeHeldForPlanStart)
            s.workspace.writeHeldForPlanStart = false
            // Host countdown owns start; drop a leftover start-make ask so
            // awaiting does not beat waitingConfirm in the same turn.
            val awaitingPurpose = s.workspace.awaitingPurpose
            if (
                waitingConfirm &&
                    s.workspace.awaitingQuestion != null &&
                    awaitingPurpose != "plan" &&
                    awaitingPurpose != "feedback" &&
                    (s.workspace.awaitingOptionActions?.contains("studio.app.make") == true)
            ) {
                s.workspace.awaitingQuestion = null
                s.workspace.awaitingOptions = null
                s.workspace.awaitingPurpose = null
                s.workspace.awaitingOptionActions = null
            }
            val afterTools =
                StudioLoopDecide.decideAfterTools(
                    StudioLoopDecide.AfterToolsInput(
                        awaiting = s.workspace.awaitingQuestion != null,
                        finished = s.workspace.finished,
                        atMaxTurns = s.maxTurns != null && s.turns >= s.maxTurns,
                        waitingConfirm = waitingConfirm,
                    ),
                )
            when (afterTools) {
                is StudioLoopDecide.Decision.AwaitingUser -> {
                    s.endReason = "awaiting_user"
                    s.assistantSummary = s.workspace.awaitingQuestion ?: s.assistantSummary
                    s.workspace.liveQuestion = null
                    s.workspace.liveOptions = null
                    s.workspace.liveAssumption = null
                    s.onEvent?.invoke(
                        StudioAgentLoop.JSONObjectEvent(
                            "needs_input",
                            text = s.workspace.awaitingQuestion,
                            question = s.workspace.awaitingQuestion,
                            options = s.workspace.awaitingOptions,
                            purpose = s.workspace.awaitingPurpose,
                            optionActions = s.workspace.awaitingOptionActions,
                        ),
                    )
                    break
                }
                is StudioLoopDecide.Decision.Done -> {
                    s.endReason = afterTools.endReason
                    s.workspace.liveQuestion = null
                    s.workspace.liveOptions = null
                    s.workspace.liveAssumption = null
                    if (afterTools.endReason == "effort_cap") {
                        s.workspace.finished = true
                        s.workspace.finishSummary = s.assistantSummary.ifEmpty { "这轮额度用完了" }
                        emitDoneEvent(s, s.workspace.finishSummary)
                    } else {
                        s.assistantSummary = s.workspace.finishSummary.ifBlank { s.assistantSummary }
                        emitDoneEvent(s, s.assistantSummary)
                    }
                    break
                }
                else -> Unit
            }
            val live = s.workspace.liveQuestion
            if (s.workspace.awaitingQuestion != null) {
                s.workspace.liveQuestion = null
                s.workspace.liveOptions = null
                s.workspace.liveAssumption = null
                s.lastEmittedLiveAsk = ""
            } else if (!live.isNullOrBlank() && live != s.lastEmittedLiveAsk) {
                s.lastEmittedLiveAsk = live
                s.onEvent?.invoke(
                    StudioAgentLoop.JSONObjectEvent(
                        "live_ask",
                        text = live,
                        question = live,
                        options = s.workspace.liveOptions,
                        purpose = "plan",
                    ),
                )
            }
        }

    }
}
