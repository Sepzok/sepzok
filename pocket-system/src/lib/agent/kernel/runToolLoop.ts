import type { TokenUsage } from '../../../types'
import { isGatewayReady } from '../../gateway/client'
import { isHostSpaceActive } from '../../capability/context.ts'
import { HOST_SPACES } from '../../capability/hostPlugins.ts'
import { GATEWAY_AGENT_TOOLS, isGatewayTool } from '../../gateway/tools'
import { officialAppRequestsGatewayTools } from '../attachmentStack.ts'
import { addUsage, withUsageCost } from '../../llm/cost.ts'
import { llmContextJsonByteBudget } from '../../cloud/llmBody.ts'
import { getLocale, t } from '../../i18n/runtime.ts'
import { agentLocale } from '../agentLocale.ts'
import { localizeToolList } from '../tools/schemaLocale.ts'
import { appendUserVisibleLangLine } from '../userVisibleLang.ts'
import { recordLlmUserTurn } from '../../llm/llmUserTurn.ts'
import { setAgentLlmLivePreview } from '../llmLivePreview.ts'
import {
  resolveEffortModel,
  withResolvedModel,
} from '../../llm/resolveEffortModel.ts'
import {
  ApiRequestError,
  agentChatCompletions,
  agentMaxTokenPlan,
  agentOutputTokenCap,
} from '../../chatClient'
import {
  AGENT_TRANSIENT_MAX_ATTEMPTS,
  AGENT_LLM_TURN_TIMEOUT_MS,
  agentLlmTimeoutMessage,
  composeTimeoutSignal,
  isHeapOomError,
  isOfficialAiPayloadError,
  isTransientApiError,
  sleepAbortable,
  transientBackoffMs,
} from '../../chatClientTransient.ts'
import {
  estimateChars,
  type BudgetMessage,
} from '../contextBudget.ts'
import {
  CONVERSATION_SUMMARY_HEAD,
  collectUserTexts,
  compactIfNeeded,
  findCutIndex,
  isCompactCheckpoint,
  keepRecentCharsForHeadroom,
  measureContextLayers,
  serializeMessagesForSummary,
  shouldFoldConversation,
} from '../compactCheckpoint.ts'
import {
  formatTokenCount,
  getEffortLimits,
  softCharBudget,
  softHysteresisFloor,
} from '../effortTier.ts'
import {
  buildUserContentWithImages,
  flattenToText,
  LLM_IMAGE_MAX_COUNT,
} from '../../llm/messageContent.ts'
import { applyVisionUnavailableHint } from '../../harness/inject.ts'
import { providerSupportsVision } from '../../llm/visionCapability.ts'
import { buildToolResultContent } from '../toolResultContent.ts'
import {
  pulledLiveAnswersUserMessage,
  resolveAskPurpose,
  shouldPromoteUnansweredLiveAsk,
} from '../askResume.ts'
import { historyToLlm, historyWindowSummaryCap } from '../history.ts'
import {
  capMinicpmToolReceipt,
  discloseMinicpmTools,
  isMinicpmDisclosedTool,
  hasOpenWriteFile,
  minicpmDiscloseBlockedReceipt,
  minicpmDiscloseToolsPrompt,
  MINICPM_PRESSURE_RATIO,
  pairTrimMinicpmHistory,
  resolveMinicpmShortCtx,
  fitMinicpmCharBudget,
} from '../minicpmShortCtx.ts'
import { loadMinicpmShortCtxOverlay } from '../harnessPacks/prefs.ts'
import {
  compactToolsFromBody,
  parseOnDeviceToolCalls,
} from '../../llm/ondevice/toolCall.ts'
import {
  forceFitRolloverMessages,
  lastAssistantText,
  MAX_PAYLOAD_SHRINKS,
  messagesJsonBytes,
  payloadRetryLimits,
} from '../contextRollover.ts'
import {
  createWorkspace,
  finishGatesAllow,
  toolsForPack,
  type ToolCall,
} from '../tools.ts'
import { executeAgentTool } from '../tools/executeAgentTool.ts'
import { canonicalAgentToolName } from '../tools/aliases.ts'
import { unknownToolMessage } from '../tools/unknownTool.ts'
import {
  createPlanFeatureItemsOpen,
  waitingForCreatePlanConfirm,
} from '../../studio/createPlan.ts'
import { isCreateStartMakeAsk } from '../../studio/ideaDiscuss.ts'
import { shouldEmitCreatePlanOnToolEnd } from '../../studio/planFiles.ts'
import { workspacePathFromArgs } from '../tools/paths.ts'
import { toolDirtyPatch } from '../dirtyWorkspace.ts'
import { appendAgentEvent } from '../../llm/agentEventLog.ts'
import { wireFileToolArguments } from '../tools/fileToolShape.ts'
import { readAbsorbFlagsForPack } from './absorbFlags.ts'
import {
  DEFAULT_MAX_PARALLEL_TOOL_CALLS,
  planToolGroups,
  WRITE_FILE_TOOLS,
} from './toolSchedule.ts'
import type { AgentKernelInput } from './agentKernelInput.ts'
import {
  AgentJobBoard,
  formatJobsDoneUserContent,
  isBackgroundJobTool,
} from './jobs.ts'
import { disposePreviewInteract } from '../previewInteract.ts'
import { commitStopOutcome, resolveStopOutcome } from './stopOutcome.ts'
import {
  listUiTestPaths,
  listUnitTestPaths,
  MAX_RUN_TESTS_PER_RUN,
} from '../appTestRunner.ts'
import {
  decideAfterTools,
  decideNoToolCalls,
  decideSuiteChatAfterReply,
  MAX_LENGTH_CONTINUES,
  skipNudgeForLoop,
  suiteChatIncompleteSummary,
  type LoopDecideLocale,
} from './loopDecide.ts'
import {
  applyMinicpm2bChatSalvage,
  shouldSalvageMinicpmChat,
} from '../minicpmSalvageFiles.ts'
import { dropEmptyStarterOverlayFiles, isEmptyStarterApp, voxelEmptyIslandFinishGateMessage } from '../../studio/emptyStarter.ts'
import { isHostMakePrompt, isIdeaDiscussActive } from '../../studio/ideaDiscuss.ts'
import {
  runEndCheck,
  shouldSkipEndCheck,
  type EndCheckResult,
} from '../endCheck.ts'
import {
  lengthTruncateError,
  lengthTruncateUserHint,
  recoverWriteFileToolCalls,
  resolveLengthTruncateToolCalls,
} from '../toolCallParse.ts'
import { executeGatewayTool } from './gatewayTools.ts'
import type { WorkspaceState } from '../tools/types.ts'
import type { AgentEndReason, AgentEvent, AgentRunResult } from './types.ts'
import {
  EMPTY_WRITE_STREAK_LIMIT,
  emptyWriteStreakKind,
  emptyWriteStreakMessage,
  emptyWriteStreakReminder,
  shouldRemindEmptyWrite,
  piecesFromRawToolArguments,
  slimFileToolLogArgs,
  wireFileToolHttpPieces,
} from '../tools/fileToolShape.ts'
import {
  createErrorRepeatState,
  errorRepeatMessage,
  noteToolErrorRepeat,
} from './errorRepeat.ts'
import {
  isStudioSessionExpiredError,
  studioSessionExpiredUserText,
} from '../studioSessionExpired.ts'
export type { AgentEndReason, AgentEvent, AgentRunResult } from './types.ts'

function emitDoneEvent(
  onEvent: ((event: AgentEvent) => void) | undefined,
  workspace: WorkspaceState,
  text: string,
  reason: AgentEndReason,
): void {
  onEvent?.({
    type: 'done',
    text,
    ...(reason === 'finished' && workspace.finishNextSteps?.length
      ? { nextSteps: workspace.finishNextSteps }
      : {}),
  })
}

