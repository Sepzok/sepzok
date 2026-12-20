import { RECORDS_V2_SCHEMA, STARTER_RECORD_SCHEMA } from '../../../durableStore/starterRecords.ts'
import { detectHostCapabilityUse, starterRecordMethods } from '../../../hostCapabilityDeclaration.ts'
import {
  formatPreviewCheckContent,
  runPreviewCheck,
} from '../../previewCheck.ts'
import { isVoxelPreviewWorkspace, runVoxelPreviewCheck } from '../../voxelPreviewCheck.ts'
import {
  emptyStarterFinishGateMessage,
  emptyStarterPreviewGateMessage,
  voxelEmptyIslandFinishGateMessage,
} from '../../../studio/emptyStarter.ts'
import { OFFICIAL_HARNESS_IDS } from '../../harnessPacks/types.ts'
import { isVoxelWorldApp } from '../../../voxel/identity.ts'
import {
  appTestsGateSatisfied,
  evaluateRunTestsOk,
  formatAppTestContent,
  hasRunnableAppTests,
  listUiTestPaths,
  runAppTests,
  runTestsCoversPresentSuites,
  testsRequirePresent,
  testsRequireUi,
  thinUiTestRejectMessage,
  type AppTestSuite,
  type CapabilityTestMode,
} from '../../appTestRunner.ts'
import type { ToolCall, ToolResult, WorkspaceState } from '../types.ts'
import { parseArgs } from '../workspace.ts'
import { resolveAskPurpose } from '../../askResume.ts'
import { disposePreviewInteract } from '../../previewInteract.ts'
import {
  appendCreatePlanFinishOpenItemsReceipt,
  createPlanFinishItemsBlock,
  createPlanIconTickStatus,
  formatCreatePlanFinishOpenItemsMessage,
  formatCreatePlanIconRequiredMessage,
  isCreateExecuting,
  markCreatePlanPreviewPassed,
  sealCreatePlanEdition,
  unconfirmedEmptyStarterFinishMessage,
} from '../../../studio/createPlan.ts'
import { persistCreatePlanFile } from '../../../studio/planSync.ts'
import {
  createPlanConfirmedAskBlockMessage,
  hostAskBlockedByPhase,
  shouldBlockAskAfterCreatePlanConfirm,
  shouldBlockAskWhileWaitingCreatePlanConfirm,
  unconfirmedPlanAskBlockMessage,
} from '../../../studio/ideaDiscuss.ts'
import { isHostEmittableAction } from '../../../studio/studioEvents/catalog.ts'
import { emitModelAsk } from '../../../studio/studioEvents/emit.ts'
import {
  askRowsNeedRewrite,
  normalizeAskRows,
  withAskRows,
} from '../../askRows.ts'
import {
  receiptAskFeedbackSuffix,
  receiptAskOptionsSuffix,
  receiptAskPaused,
  receiptDefaultFinished,
  receiptFinishIgnoredForAsk,
  receiptFinished,
  receiptPlanAskContinue,
  receiptPlanAskIgnored,
} from '../toolReceipt.ts'
import { hostBridgeFinishBlockReason } from '../../hostBridgeContract.ts'
import {
  finishNextStepContainsFilePath,
  finishNextStepContainsToolName,
  normalizeFinishNextSteps,
} from '../finishNextSteps.ts'

/** Soft check: empty or clearly developer-facing ask copy. */
export function askUserCopyNeedsRewrite(
  question: string,
  options?: string[],
): string | null {
  const q = question.trim()
  if (!q) return 'question 不能为空'
  const parts = [q, ...(options || [])]
  if (parts.some((part) => finishNextStepContainsToolName(part))) {
    return '问题/选项含工具名，请改成生活化短句后再 ask_user'
  }
  if (parts.some((part) => finishNextStepContainsFilePath(part))) {
    return '问题/选项含文件路径，请改成生活化短句后再 ask_user'
  }
  const blob = parts.join('\n')
  // snake_case / dotted API ids as primary ask
  if (
    /[`'"][a-z][a-z0-9_.]*[`'"]/i.test(blob) &&
    /_(id|name|type|status|ids)\b/i.test(blob)
  ) {
    return '请用业务说法提问（勿把字段 API 名当主文案），可再试 ask_user'
  }
  return null
}

const ASK_OPTION_SPLIT = /\s*(?:\/|、|，|,|;|；|\|)\s*|\n+/

function trimAskOptionList(items: string[]): string[] | undefined {
  const options = items.map((item) => item.trim()).filter(Boolean).slice(0, 6)
  return options.length ? options : undefined
}

export function normalizeAskUserThen(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const ids = raw.map((item) => String(item ?? '').trim()).filter(Boolean)
  return ids.length ? ids : undefined
}

export function normalizeAskUserOptions(raw: unknown): string[] | undefined {
  if (Array.isArray(raw)) {
    return trimAskOptionList(raw.map((item) => String(item ?? '')))
  }
  if (typeof raw !== 'string') return undefined
  const text = raw.trim()
  if (!text) return undefined
  if (text.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(text)
      if (Array.isArray(parsed)) {
        return trimAskOptionList(parsed.map((item) => String(item ?? '')))
      }
    } catch {
      /* split below */
    }
  }
  const parts = text.split(ASK_OPTION_SPLIT).map((part) => part.trim()).filter(Boolean)
  return parts.length >= 2 ? parts.slice(0, 6) : undefined
}