export type { AgentKernelInput } from './agentKernelInput.ts'

type LlmMessage = BudgetMessage

function assistantReasoning(thinking: string | null | undefined): string {
  return typeof thinking === 'string' ? thinking : ''
}

function collectEarlierFromMessages(
  messages: BudgetMessage[],
  current: string,
): string[] {
  const latest = current.trim()
  return collectUserTexts(messages).filter((text) => text.trim() !== latest)
}

interface ToolCallApi {
  id: string
  type: 'function'
  function: { name: string; arguments: string }
}

function usageTotalOf(u: TokenUsage): number {
  if (u.totalTokens > 0) return u.totalTokens
  return u.promptTokens + u.completionTokens
}

export async function runToolLoop(
  options: AgentKernelInput,
): Promise<AgentRunResult> {
  const {
    settings,
    userPrompt,
    history,
    files,
    meta,
    signal,
    onEvent,
    pullLiveAnswers,
    effortTier = 'standard',
    initialUsage = null,
    currentAppId = '',
    sessionId = '',
    attachments,
    policy,
    chatCompletions,
  } = options
  const chat = chatCompletions ?? agentChatCompletions
  const pack = policy.pack
  const effortLimits = policy.forceTurboEffort
    ? getEffortLimits('turbo')
    : getEffortLimits(effortTier)
  const limits = {
    ...effortLimits,
    ...(pack.loop.maxTurns != null ? { maxTurns: pack.loop.maxTurns } : {}),
    ...(pack.loop.contextCharBudget != null
      ? { contextCharBudget: pack.loop.contextCharBudget }
      : policy.defaultContextCharBudget != null
        ? { contextCharBudget: policy.defaultContextCharBudget }
        : {}),
    ...(pack.loop.historyRecent != null
      ? { historyRecent: pack.loop.historyRecent }
      : policy.defaultHistoryRecent != null
        ? { historyRecent: policy.defaultHistoryRecent }
        : {}),
    enableThinking: policy.forceDisableThinking
      ? false
      : (pack.loop.enableThinking ?? effortLimits.enableThinking),
  }
  const shortCtx = resolveMinicpmShortCtx(pack, loadMinicpmShortCtxOverlay(pack.id))
  if (
    shortCtx?.fitBudgetToNctx &&
    policy.onDeviceNCtx != null &&
    policy.onDeviceNCtx > 0 &&
    policy.onDeviceRamKnown === true
  ) {
    limits.contextCharBudget = fitMinicpmCharBudget(policy.onDeviceNCtx)
  }
  const hardBudget = limits.contextCharBudget
  const softFloor = softHysteresisFloor(hardBudget)
  const enableThinking = policy.forceDisableThinking
    ? false
    : limits.enableThinking
  const runSettings = withResolvedModel(settings, effortTier)
  const runModel = runSettings.model

  const workspace = createWorkspace(
    files,
    {
      ...meta,
      studioMode: policy.workspaceTag,
    },
    {
      maxCheckPreviewPerRun:
        pack.loop.maxCheckPreview !== undefined
          ? pack.loop.maxCheckPreview
          : limits.maxCheckPreview,
      maxRunTestsPerRun:
        pack.loop.maxRunTests !== undefined
          ? pack.loop.maxRunTests
          : MAX_RUN_TESTS_PER_RUN,
      currentAppId,
      requireTests: pack.loop.requireTests,
      requirePreview: pack.loop.requirePreview,
      locale: getLocale() === 'en' ? 'en' : 'zh-CN',
      harnessPackId: pack.id,
      projectRootLabel: policy.projectRootLabel,
      lastUserPrompt: userPrompt,
    },
  )
  if (pack.workspace === 'voxel' || pack.id === 'official.voxel') {
    dropEmptyStarterOverlayFiles(workspace.files)
  }
  workspace.ideaDiscussActive = isIdeaDiscussActive({
    files: workspace.files,
    messages: history,
  })
  workspace.hostMakeFromPrompt = isHostMakePrompt(userPrompt)
  workspace.lastUserPrompt = typeof userPrompt === 'string' ? userPrompt : ''
  disposePreviewInteract()
  if (policy.syncConstraintPack) {
    void import('../constraints/sync.ts')
      .then(({ syncConstraintPackFromCloud }) => syncConstraintPackFromCloud())
      .catch(() => {
        /* builtin pack remains active */
      })
  }

  const toolLog: string[] = []
  let assistantSummary = ''
  // 可选 initialUsage 按 turbo 档 model 估费（调用方未再传预判用量）
  let usageTotal: TokenUsage | null = null
  const applyPricedUsage = (priced: TokenUsage) => {
    usageTotal = usageTotal ? addUsage(usageTotal, priced) : priced
  }
  if (initialUsage) {
    applyPricedUsage(
      withUsageCost(
        initialUsage,
        settings,
        resolveEffortModel(settings, 'turbo'),
      ),
    )
  }
  let lengthContinues = 0
  let noToolTextRetried = false
  let finishNudged = false
  let lastRecoveredWritePaths: string[] = []
  let softCompactSuppressed = false
  let checkpointRebuilds = 0
  let compactBlocked = false
  let blockedConversationChars = 0
  let foldedThisTurn = false
  let tokenWarn80 = false
  let endReason: AgentEndReason = 'finished'
  let finishedViaFinishTool = false
  let endCheckContinued = false
  let lastEmittedLiveAsk = ''
  let emptyWriteStreak = 0
  let stopEmptyWrite = false
  const errorRepeat = createErrorRepeatState()
  // Loop stops (repeated error / empty write) end the round through the same
  // gate-aware decision as finish: edited + gates pass → finished, else incomplete.
  const finishByStop = (stopText: string, stopTurn: number): void => {
    const outcome = resolveStopOutcome(workspace, stopText)
    commitStopOutcome(workspace, outcome)
    endReason = outcome.endReason
    if (outcome.endReason === 'finished') {
      workspace.liveAsk = null
      finishedViaFinishTool = true
    } else onEvent?.({ type: 'status', text: stopText, turn: stopTurn })
    emitDoneEvent(onEvent, workspace, outcome.summary, outcome.endReason)
  }
  let stopErrorRepeat = false
  let sessionExpired = false

  const mergeEndCheckUsage = (check: EndCheckResult) => {
    if (!check.usage) return
    applyPricedUsage(
      withUsageCost(
        check.usage,
        settings,
        resolveEffortModel(settings, 'turbo'),
      ),
    )
  }

  const emitNeedsInput = (
    question: string,
    options?: string[],
    purpose?: 'feedback' | 'choice' | 'plan',
    rows?: import('../askRows.ts').AskTableRow[],
    optionActions?: string[],
  ) => {
    const resolved =
      purpose ??
      resolveAskPurpose({
        mutatedThisRun: workspace.mutatedThisRun,
        previewReady:
          workspace.lastPreviewCheckOk || workspace.lastPreviewUnsupported,
        hasOptions: Boolean(options?.length),
      })
    const storedOptions = resolved === 'feedback' ? undefined : options
    workspace.awaitingUser = {
      question,
      options: storedOptions,
      purpose: resolved,
      ...(rows?.length ? { rows } : {}),
      ...(optionActions?.length ? { optionActions } : {}),
    }
    endReason = 'awaiting_user'
    onEvent?.({
      type: 'needs_input',
      question,
      options: storedOptions,
      purpose: resolved,
      text: question,
      ...(rows?.length ? { rows } : {}),
      ...(optionActions?.length ? { optionActions } : {}),
    })
  }

  const handleUnexpectedEnd = async (options: {
    content: string
    turn: number
    effortCapped?: boolean
  }): Promise<'break' | 'continue'> => {
    const skip =
      !policy.runEndCheck ||
      pack.loop.skipEndCheck === true ||
      shouldSkipEndCheck({
        workspaceMutated: workspace.mutatedThisRun,
        hasAssistantText: Boolean(options.content || assistantSummary),
        finishedViaFinishTool,
        awaitingUser: Boolean(workspace.awaitingUser),
      })
    if (skip) {
      workspace.finished = true
      workspace.finishSummary =
        options.content ||
        assistantSummary ||
        (workspace.mutatedThisRun
          ? t('studio.loop.endedRound')
          : t('studio.loop.replied'))
      endReason = options.effortCapped ? 'effort_cap' : 'finished'
      emitDoneEvent(
        onEvent,
        workspace,
        workspace.finishSummary,
        endReason,
      )
      return 'break'
    }

    const check = await runEndCheck({
      settings,
      signal,
      userPrompt,
      taskBrief: workspace.meta.taskBrief,
      assistantText: options.content || assistantSummary,
      toolLogTail: toolLog.slice(-12).join('\n'),
      studioMode: policy.workspaceTag,
      workspaceMutated: workspace.mutatedThisRun,
      lastPreviewCheckOk: workspace.lastPreviewCheckOk,
      lastPreviewUnsupported: workspace.lastPreviewUnsupported,
      hasUiTests: listUiTestPaths(workspace.files).length > 0,
      hasUnitTests: listUnitTestPaths(workspace.files).length > 0,
      hasRunnableTests:
        listUiTestPaths(workspace.files).length > 0 ||
        listUnitTestPaths(workspace.files).length > 0,
      lastRunTestsOk: workspace.lastRunTestsOk,
      lastRunTestsUnsupported: workspace.lastRunTestsUnsupported,
      lastRunTestsSuite: workspace.lastRunTestsSuite,
      effortCapped: options.effortCapped,
      requireTests: pack.loop.requireTests,
      startedUsable: workspace.startedUsable,
    })
    mergeEndCheckUsage(check)

    if (check.status === 'awaiting_user') {
      const q =
        check.question ||
        options.content ||
        assistantSummary ||
        t('studio.endCheck.defaultQuestion')
      emitNeedsInput(q, check.options)
      return 'break'
    }

    if (
      check.status === 'incomplete' &&
      !endCheckContinued &&
      !options.effortCapped
    ) {
      endCheckContinued = true
      if (finishGatesAllow(workspace)) finishNudged = true
      onEvent?.({
        type: 'status',
        text: t('studio.endCheck.continuing'),
        turn: options.turn,
      })
      llmMessages.push({
        role: 'user',
        content:
          check.hint ||
          policy.endCheckContinueHint ||
          '任务尚未完成。写过文件后请 check_preview；做成一条就勾完成，做不到勾跳过并写 skipReason。todo/doing 未关不能 finish。需用户选择时用 ask_user。',
      })
      return 'continue'
    }

    if (check.status === 'incomplete' || options.effortCapped) {
      endReason = options.effortCapped ? 'effort_cap' : 'incomplete'
      workspace.finished = true
      workspace.finishSummary =
        check.userMessage ||
        (options.effortCapped
          ? t('studio.endCheck.effortCapUser')
          : t('studio.endCheck.incompleteUser'))
      emitDoneEvent(onEvent, workspace, workspace.finishSummary, endReason)
      return 'break'
    }

    workspace.finished = true
    workspace.finishSummary =
      check.userMessage ||
      options.content ||
      assistantSummary ||
      t('studio.endCheck.completeFallback')
    endReason = 'finished'
    emitDoneEvent(onEvent, workspace, workspace.finishSummary, endReason)
    return 'break'
  }

  const allowHeavyProjects = policy.allowHeavyProjects === true
  const systemPrompt = policy.systemPrompt

  const userText = appendUserVisibleLangLine(
    `${userPrompt}

${policy.workHint(
    workspace,
    runSettings.aiTransport === 'ondevice' && policy.onDeviceNCtx != null
      ? agentMaxTokenPlan('ondevice', {
          pageOnDevice: policy.minicpmOnDevice !== true,
          minicpmOnDevice: policy.minicpmOnDevice === true,
          nCtx: policy.onDeviceNCtx,
        }).maxTokens
      : agentOutputTokenCap(runSettings),
  )}`,
    getLocale(),
  )
  recordLlmUserTurn(userText)
  const imageUrls = (attachments || [])
    .map((a) => a.dataUrl)
    .filter((u): u is string => Boolean(u))
  const userContent = imageUrls.length
    ? buildUserContentWithImages(userText, imageUrls)
    : userText

  const llmMessages: LlmMessage[] = [
    { role: 'system', content: systemPrompt },
    ...historyToLlm(history, {
      recentLimit: limits.historyRecent,
      files: workspace.files,
      entry: workspace.meta.entry,
      taskBrief: workspace.meta.taskBrief,
      cap: historyWindowSummaryCap(hardBudget),
    }),
    {
      role: 'user',
      content: userContent,
    },
  ]

  const gatewayEnabled =
    (await isGatewayReady()) ||
    isHostSpaceActive(HOST_SPACES.http) ||
    isHostSpaceActive(HOST_SPACES.mcp)
  const absorb = readAbsorbFlagsForPack(pack.id)
  const toolLocale = agentLocale()
  const gatewayTools = localizeToolList(GATEWAY_AGENT_TOOLS, false, toolLocale)
  const baseTools = toolsForPack(pack, toolLocale)
  const toolsRaw =
    gatewayEnabled && officialAppRequestsGatewayTools(pack)
      ? [...baseTools, ...gatewayTools]
      : baseTools
  const toolsExposed = absorb.explore
    ? toolsRaw
    : toolsRaw.filter((tool) => tool.function.name !== 'explore_readonly')
  const tools = toolsExposed
  const offeredToolNames = tools.map((tool) => tool.function.name)

  const trace = (
    kind: Parameters<typeof appendAgentEvent>[1],
    payload: Record<string, unknown> = {},
  ): void => {
    const id = sessionId.trim()
    if (!id) return
    void appendAgentEvent(id, kind, payload)
  }

  const slimToolEventArgs = (
    name: string,
    raw: string,
    isError?: boolean,
  ): Record<string, unknown> => {
    if (WRITE_FILE_TOOLS.has(name)) {
      return slimFileToolLogArgs(name, raw, { isError })
    }
    try {
      const rec = JSON.parse(raw) as Record<string, unknown>
      return rec && typeof rec === 'object' && !Array.isArray(rec) ? rec : {}
    } catch {
      return {}
    }
  }

  const jobBoard = new AgentJobBoard(sessionId.trim() || currentAppId || 'run')

  trace('run_start', { appId: currentAppId })

  const pinnedGoal = userPrompt.trim()
  const pinnedImages = imageUrls.slice(0, LLM_IMAGE_MAX_COUNT)

  const checkpointFields = () => {
    const logText = toolLog.join('\n')
    const previewBits = [
      /check_preview/.test(logText)
        ? workspace.lastPreviewCheckOk
          ? '预览通过'
          : '预览未通过'
        : '',
      /run_tests/.test(logText)
        ? workspace.lastRunTestsOk
          ? '测试通过'
          : '测试未通过'
        : '',
    ].filter(Boolean)
    const current = userPrompt.trim()
    return {
      goal: pinnedGoal,
      currentPrompt: userPrompt,
      earlierUsers: collectEarlierFromMessages(llmMessages, current),
      taskBrief: workspace.meta.taskBrief,
      files: workspace.files,
      entry: workspace.meta.entry,
      lastAssistant: assistantSummary || lastAssistantText(llmMessages),
      toolLogTail: toolLog.slice(-12).join('\n'),
      previewNote: previewBits.join(' · '),
    }
  }

  const forceFitCurrent = (fit: {
    maxChars?: number
    maxBytes?: number
    dropImages?: boolean
  }): boolean => {
    const system = llmMessages.find((m) => m.role === 'system')
    if (!system) return false
    const body = llmMessages.filter((m) => m.role !== 'system')
    const tail =
      body[0] && isCompactCheckpoint(body[0].content) ? body.slice(1) : body
    const fitted = forceFitRolloverMessages(
      {
        system,
        ...checkpointFields(),
        images: fit.dropImages ? [] : pinnedImages,
        tail,
      },
      {
        maxChars: fit.maxChars,
        maxBytes: fit.maxBytes,
        dropImages: fit.dropImages,
      },
    )
    llmMessages.length = 0
    llmMessages.push(...fitted)
    return true
  }

  const applyCheckpointRebuild = (fit: {
    maxChars?: number
    maxBytes?: number
    dropImages?: boolean
    summaryText?: string
  } = {}): boolean => {
    const hard = fit.maxChars ?? hardBudget
    const payloadFit = fit.maxBytes != null || fit.dropImages === true
    const layersNow = measureContextLayers(llmMessages)
    if (compactBlocked) {
      if (
        layersNow.conversation <
        Math.ceil(blockedConversationChars * 1.2)
      ) {
        return payloadFit ? forceFitCurrent({ ...fit, maxChars: hard }) : false
      }
      compactBlocked = false
    }
    const before = estimateChars(llmMessages)
    const result = compactIfNeeded(llmMessages, {
      budget: hard,
      softBudget: softCharBudget(hard),
      skipSoft: softCompactSuppressed,
      keepRecentChars: keepRecentCharsForHeadroom(hard, layersNow.prefix),
      fields: checkpointFields(),
      summaryText: fit.summaryText,
      blocked: compactBlocked,
      blockedConversationChars,
      foldedThisTurn,
      ...(shortCtx?.compactOnPressure
        ? { foldRatio: MINICPM_PRESSURE_RATIO }
        : {}),
      skipPressureFold:
        shortCtx?.compactOnPressure === true && hasOpenWriteFile(llmMessages),
    })
    if (result.compacted) {
      llmMessages.length = 0
      llmMessages.push(...result.messages)
      trace('compact', { chars: result.chars })
    }
    if (result.softOnly && result.compacted) {
      softCompactSuppressed = true
    }
    if (result.chars <= softFloor) {
      softCompactSuppressed = false
    }
    if (result.rebuilt) {
      checkpointRebuilds += 1
      foldedThisTurn = true
      compactBlocked = false
      blockedConversationChars = 0
      const stillOverChars = estimateChars(llmMessages) > hard
      const stillOverBytes =
        fit.maxBytes != null && messagesJsonBytes(llmMessages) > fit.maxBytes
      if (stillOverChars || stillOverBytes) {
        forceFitCurrent({ ...fit, maxChars: hard })
      }
      if (estimateChars(llmMessages) > before * 0.9) {
        compactBlocked = true
        blockedConversationChars = measureContextLayers(llmMessages).conversation
      }
      return true
    }
    if (result.blocked) {
      compactBlocked = true
      blockedConversationChars = result.blockedConversationChars
    }
    if (payloadFit && (result.overBudget || fit.maxBytes != null)) {
      return forceFitCurrent({ ...fit, maxChars: hard })
    }
    return false
  }

  const maxTurns = limits.maxTurns
  for (let turn = 1; maxTurns == null || turn <= maxTurns; turn++) {
    if (signal?.aborted) {
      jobBoard.cancelAll()
      trace('abort', {})
      throw new DOMException('Aborted', 'AbortError')
    }
    onEvent?.({ type: 'turn', turn })
    const finishedJobs = await jobBoard.waitAndTakeCompleted(signal)
    if (signal?.aborted) {
      jobBoard.cancelAll()
      trace('abort', {})
      throw new DOMException('Aborted', 'AbortError')
    }
    if (finishedJobs.length) {
      for (const job of finishedJobs) {
        trace('job_done', { id: job.id, name: job.name, isError: Boolean(job.result?.isError) })
        if (
          noteToolErrorRepeat(
            errorRepeat,
            job.name,
            Boolean(job.result?.isError),
            job.result?.content || '',
          )
        ) {
          stopErrorRepeat = true
        }
        onEvent?.({
          type: 'tool_end',
          toolName: job.name,
          toolResult: job.result?.content,
          isError: job.result?.isError,
          turn,
          previewCheckOk:
            job.name === 'check_preview'
              ? workspace.lastPreviewCheckOk
              : undefined,
        })
      }
      llmMessages.push({
        role: 'user',
        content: buildToolResultContent({
          content: formatJobsDoneUserContent(finishedJobs),
          images: finishedJobs.flatMap((job) => job.result?.images || []),
          canReadImages: providerSupportsVision(runSettings),
        }),
      })
    }
    if (stopErrorRepeat) {
      finishByStop(errorRepeatMessage(undefined, errorRepeat.stop), turn)
      break
    }
    const liveAnswersMsg = pulledLiveAnswersUserMessage(
      workspace,
      pullLiveAnswers,
    )
    if (liveAnswersMsg) llmMessages.push(liveAnswersMsg)
    const used = usageTotal ? usageTotalOf(usageTotal) : 0
    const budgetLabel =
      limits.maxRunTokens != null
        ? `${formatTokenCount(used)} / ${formatTokenCount(limits.maxRunTokens)}`
        : used
          ? formatTokenCount(used)
          : ''
    onEvent?.({
      type: 'status',
      text: budgetLabel
        ? t('studio.loop.turnWithBudget', {
            turn,
            budget: budgetLabel,
          })
        : t('studio.loop.turn', { turn }),
      turn,
    })

    // Refresh workHint task brief on the latest user message if brief changed mid-run
    // (brief is injected at start; update_task_brief results stay in tool trail)

    foldedThisTurn = false
    if (shortCtx?.pairTrimHistory) {
      const trimmed = pairTrimMinicpmHistory(llmMessages, {
        hard: hardBudget,
        keepRecentTurns: limits.historyRecent ?? 2,
        atPressure: shortCtx.compactOnPressure,
      })
      if (trimmed !== llmMessages) {
        llmMessages.length = 0
        llmMessages.push(...trimmed)
      }
    }
    const prunedFirst = compactIfNeeded(llmMessages, {
      budget: hardBudget,
      softBudget: softCharBudget(hardBudget),
      skipSoft: softCompactSuppressed,
      skipRebuild: true,
      fields: checkpointFields(),
      ...(shortCtx?.compactOnPressure
        ? { foldRatio: MINICPM_PRESSURE_RATIO }
        : {}),
      skipPressureFold:
        shortCtx?.compactOnPressure === true && hasOpenWriteFile(llmMessages),
    })
    if (prunedFirst.compacted) {
      llmMessages.length = 0
      llmMessages.push(...prunedFirst.messages)
    }
    if (prunedFirst.softOnly && prunedFirst.compacted) {
      softCompactSuppressed = true
    }
    if (prunedFirst.chars <= softFloor) {
      softCompactSuppressed = false
    }

    let summaryText: string | undefined
    const foldLayers = measureContextLayers(llmMessages)
    const needsFold =
      shouldFoldConversation(
        foldLayers,
        hardBudget,
        shortCtx?.compactOnPressure ? MINICPM_PRESSURE_RATIO : undefined,
      ) || prunedFirst.overBudget
    if (
      !foldedThisTurn &&
      runSettings.aiTransport !== 'ondevice' &&
      needsFold
    ) {
      const cut = findCutIndex(llmMessages, {
        keepRecentChars: keepRecentCharsForHeadroom(
          hardBudget,
          foldLayers.prefix,
        ),
      })
      if (cut > 1) {
        const span = llmMessages.slice(
          llmMessages[0]?.role === 'system' ? 1 : 0,
          cut,
        )
        if (estimateChars(span) >= 8_000) {
          const summarySignal = composeTimeoutSignal(
            signal,
            AGENT_LLM_TURN_TIMEOUT_MS,
          )
          try {
            const summarized = await chat({
              usageSource: { kind: 'studio' },
              settings: runSettings,
              messages: [
                {
                  role: 'system',
                  content:
                    '你在写对话摘要。只输出摘要正文，不要调用工具，不要解释。第一句写明这不是新的用户要求。',
                },
                {
                  role: 'user',
                  content: `${serializeMessagesForSummary(span)}\n\n请用中文写出：当前需求（最新用户要求）、更早要求、已做、下一步、已读与已改文件。当前需求必须写在更早要求前面。不要写成新任务。`,
                },
              ],
              signal: summarySignal.signal,
              enableThinking: false,
            })
            const text = flattenToText(summarized.message.content).trim()
            if (text.includes('当前需求')) {
              summaryText = text.startsWith(CONVERSATION_SUMMARY_HEAD)
                ? text
                : text.startsWith('【压缩检查点】')
                  ? `${CONVERSATION_SUMMARY_HEAD}${text.slice('【压缩检查点】'.length)}`
                  : `${CONVERSATION_SUMMARY_HEAD}\n${text}`
            }
          } catch {
            /* deterministic summary */
          } finally {
            summarySignal.clear()
          }
        }
      }
    }

    applyCheckpointRebuild({
      maxChars: hardBudget,
      summaryText,
    })
    if (
      settings.aiTransport === 'pocket_proxy' &&
      messagesJsonBytes(llmMessages) > llmContextJsonByteBudget()
    ) {
      applyCheckpointRebuild({
        maxChars: hardBudget,
        maxBytes: llmContextJsonByteBudget(),
      })
    }
    if (
      compactBlocked &&
      checkpointRebuilds > 0 &&
      (estimateChars(llmMessages) > hardBudget ||
        (settings.aiTransport === 'pocket_proxy' &&
          messagesJsonBytes(llmMessages) >
            llmContextJsonByteBudget()))
    ) {
      const action = await handleUnexpectedEnd({
        content: assistantSummary,
        turn,
        effortCapped: true,
      })
      if (action === 'break') break
      continue
    }

    let response!: Awaited<ReturnType<typeof agentChatCompletions>>
    let attempt = 1
    let payloadShrinks = 0
    let heapGaveUp = false
    let llmTimedOut = false
    for (;;) {
      const turnSignal = composeTimeoutSignal(signal, AGENT_LLM_TURN_TIMEOUT_MS)
      try {
        const omitTools =
          policy.omitOpenAiToolsOnDevice === true &&
          runSettings.aiTransport === 'ondevice'
        const pageTokenPlan =
          runSettings.aiTransport === 'ondevice' && policy.onDeviceNCtx != null
            ? agentMaxTokenPlan('ondevice', {
                pageOnDevice: policy.minicpmOnDevice !== true,
                minicpmOnDevice: policy.minicpmOnDevice === true,
                nCtx: policy.onDeviceNCtx,
              })
            : undefined
        const finishReadyNow = finishGatesAllow(workspace)
        const finishTool = tools.find((row) => row.function.name === 'finish')
        const constrainFinish =
          finishNudged &&
          finishReadyNow &&
          !workspace.finished &&
          !workspace.awaitingUser &&
          Boolean(finishTool) &&
          !omitTools &&
          !createPlanFeatureItemsOpen(workspace.meta.createPlan)
        const disclosedNames = shortCtx?.discloseToolsByTurn
          ? new Set<string>(
              discloseMinicpmTools(
                workspace.lastPreviewCheckOk ||
                  workspace.lastPreviewUnsupported,
              ),
            )
          : null
        const disclosedTools = disclosedNames
          ? tools.filter((row) => disclosedNames.has(row.function.name))
          : tools
        const requestTools =
          constrainFinish && finishTool ? [finishTool] : disclosedTools
        const llmMessagesForTurn = applyVisionUnavailableHint(
          llmMessages,
          providerSupportsVision(runSettings),
          toolLocale,
        )
        llmMessages.length = 0
        llmMessages.push(...llmMessagesForTurn)
        trace('llm_request', { messages: llmMessages, turn })
        response = await chat({
          usageSource: { kind: 'studio' },
          settings: runSettings,
          messages: llmMessages,
          tools: omitTools ? undefined : requestTools,
          toolChoice: omitTools
            ? undefined
            : constrainFinish
              ? 'required'
              : 'auto',
          signal: turnSignal.signal,
          enableThinking,
          tokenPlan: pageTokenPlan,
          onThinking: (text) => {
            setAgentLlmLivePreview(text, 'thinking')
            onEvent?.({ type: 'llm_live', liveKind: 'thinking', text, turn })
          },
          onContent: (text) => {
            setAgentLlmLivePreview(text, 'text')
            onEvent?.({ type: 'llm_live', liveKind: 'text', text, turn })
          },
          onDeviceToolsPrompt:
            runSettings.aiTransport === 'ondevice'
              ? shortCtx?.discloseToolsByTurn
                ? minicpmDiscloseToolsPrompt(
                    requestTools.map((row) => row.function.name),
                  )
                : policy.resolveOnDeviceToolsPrompt?.(compactToolsFromBody(tools))
              : undefined,
        })
        setAgentLlmLivePreview('')
        trace('llm_response', {
          turn,
          finishReason: response.finishReason,
          toolCount: response.message?.tool_calls?.length ?? 0,
        })
        break
      } catch (err) {
        if (turnSignal.timedOut()) {
          const text = agentLlmTimeoutMessage()
          trace('llm_error', { message: text })
          onEvent?.({ type: 'error', text, turn })
          onEvent?.({ type: 'status', text, turn })
          workspace.finished = true
          workspace.finishSummary = text
          endReason = 'incomplete'
          emitDoneEvent(onEvent, workspace, text, endReason)
          llmTimedOut = true
          break
        }
        if (signal?.aborted) {
          throw err instanceof DOMException
            ? err
            : new DOMException('Aborted', 'AbortError')
        }
        if (
          (isOfficialAiPayloadError(err) || isHeapOomError(err)) &&
          payloadShrinks < MAX_PAYLOAD_SHRINKS
        ) {
          payloadShrinks += 1
          trace('payload_shrink', { attempt: payloadShrinks })
          const heapOom = isHeapOomError(err)
          const fit = payloadRetryLimits(
            heapOom ? Math.max(payloadShrinks, 2) : payloadShrinks,
            {
              maxChars: hardBudget,
              maxBytes: llmContextJsonByteBudget(),
            },
          )
          applyCheckpointRebuild({
            ...fit,
            dropImages: heapOom ? true : fit.dropImages,
          })
          onEvent?.({
            type: 'status',
            text: t('studio.loop.transientRetry', {
              attempt: payloadShrinks + 1,
              max: MAX_PAYLOAD_SHRINKS + 1,
            }),
            turn,
          })
          continue
        }
        if (isHeapOomError(err)) {
          emitNeedsInput(
            '这一轮材料太大，本机先收住了。请再说一次要做什么，或先去掉参考图再试。',
          )
          heapGaveUp = true
          break
        }
        if (isStudioSessionExpiredError(err)) {
          const loginText = studioSessionExpiredUserText()
          trace('llm_error', { message: loginText })
          onEvent?.({ type: 'error', text: loginText, turn })
          onEvent?.({ type: 'status', text: loginText, turn })
          workspace.finished = true
          workspace.finishSummary = loginText
          endReason = 'incomplete'
          emitDoneEvent(onEvent, workspace, loginText, endReason)
          sessionExpired = true
          break
        }
        if (
          !isTransientApiError(err) ||
          attempt >= AGENT_TRANSIENT_MAX_ATTEMPTS
        ) {
          trace('llm_error', {
            message: err instanceof Error ? err.message : String(err),
          })
          throw err
        }
        onEvent?.({
          type: 'status',
          text: t('studio.loop.transientRetry', {
            attempt: attempt + 1,
            max: AGENT_TRANSIENT_MAX_ATTEMPTS,
          }),
          turn,
        })
        await sleepAbortable(transientBackoffMs(attempt), signal)
        attempt += 1
      } finally {
        turnSignal.clear()
      }
    }
    if (heapGaveUp || sessionExpired || llmTimedOut) break

    if (response.usage) {
      applyPricedUsage(withUsageCost(response.usage, settings, runModel))

      if (limits.maxRunTokens != null) {
        const total = usageTotalOf(usageTotal)
        if (!tokenWarn80 && total >= limits.maxRunTokens * 0.8) {
          tokenWarn80 = true
          onEvent?.({
            type: 'status',
            text: t('studio.loop.tokenWarn80'),
            turn,
          })
        }
        if (total >= limits.maxRunTokens) {
          onEvent?.({
            type: 'status',
            text: t('studio.endCheck.effortCapUser'),
            turn,
          })
          const action = await handleUnexpectedEnd({
            content: assistantSummary,
            turn,
            effortCapped: true,
          })
          if (action === 'break') break
        }
      }
    }

    const message = response.message
    const turnUsage = response.usage ?? undefined
    if (response.thinking) {
      onEvent?.({
        type: 'thinking',
        text: response.thinking,
        turn,
        usage: turnUsage,
      })
    }

    const content = message.content?.trim() || ''
    if (content) {
      assistantSummary = content
      onEvent?.({ type: 'text', text: content, turn, usage: turnUsage })
    }

    const rawToolCalls = message.tool_calls || []
    const truncated = response.finishReason === 'length'
    let toolCalls = rawToolCalls
    const lifted =
      policy.liftTextToolCalls && !rawToolCalls.length && content
        ? parseOnDeviceToolCalls(content)
        : []
    if (lifted.length) toolCalls = lifted
    let continueAfterSalvage = false
    lastRecoveredWritePaths = []
    const recoveredIds = new Set<string>()

    if (truncated && !shouldSalvageMinicpmChat(pack)) {
      const resolved = resolveLengthTruncateToolCalls(rawToolCalls)
      if (lengthContinues >= MAX_LENGTH_CONTINUES) {
        const truncateErr = lengthTruncateError()
        onEvent?.({ type: 'error', text: truncateErr, turn })
        throw new ApiRequestError(truncateErr)
      }
      const salvaged = (
        resolved.toolCalls.length ? resolved.toolCalls : lifted
      ) as typeof rawToolCalls
      if (salvaged.length) {
        lengthContinues += 1
        continueAfterSalvage = true
        lastRecoveredWritePaths = [...resolved.recoveredPaths]
        for (const id of resolved.recoveredIds) recoveredIds.add(id)
        toolCalls = salvaged
        if (resolved.recoveredCount) {
          onEvent?.({
            type: 'status',
            text: t('studio.loop.recoveredTruncatedWrite', {
              paths: resolved.recoveredPaths.join(', '),
              kept: resolved.intactCount,
            }),
            turn,
          })
        } else if (resolved.intactCount) {
          onEvent?.({
            type: 'status',
            text: t('studio.loop.salvageTruncated', {
              kept: resolved.intactCount,
              total: rawToolCalls.length || resolved.intactCount,
            }),
            turn,
          })
        } else {
          onEvent?.({
            type: 'status',
            text: t('studio.loop.lengthTruncateContinue'),
            turn,
          })
        }
      }
    } else if (!shouldSalvageMinicpmChat(pack)) {
      const recoveredWrites = recoverWriteFileToolCalls(toolCalls)
      if (recoveredWrites.recoveredIds.length) {
        toolCalls = recoveredWrites.toolCalls as typeof rawToolCalls
        lastRecoveredWritePaths = [...recoveredWrites.recoveredPaths]
        for (const id of recoveredWrites.recoveredIds) recoveredIds.add(id)
        onEvent?.({
          type: 'status',
          text: t('studio.loop.recoveredTruncatedWrite', {
            paths: recoveredWrites.recoveredPaths.join(', '),
            kept: recoveredWrites.toolCalls.length - recoveredWrites.recoveredIds.length,
          }),
          turn,
        })
      }
    }
    if (shouldSalvageMinicpmChat(pack) && !workspace.ideaDiscussActive) {
      toolCalls = []
    }

    if (!toolCalls.length) {
      const locale: LoopDecideLocale = getLocale() === 'en' ? 'en' : 'zh-CN'
      if (shouldSalvageMinicpmChat(pack) && !workspace.ideaDiscussActive) {
        const salvaged = applyMinicpm2bChatSalvage(content || '', workspace)
        if (salvaged) {
          const files: Record<string, string> = {}
          for (const path of salvaged.paths) {
            files[path] = workspace.files[path]
          }
          onEvent?.({
            type: 'status',
            text:
              locale === 'en'
                ? `Took files from the chat: ${salvaged.paths.join(', ')}.`
                : `已从对话收下：${salvaged.paths.join(', ')}。`,
            turn,
          })
          onEvent?.({
            type: 'tool_end',
            toolName: 'write_file',
            toolArgs: JSON.stringify({ path: salvaged.paths.join(', ') }),
            toolResult:
              locale === 'en'
                ? `Took from chat: ${salvaged.paths.join(', ')}`
                : `已从对话收下：${salvaged.paths.join(', ')}`,
            turn,
            files,
            dirtyPaths: salvaged.paths,
            entry: workspace.meta.entry,
            name: workspace.meta.name,
            icon:
              workspace.meta.icon === undefined
                ? undefined
                : workspace.meta.icon,
          })
        }
        if (content) {
          llmMessages.push({
            role: 'assistant',
            content,
            reasoning_content: assistantReasoning(response.thinking),
          })
        }
        const emptyStarter = isEmptyStarterApp(workspace.files)
        const afterSalvage = decideSuiteChatAfterReply({
          locale,
          salvaged: Boolean(salvaged),
          emptyStarter,
          truncated: response.finishReason === 'length',
          lengthContinues,
        })
        if (afterSalvage.action === 'preview_and_finish') {
          const preview = await executeAgentTool(workspace, {
            id: 'suite_preview',
            name: 'check_preview',
            arguments: '{}',
          })
          onEvent?.({
            type: 'tool_end',
            toolName: 'check_preview',
            toolResult: preview.content,
            isError: preview.isError,
            turn,
            previewCheckOk: workspace.lastPreviewCheckOk,
          })
          workspace.finished = true
          workspace.finishSummary =
            locale === 'en' ? 'The page is ready.' : '页面已更新。'
          endReason = 'finished'
          emitDoneEvent(onEvent, workspace, workspace.finishSummary, endReason)
          break
        }
        if (afterSalvage.action === 'length_continue') {
          lengthContinues += 1
          llmMessages.push({ role: 'user', content: afterSalvage.hint })
          continue
        }
        workspace.finished = true
        workspace.finishSummary = suiteChatIncompleteSummary(
          locale,
          emptyStarter,
        )
        endReason = 'incomplete'
        emitDoneEvent(onEvent, workspace, workspace.finishSummary, endReason)
        break
      }
      const decision = decideNoToolCalls({
        locale,
        workspaceTag: policy.workspaceTag,
        mutated: workspace.mutatedThisRun,
        hasFiles: Object.keys(workspace.files).length > 0,
        hasAssistantText: Boolean(content),
        assistantText: content || assistantSummary,
        finishReason: response.finishReason || 'stop',
        lengthContinues,
        finishNudged,
        retryNoToolTextOnce: policy.retryNoToolTextOnce === true,
        pageRetried: noToolTextRetried,
        awaiting: Boolean(workspace.awaitingUser),
        finished: workspace.finished,
        previewOk:
          workspace.lastPreviewCheckOk || workspace.lastPreviewUnsupported,
        finishReady: finishGatesAllow(workspace),
        skipNudge: skipNudgeForLoop(
          pack.loop.skipEndCheck === true,
          policy.runEndCheck === true,
        ),
        packId: pack.id,
        emptyVoxelIsland: voxelEmptyIslandFinishGateMessage(
          workspace.files,
          pack.id,
          workspace.meta.requestedCapabilities || undefined,
          locale === 'en' ? 'en' : 'zh-CN',
        ) != null,
      })
      if (decision.action === 'length_continue') {
        lengthContinues += 1
        if (content) {
          llmMessages.push({
            role: 'assistant',
            content,
            reasoning_content: assistantReasoning(response.thinking),
          })
        }
        llmMessages.push({ role: 'user', content: decision.hint })
        continue
      }
      if (decision.action === 'page_retry') {
        noToolTextRetried = true
        if (content) {
          llmMessages.push({
            role: 'assistant',
            content,
            reasoning_content: assistantReasoning(response.thinking),
          })
        }
        llmMessages.push({ role: 'user', content: decision.hint })
        continue
      }
      if (
        decision.action === 'nudge_finish' ||
        decision.action === 'force_finish'
      ) {
        finishNudged = true
        if (content) {
          llmMessages.push({
            role: 'assistant',
            content,
            reasoning_content: assistantReasoning(response.thinking),
          })
        }
        llmMessages.push({ role: 'user', content: decision.hint })
        continue
      }
      if (decision.action === 'awaiting_user') {
        if (content) {
          llmMessages.push({
            role: 'assistant',
            content,
            reasoning_content: assistantReasoning(response.thinking),
          })
        }
        emitNeedsInput(decision.question)
        break
      }
      if (decision.action === 'done') {
        if (content) {
          llmMessages.push({
            role: 'assistant',
            content,
            reasoning_content: assistantReasoning(response.thinking),
          })
        }
        workspace.finished = true
        workspace.finishSummary =
          decision.endReason === 'incomplete'
            ? content ||
              assistantSummary ||
              t('studio.endCheck.incompleteUser')
            : content ||
              assistantSummary ||
              (workspace.mutatedThisRun
                ? t('studio.loop.endedRound')
                : t('studio.loop.replied'))
        endReason = decision.endReason
        emitDoneEvent(onEvent, workspace, workspace.finishSummary, endReason)
        break
      }
      const errKind = decision.action === 'error' ? decision.kind : 'no_answer_no_edit'
      const msg =
        errKind === 'page_need_tool'
          ? t('studio.loop.pageNeedTool')
          : errKind === 'no_answer_no_files'
            ? t('studio.loop.noAnswerNoFiles')
            : t('studio.loop.noAnswerNoEdit')
      onEvent?.({ type: 'error', text: msg, turn })
      throw new ApiRequestError(msg)
    }

    llmMessages.push({
      role: 'assistant',
      content: content || null,
      reasoning_content: assistantReasoning(response.thinking),
      tool_calls: toolCalls.map((tc) => ({
        id: tc.id,
        type: 'function' as const,
        function: {
          name: tc.function.name,
          arguments: tc.function.arguments || '{}',
        },
      })) as ToolCallApi[],
    })

    const piecesById = response.httpArgPiecesByCallId || {}
    const scheduled = toolCalls.map((tc) => ({
      id: tc.id,
      name: canonicalAgentToolName(tc.function.name),
      arguments: tc.function.arguments || '{}',
      httpArgPieces:
        piecesById[tc.id] || piecesFromRawToolArguments(tc.function.arguments),
    }))
    const groups = planToolGroups(scheduled, {
      studioMode: workspace.meta.studioMode,
      maxParallelToolCalls: absorb.parallel
        ? DEFAULT_MAX_PARALLEL_TOOL_CALLS
        : 1,
    })

    let planTouchedThisTurn = false
    for (const group of groups) {
      for (const call of group) {
        onEvent?.({
          type: 'tool_start',
          toolName: call.name,
          toolArgs: call.arguments,
          turn,
        })
        trace('tool_call', {
          name: call.name,
          args: slimToolEventArgs(call.name, call.arguments),
        })
      }
      const groupResults = await Promise.all(
        group.map(async (call) => {
          const typed: ToolCall = {
            id: call.id,
            name: call.name,
            arguments: call.arguments,
          }
          let result: { content: string; isError?: boolean; images?: string[] }
          let jobStarted = false
          if (
            shortCtx?.discloseToolsByTurn &&
            !isMinicpmDisclosedTool(
              call.name,
              workspace.lastPreviewCheckOk || workspace.lastPreviewUnsupported,
            )
          ) {
            result = {
              content: minicpmDiscloseBlockedReceipt(call.name),
              isError: true,
            }
          } else if (!offeredToolNames.includes(call.name)) {
            result = {
              content: unknownToolMessage(call.name, offeredToolNames),
              isError: true,
            }
          } else if (absorb.jobs && isBackgroundJobTool(call.name)) {
            const started = jobBoard.tryStart(call.name, async () => {
              if (isGatewayTool(call.name)) {
                const out = await executeGatewayTool(typed)
                return { content: out.content, isError: out.isError }
              }
              const out = await executeAgentTool(workspace, typed, {
                allowHeavyProjects,
                partialWrite: recoveredIds.has(call.id),
                transcript: history,
              })
              return {
                content: out.content,
                isError: out.isError,
                images: out.images,
              }
            })
            if (started.ok) {
              trace('job_start', { id: started.id, name: call.name })
              result = { content: started.content }
              jobStarted = true
            } else {
              result = { content: started.content, isError: true }
            }
          } else if (isGatewayTool(call.name)) {
            result = await executeGatewayTool(typed)
          } else {
            result = await executeAgentTool(workspace, typed, {
              allowHeavyProjects,
              partialWrite: recoveredIds.has(call.id),
              transcript: history,
            })
          }
          return {
            call: typed,
            result,
            jobStarted,
            httpArgPieces: call.httpArgPieces,
          }
        }),
      )
      for (const { call, result, jobStarted, httpArgPieces: callPieces } of groupResults) {
        if (recoveredIds.has(call.id) && result.isError) {
          lastRecoveredWritePaths = lastRecoveredWritePaths.filter((p) => {
            try {
              const parsed = JSON.parse(call.arguments) as { path?: string }
              return parsed.path !== p
            } catch {
              return true
            }
          })
        }

        toolLog.push(
          `${result.isError ? '✗' : '✓'} ${call.name}${result.isError ? ` — ${result.content}` : ` — ${result.content}`}`,
        )
        if (call.name === 'write_file' || call.name === 'edit_file') {
          if (result.isError) {
            const kind = emptyWriteStreakKind(call.name, call.arguments)
            emptyWriteStreak = kind ? emptyWriteStreak + 1 : 0
          } else {
            emptyWriteStreak = 0
          }
          if (emptyWriteStreak >= EMPTY_WRITE_STREAK_LIMIT) {
            stopEmptyWrite = true
          }
        }
        if (
          !jobStarted &&
          noteToolErrorRepeat(
            errorRepeat,
            call.name,
            Boolean(result.isError),
            result.content,
          )
        ) {
          stopErrorRepeat = true
        }
        const dirty = toolDirtyPatch(
          call.name,
          call.arguments,
          workspace.files,
          result.isError,
        )
        const toolPathForPlan = workspacePathFromArgs(call.arguments)
        const emitCreatePlanThisTool =
          shouldEmitCreatePlanOnToolEnd(call.name, toolPathForPlan) ||
          workspace.emitCreatePlan
        if (workspace.emitCreatePlan) workspace.emitCreatePlan = false
        onEvent?.({
          type: 'tool_end',
          toolName: call.name,
          toolArgs: call.arguments,
          toolResult: result.content,
          isError: result.isError,
          turn,
          ...(dirty.files ? { files: dirty.files } : {}),
          ...(dirty.deletedPaths?.length
            ? { deletedPaths: dirty.deletedPaths }
            : {}),
          entry: workspace.meta.entry,
          name: workspace.meta.name,
          icon:
            workspace.meta.icon === undefined ? undefined : workspace.meta.icon,
          previewCheckOk:
            call.name === 'check_preview'
              ? workspace.lastPreviewCheckOk
              : undefined,
          hostTokens:
            policy.emitHostTokens && workspace.meta.hostTokens
              ? { ...workspace.meta.hostTokens }
              : undefined,
          colorScheme: policy.emitTheme
            ? workspace.meta.colorScheme
            : undefined,
          themeColor: policy.emitTheme ? workspace.meta.themeColor : undefined,
          taskBrief:
            call.name === 'update_task_brief'
              ? workspace.meta.taskBrief ?? null
              : undefined,
          createPlan: emitCreatePlanThisTool
            ? workspace.meta.createPlan ?? null
            : undefined,
        })
        if (!result.isError && emitCreatePlanThisTool) {
          planTouchedThisTurn = true
        }
        const wireArguments = wireFileToolArguments(
          call.name,
          call.arguments,
          result.isError,
        )
        const httpArgPieces = wireFileToolHttpPieces(
          call.name,
          callPieces,
          result.isError,
        )
        trace('tool_result', {
          name: call.name,
          isError: Boolean(result.isError),
          args: slimToolEventArgs(call.name, call.arguments, result.isError),
          ...(wireArguments !== undefined
            ? { wireArguments, turn }
            : {}),
          ...(httpArgPieces ? { httpArgPieces } : {}),
        })
        const receipt = shortCtx?.capToolReceipts
          ? capMinicpmToolReceipt(result.content)
          : result.content
        llmMessages.push({
          role: 'tool',
          tool_call_id: call.id,
          content: buildToolResultContent({
            content: receipt,
            images: result.images,
            canReadImages: providerSupportsVision(runSettings),
          }),
        })
      }
      if (stopEmptyWrite || stopErrorRepeat) break
    }

    if (
      !stopEmptyWrite &&
      !stopErrorRepeat &&
      shouldRemindEmptyWrite(emptyWriteStreak)
    ) {
      llmMessages.push({
        role: 'user',
        content: emptyWriteStreakReminder(),
      })
    }

    if (stopEmptyWrite) {
      finishByStop(emptyWriteStreakMessage(), turn)
      break
    }

    if (stopErrorRepeat) {
      finishByStop(errorRepeatMessage(undefined, errorRepeat.stop), turn)
      break
    }

    const waitingConfirm =
      waitingForCreatePlanConfirm(workspace.files, workspace.meta.createPlan) &&
      (planTouchedThisTurn || workspace.writeHeldForPlanStart)
    workspace.writeHeldForPlanStart = false
    // Host preference owns start; drop a leftover start-make ask so awaiting
    // does not beat waitingConfirm in the same turn (ask before plan write).
    if (
      waitingConfirm &&
      workspace.awaitingUser &&
      isCreateStartMakeAsk(
        workspace.awaitingUser.optionActions,
        workspace.awaitingUser.purpose || 'choice',
      )
    ) {
      workspace.awaitingUser = null
    }
    const afterTools = decideAfterTools({
      awaiting: Boolean(workspace.awaitingUser),
      finished: workspace.finished,
      atMaxTurns: maxTurns != null && turn === maxTurns,
      waitingConfirm,
    })
    if (afterTools.action === 'awaiting_user' && workspace.awaitingUser) {
      workspace.liveAsk = null
      workspace.finished = false
      workspace.finishSummary = ''
      emitNeedsInput(
        workspace.awaitingUser.question,
        workspace.awaitingUser.options,
        workspace.awaitingUser.purpose,
        workspace.awaitingUser.rows,
        workspace.awaitingUser.optionActions,
      )
      break
    }

    if (afterTools.action === 'done' && afterTools.endReason === 'effort_cap') {
      workspace.finished = true
      workspace.finishSummary =
        assistantSummary || t('studio.endCheck.effortCapUser')
      endReason = 'effort_cap'
      emitDoneEvent(onEvent, workspace, workspace.finishSummary, endReason)
      break
    }

    if (afterTools.action === 'done' && afterTools.endReason === 'finished') {
      workspace.liveAsk = null
      finishedViaFinishTool = true
      endReason = 'finished'
      emitDoneEvent(onEvent, workspace, workspace.finishSummary, endReason)
      break
    }

    if (workspace.liveAsk) {
      if (workspace.liveAsk.question !== lastEmittedLiveAsk) {
        lastEmittedLiveAsk = workspace.liveAsk.question
        onEvent?.({
          type: 'live_ask',
          question: workspace.liveAsk.question,
          options: workspace.liveAsk.options,
          purpose: 'plan',
          text: workspace.liveAsk.question,
          ...(workspace.liveAsk.rows?.length
            ? { rows: workspace.liveAsk.rows }
            : {}),
        })
      }
    } else {
      lastEmittedLiveAsk = ''
    }

    if (continueAfterSalvage) {
      llmMessages.push({
        role: 'user',
        content: lengthTruncateUserHint(lastRecoveredWritePaths),
      })
    }
  }

  if (workspace.awaitingUser) {
    workspace.liveAsk = null
  } else if (
    workspace.liveAsk &&
    shouldPromoteUnansweredLiveAsk({
      finishedViaFinish: finishedViaFinishTool,
      awaitingUser: false,
      endReason,
    })
  ) {
    const live = workspace.liveAsk
    workspace.liveAsk = null
    emitNeedsInput(live.question, live.options, 'plan', live.rows)
  } else {
    workspace.liveAsk = null
  }

  // Prefer awaitingUser over endReason: nested emitNeedsInput assigns endReason
  // inside a closure, which TS control-flow does not track across the loop.
  if (
    !workspace.awaitingUser &&
    !sessionExpired &&
    !stopEmptyWrite &&
    !workspace.files['index.html'] &&
    !workspace.files[workspace.meta.entry]
  ) {
    throw new ApiRequestError(t('studio.loop.missingEntryHtml'))
  }

  jobBoard.cancelAll()

  return {
    workspace,
    assistantSummary:
      workspace.awaitingUser?.question ||
      workspace.finishSummary ||
      assistantSummary ||
      (workspace.mutatedThisRun
        ? t('studio.loop.updatedApp')
        : t('studio.loop.replied')),
    toolLog,
    usage: usageTotal,
    model: runModel,
    providerId: runSettings.effortBindings?.[effortTier]?.providerId?.trim() || undefined,
    endReason,
  }
}