export function prepareRecords({meta,files,startedUsable}:WorkspaceState) {
  if (!startedUsable && meta.requestedCapabilities?.some(r=>r.connectionId==='sepzok-session')) meta.recordContractVersion=1
  const declared = meta.requestedCapabilities
  if (declared === null || meta.recordDeclaration === 'cleared') return
  if (meta.studioMode === 'app' &&
      !Object.prototype.hasOwnProperty.call(files, 'db-schema.json') &&
      starterRecordMethods(files).size) {
    files['db-schema.json'] = files['shared/records.js']?.startsWith(';(function installAppRecordsV2() {')
      ? RECORDS_V2_SCHEMA : STARTER_RECORD_SCHEMA
  }
  if (!files['db-schema.json']) return
  const detected = detectHostCapabilityUse(files)
  const use = detected.find(r=>r.connectionId==='sepzok-store')
  if (!use) return
  if (!startedUsable) meta.recordContractVersion = 1
  if (declared !== undefined && meta.recordDeclaration !== 'managed') {
    meta.recordDeclaration = 'explicit'
    return
  }
  meta.recordDeclaration = 'managed'
  const next = [...(declared ?? []).filter(r=>r.connectionId!=='sepzok-store'),use]
  const save = detected.find(r => r.connectionId === 'sepzok-files')
  if (save && starterRecordMethods(files).has('export') && !next.some(r => r.connectionId === save.connectionId))
    next.push(save)
  meta.requestedCapabilities = next
}

export async function execCheckPreview(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const name = call.name
  prepareRecords(workspace)
  const maxCheck = workspace.maxCheckPreviewPerRun
  if (maxCheck != null && workspace.checkPreviewCount >= maxCheck) {
    workspace.lastPreviewCheckOk = false
    return {
      toolCallId: call.id,
      name,
      content: [
        `本轮 check_preview 已达上限（${maxCheck}）。`,
        '勿再重复 check。预览未通过时禁止 finish；请下轮继续修复后再 check_preview → finish。',
        '若错误来自 sepzok.capability / sepzok.share，检查授权与网关配对，勿臆造桥不存在。',
      ].join('\n'),
      isError: true,
    }
  }
  const args = parseArgs<{ waitMs?: number }>(call.arguments)
  workspace.checkPreviewCount += 1
  const emptyGate = emptyStarterPreviewGateMessage(
    workspace.files,
    workspace.locale === 'en' ? 'en' : 'zh-CN',
    {
      harnessPackId: workspace.harnessPackId,
      requestedCapabilities: workspace.meta.requestedCapabilities || undefined,
    },
  )
  if (emptyGate) {
    workspace.lastPreviewUnsupported = false
    workspace.lastPreviewCheckOk = false
    return {
      toolCallId: call.id,
      name,
      content: emptyGate,
      isError: true,
    }
  }
  const voxelPreview = isVoxelPreviewWorkspace({
    files: workspace.files,
    requestedCapabilities: workspace.meta.requestedCapabilities || undefined,
    harnessPackId: workspace.harnessPackId,
  })
  const result = voxelPreview
    ? await runVoxelPreviewCheck({
        recordContractVersion: workspace.meta.recordContractVersion,
        files: workspace.files,
        entry: workspace.meta.entry || 'index.html',
        appId: workspace.currentAppId,
        requestedCapabilities: workspace.meta.requestedCapabilities || undefined,
        harnessPackId: workspace.harnessPackId,
        waitMs: args.waitMs,
      })
    : await runPreviewCheck({
        recordContractVersion: workspace.meta.recordContractVersion,
        requestedCapabilities: workspace.meta.requestedCapabilities ?? undefined,
        files: workspace.files,
        entry: workspace.meta.entry || 'index.html',
        waitMs: args.waitMs,
        previewHost: 'run',
        locale: workspace.locale === 'en' ? 'en' : 'zh-CN',
      })
  const previewHost = result.previewHost || (voxelPreview ? 'voxel' : 'run')
  workspace.lastPreviewUnsupported = Boolean(result.unsupported)
  workspace.lastPreviewCheckOk = result.ok && !result.unsupported
  workspace.lastPreviewHost = previewHost
  const content = formatPreviewCheckContent(
    { ...result, previewHost },
    workspace.checkPreviewCount,
    maxCheck,
  )
  if (result.ok && !result.unsupported) {
    const hostBridge = hostBridgeFinishBlockReason({
      startedUsable: workspace.startedUsable,
      files: workspace.files,
      quickActions: workspace.meta.quickActions,
      provideActions: workspace.meta.createPlan?.provideActions === true,
      invokeActions: workspace.meta.createPlan?.invokeActions,
      requestedCapabilities: workspace.meta.requestedCapabilities,
      invokeActionKeys: workspace.meta.createIdeaHint?.invokeActionKeys,
      locale: workspace.locale === 'en' ? 'en' : 'zh-CN',
    })
    if (hostBridge) {
      workspace.lastPreviewCheckOk = false
      return {
        toolCallId: call.id,
        name,
        content: hostBridge,
        isError: true,
      }
    }
    tickCreatePlanPreviewIfReady(workspace)
    return { toolCallId: call.id, name, content }
  }
  if (result.unsupported) {
    tickCreatePlanPreviewIfReady(workspace)
    return { toolCallId: call.id, name, content }
  }
  return {
    toolCallId: call.id,
    name,
    content,
    isError: true,
  }
}

export async function execRunTests(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const name = call.name
  const maxTests = workspace.maxRunTestsPerRun
  if (maxTests != null && workspace.runTestsCount >= maxTests) {
    workspace.lastRunTestsOk = false
    return {
      toolCallId: call.id,
      name,
      content: [
        `本轮 run_tests 已达上限（${maxTests}）。`,
        '先改代码再测；不要不改代码就重跑。测试没过不能 finish。',
      ].join('\n'),
      isError: true,
    }
  }
  const args = parseArgs<{
    suite?: string
    waitMs?: number
    capabilityMode?: string
  }>(call.arguments)
  const suiteRaw = String(args.suite || 'all')
  const suite: AppTestSuite =
    suiteRaw === 'ui' || suiteRaw === 'unit' || suiteRaw === 'all'
      ? suiteRaw
      : 'all'
  const capabilityMode: CapabilityTestMode =
    args.capabilityMode === 'live' ? 'live' : 'stub'
  workspace.runTestsCount += 1
  const wantUi = suite === 'ui' || suite === 'all'
  if (wantUi) {
    const thin = thinUiTestRejectMessage(workspace.files)
    if (thin) {
      workspace.lastRunTestsOk = false
      workspace.lastRunTestsSuite = suite
      return {
        toolCallId: call.id,
        name,
        content: thin,
        isError: true,
      }
    }
  }
  if (wantUi && listUiTestPaths(workspace.files).length) prepareRecords(workspace)
  const result = await runAppTests({
    recordContractVersion: workspace.meta.recordContractVersion,
    requestedCapabilities: workspace.meta.recordDeclaration === 'cleared' ? undefined : workspace.meta.requestedCapabilities ?? undefined,
    files: workspace.files,
    entry: workspace.meta.entry || 'index.html',
    suite,
    waitMs: args.waitMs,
    capabilityMode,
    appId: workspace.currentAppId,
  })
  workspace.lastRunTestsUnsupported = Boolean(result.unsupported)
  workspace.lastRunTestsSuite = suite
  const covered = runTestsCoversPresentSuites(workspace.files, suite)
  // empty only OK when workspace truly has no tests; never open finish via empty+partial
  workspace.lastRunTestsOk = evaluateRunTestsOk({
    result,
    files: workspace.files,
    suite,
  })
  const content = formatAppTestContent(
    result,
    workspace.runTestsCount,
    maxTests,
  )
  const images = result.screenshots.map((s) => s.dataUrl)
  if (result.unsupported) {
    return {
      toolCallId: call.id,
      name,
      content,
      images: images.length ? images : undefined,
    }
  }
  if (result.empty && !hasRunnableAppTests(workspace.files)) {
    return { toolCallId: call.id, name, content }
  }
  if (result.ok && !result.empty && covered) {
    tickCreatePlanPreviewIfReady(workspace)
    return {
      toolCallId: call.id,
      name,
      content,
      images: images.length ? images : undefined,
    }
  }
  const coverNote =
    result.ok && !result.empty && !covered
      ? '\n未覆盖全部测试套件：工作区同时有 ui/unit 时请用 suite=all（或默认）。'
      : ''
  return {
    toolCallId: call.id,
    name,
    content: content + coverNote,
    isError: true,
    images: images.length ? images : undefined,
  }
}

export function execAskUser(workspace: WorkspaceState, call: ToolCall): ToolResult {
  const name = call.name
  const args = parseArgs<{
    question?: string
    options?: unknown
    purpose?: unknown
    assumption?: unknown
    rows?: unknown
    then?: unknown
  }>(call.arguments)
  const question = String(args.question ?? '').trim()
  const rawOptions = normalizeAskUserOptions(args.options)
  const optionActions = normalizeAskUserThen(args.then)
  if (optionActions) {
    if (!rawOptions || optionActions.length !== rawOptions.length) {
      return {
        toolCallId: call.id,
        name,
        content:
          workspace.locale === 'en'
            ? 'then must be the same length as options, and each id must be a host catalog action.'
            : 'then 须与 options 等长，且每项须是宿主动作表里的 id。',
        isError: true,
      }
    }
    if (optionActions.some((id) => !isHostEmittableAction(id))) {
      return {
        toolCallId: call.id,
        name,
        content:
          workspace.locale === 'en'
            ? 'then contains an unknown or non-button action id.'
            : 'then 含有未知或不能由按钮发出的动作 id。',
        isError: true,
      }
    }
  }
  const rows = normalizeAskRows(args.rows)
  const purpose = resolveAskPurpose({
    purpose: args.purpose,
    mutatedThisRun: workspace.mutatedThisRun,
    previewReady:
      workspace.lastPreviewCheckOk || workspace.lastPreviewUnsupported,
    hasOptions: Boolean(rawOptions?.length),
  })
  const options = purpose === 'feedback' ? undefined : rawOptions
  const storedRows = purpose === 'feedback' ? undefined : rows
  const rewrite =
    askUserCopyNeedsRewrite(question, [
      ...(options || []),
      ...(rows || []).flatMap((row) => [row.label, row.detail]),
    ]) || askRowsNeedRewrite(rows)
  if (rewrite) {
    return {
      toolCallId: call.id,
      name,
      content: rewrite,
      isError: true,
    }
  }
  const waitingUnconfirmed = shouldBlockAskWhileWaitingCreatePlanConfirm({
    files: workspace.files,
    createPlan: workspace.meta.createPlan,
  })
  const confirmedEmpty = shouldBlockAskAfterCreatePlanConfirm({
    files: workspace.files,
    createPlan: workspace.meta.createPlan,
  })
  if (
    hostAskBlockedByPhase({
      purpose,
      optionActions,
      waitingUnconfirmed,
      confirmedEmpty,
    })
  ) {
    return {
      toolCallId: call.id,
      name,
      content: waitingUnconfirmed
        ? unconfirmedPlanAskBlockMessage(workspace.locale)
        : createPlanConfirmedAskBlockMessage(workspace.locale),
      isError: true,
    }
  }
  if (purpose === 'plan') {
    const assumption = String(args.assumption ?? '').trim() || question
    if (workspace.awaitingUser) {
      return {
        toolCallId: call.id,
        name,
        content: receiptPlanAskIgnored(workspace.locale),
      }
    }
    workspace.liveAsk = withAskRows(
      {
        question,
        ...(options?.length ? { options } : {}),
        purpose: 'plan' as const,
        assumption,
      },
      storedRows,
    )
    return {
      toolCallId: call.id,
      name,
      content: receiptPlanAskContinue(assumption, workspace.locale),
    }
  }
  workspace.liveAsk = null
  workspace.awaitingUser = withAskRows(
    {
      question,
      options,
      purpose,
      ...(optionActions?.length ? { optionActions } : {}),
    },
    storedRows,
  )
  emitModelAsk(
    {
      createPlan: workspace.meta.createPlan,
      pendingAsk: workspace.awaitingUser,
    },
    optionActions,
  )
  // ask_user wins over finish in the same batch
  workspace.finished = false
  workspace.finishSummary = ''
  const extra =
    purpose === 'feedback'
      ? receiptAskFeedbackSuffix(workspace.locale)
      : options?.length
        ? receiptAskOptionsSuffix(options, workspace.locale)
        : ''
  return {
    toolCallId: call.id,
    name,
    content: receiptAskPaused(question, extra, workspace.locale),
  }
}

function previewPassedForPlan(workspace: WorkspaceState): boolean {
  const previewOk =
    workspace.lastPreviewCheckOk || workspace.lastPreviewUnsupported
  if (!previewOk) return false
  if (testsFinishBlockReason(workspace)) return false
  return appTestsGateSatisfied({
    files: workspace.files,
    lastRunTestsOk: workspace.lastRunTestsOk,
    lastRunTestsUnsupported: workspace.lastRunTestsUnsupported,
    lastRunTestsSuite: workspace.lastRunTestsSuite,
    requirePresent: testsRequirePresent(
      workspace.requireTests,
      workspace.startedUsable,
    ),
    requireUi: testsRequireUi(workspace.requireTests, workspace.startedUsable),
  })
}

export function testsFinishBlockReason(workspace: WorkspaceState): string | null {
  const studioMode = workspace.meta.studioMode || 'app'
  if (studioMode !== 'app' || !workspace.mutatedThisRun) return null
  if (workspace.requireTests === 'never') return null
  const requireUi = testsRequireUi(workspace.requireTests, workspace.startedUsable)
  const requirePresent = testsRequirePresent(
    workspace.requireTests,
    workspace.startedUsable,
  )
  const thin = thinUiTestRejectMessage(workspace.files)
  if (requireUi && thin) return thin
  if (requireUi && listUiTestPaths(workspace.files).length === 0) {
    return '已是可用应用，改主路径须维护 tests/ui.js（含 click / fill / expectText）并 run_tests 通过。'
  }
  if (
    !appTestsGateSatisfied({
      files: workspace.files,
      lastRunTestsOk: workspace.lastRunTestsOk,
      lastRunTestsUnsupported: workspace.lastRunTestsUnsupported,
      lastRunTestsSuite: workspace.lastRunTestsSuite,
      requirePresent,
      requireUi,
    })
  ) {
    if (requirePresent || hasRunnableAppTests(workspace.files)) {
      return '须 run_tests 通过才能 finish。'
    }
  }
  return null
}

function tickCreatePlanPreviewIfReady(workspace: WorkspaceState): void {
  const plan = workspace.meta.createPlan
  if (!plan) return
  if (!previewPassedForPlan(workspace)) return
  workspace.meta.createPlan = markCreatePlanPreviewPassed(plan)
}

/** Why finish would reject now. null ⇒ execFinish would accept (skin/scene persist still run). */
export function finishBlockReason(workspace: WorkspaceState): string | null {
  prepareRecords(workspace)
  if (workspace.awaitingUser) {
    return receiptFinishIgnoredForAsk(workspace.locale)
  }
  if (workspace.pendingEditionWrites?.size) {
    const files = [...workspace.pendingEditionWrites].join(', ')
    return workspace.locale === 'en'
      ? `Complete the plan, retry the deferred changes to ${files}, then check the preview.`
      : `${files} 的修改未执行。请补全计划，重新修改这些文件，再检查预览。`
  }
  const waitConfirm = unconfirmedEmptyStarterFinishMessage(
    workspace.files,
    workspace.meta.createPlan,
    workspace.locale === 'en' ? 'en' : 'zh-CN',
  )
  if (waitConfirm) return waitConfirm
  const emptyFinish = emptyStarterFinishGateMessage(
    workspace.files,
    workspace.harnessPackId,
    workspace.locale === 'en' ? 'en' : 'zh-CN',
    isCreateExecuting(workspace.meta.createPlan),
  )
  if (emptyFinish) return emptyFinish
  const voxelFinish = voxelEmptyIslandFinishGateMessage(
    workspace.files,
    workspace.harnessPackId,
    workspace.meta.requestedCapabilities || undefined,
    workspace.locale === 'en' ? 'en' : 'zh-CN',
  )
  if (voxelFinish) return voxelFinish
  const hostBridge = hostBridgeFinishBlockReason({
    startedUsable: workspace.startedUsable,
    files: workspace.files,
    quickActions: workspace.meta.quickActions,
    provideActions: workspace.meta.createPlan?.provideActions === true,
    invokeActions: workspace.meta.createPlan?.invokeActions,
    requestedCapabilities: workspace.meta.requestedCapabilities,
    invokeActionKeys: workspace.meta.createIdeaHint?.invokeActionKeys,
    locale: workspace.locale === 'en' ? 'en' : 'zh-CN',
  })
  if (hostBridge) return hostBridge
  const testsBlocked = testsFinishBlockReason(workspace)
  if (testsBlocked) return testsBlocked
  return null
}

/** Loop finishReady: preview (and tests) passed; open todo/doing items block. */
export function finishGatesAllow(workspace: WorkspaceState): boolean {
  if (finishBlockReason(workspace)) return false
  if (
    workspace.harnessPackId === OFFICIAL_HARNESS_IDS.voxel ||
    isVoxelWorldApp({
      files: workspace.files,
      requestedCapabilities: workspace.meta.requestedCapabilities || undefined,
    })
  ) {
    if (
      workspace.mutatedThisRun &&
      createPlanIconTickStatus(workspace.meta.createPlan) !== 'done'
    ) {
      return false
    }
    return previewPassedForPlan(workspace) || !workspace.mutatedThisRun
  }
  const studioMode = workspace.meta.studioMode || 'app'
  if (studioMode === 'app' && workspace.mutatedThisRun) {
    if (!previewPassedForPlan(workspace)) return false
    if (createPlanFinishItemsBlock(workspace.meta.createPlan)) {
      return false
    }
    return true
  }
  return true
}

/**
 * Final state shared by every finished exit (finish tool and gated stop).
 * Seals the create plan, persists plan/app-spec files, disposes preview interact.
 * Caller sets finished / finishSummary / endReason itself.
 */
export function finalizeFinishedWorkspace(workspace: WorkspaceState): void {
  if (workspace.mutatedThisRun && workspace.meta.createPlan) {
    workspace.meta.createPlan = sealCreatePlanEdition(workspace.meta.createPlan)
    workspace.files = persistCreatePlanFile(
      workspace.files,
      workspace.meta.createPlan,
    )
  }
  workspace.finished = true
  disposePreviewInteract()
}

export async function execFinish(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const name = call.name
  const { summary, next_steps } = parseArgs<{
    summary: string
    next_steps?: unknown
  }>(call.arguments)
  const blocked = finishBlockReason(workspace)
  if (blocked) {
    return {
      toolCallId: call.id,
      name,
      content: blocked,
      isError: true,
    }
  }
  const studioMode = workspace.meta.studioMode || 'app'
  const voxelWorkspace =
    workspace.harnessPackId === OFFICIAL_HARNESS_IDS.voxel ||
    isVoxelWorldApp({
      files: workspace.files,
      requestedCapabilities: workspace.meta.requestedCapabilities || undefined,
    })
  const locale = workspace.locale === 'en' ? 'en' : 'zh-CN'
  const itemsBlocked = voxelWorkspace
    ? createPlanIconTickStatus(workspace.meta.createPlan) !== 'done'
    : createPlanFinishItemsBlock(workspace.meta.createPlan)
  if (
    studioMode === 'app' &&
    workspace.mutatedThisRun &&
    itemsBlocked
  ) {
    return {
      toolCallId: call.id,
      name,
      content:
        formatCreatePlanFinishOpenItemsMessage(workspace.meta.createPlan, {
          locale,
          voxel: voxelWorkspace,
        }) ||
        (voxelWorkspace
          ? formatCreatePlanIconRequiredMessage(locale)
          : locale === 'en'
            ? 'Close every plan item (done or skipped with skipReason) before finish.'
            : '功能项须完成或跳过并写 skipReason，才能 finish。'),
      isError: true,
    }
  }
  finalizeFinishedWorkspace(workspace)
  workspace.finishSummary =
    summary?.trim() || receiptDefaultFinished(workspace.locale)
  workspace.finishNextSteps = normalizeFinishNextSteps(next_steps, {
    summary: workspace.finishSummary,
    locale,
  })
  const finished = receiptFinished(workspace.finishSummary, workspace.locale)
  return {
    toolCallId: call.id,
    name,
    content: appendCreatePlanFinishOpenItemsReceipt(finished, workspace.meta.createPlan, {
      locale: workspace.locale === 'en' ? 'en' : 'zh-CN',
      voxel: voxelWorkspace,
    }),
  }
}
