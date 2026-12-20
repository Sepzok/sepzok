/**
 * Android installed-app Studio loop: start/abort/resumeAsk via SepzokAndroid.studioAgentRpc.
 * iOS / desktop / browser keep TypeScript runToolLoop (no native studioAgentRpc on iOS yet).
 */
import { isAndroidShell } from './a2hs.ts'
import { historyToNativeRows, historyWindowSummaryCap } from './agent/history.ts'
import { isEmptyStarterApp } from './studio/emptyStarter.ts'
import { isMinicpm2bPackId, isMinicpmFamilyPackId } from './agent/harnessPacks/types.ts'
import {
  appWorkHint,
  minicpm2bWorkHint,
  minicpmWorkHint,
} from './agent/runners/hints.ts'
import { agentOutputTokenCap } from './chatClient.ts'
import { toolsForPack } from './agent/tools/schemas.ts'
import {
  createWorkspace,
  normalizeRequestedCapabilitiesArg,
} from './agent/tools/workspace.ts'
import type { WorkspaceState } from './agent/tools/types.ts'
import type { CapabilityRequest } from './gateway/types.ts'
import { parseAppSpec, type AppSpec } from './studio/appSpec.ts'
import { GATEWAY_AGENT_TOOLS } from './gateway/tools.ts'
import { localizeToolList } from './agent/tools/schemaLocale.ts'
import { stripGuideConstraintTail } from './createGuide/guideConstraints.ts'
import { readAbsorbFlagsForPack } from './agent/kernel/absorbFlags.ts'
import { appendUserVisibleLangLine } from './agent/userVisibleLang.ts'
import { recordLlmUserTurn } from './llm/llmUserTurn.ts'
import { isLlmTraceEnabled } from './llm/agentEventLog.ts'
import { getLocale } from './i18n/runtime.ts'
import { getEffortLimits } from './agent/effortTier.ts'
import { loadLiveOutput } from './agent/liveOutput.ts'
import { providerSupportsVision } from './llm/visionCapability.ts'
import { addHostCustomEventListener } from './bridgeChannel.ts'
import { applyMinicpmShortCtxOverlay } from './agent/harnessPacks/catalog.ts'
import type { StudioHarnessPack } from './agent/harnessPacks/types.ts'
import type { AgentEvent, AgentRunResult } from './agent/kernel/types.ts'
import type { AppIcon, AppQuickAction } from '../types.ts'
import { normalizePorts } from './scene/payloads.ts'
import type { PortDecl } from './scene/types.ts'
import type { StudioAgentRunInput } from './agent/runners/types.ts'
import { rememberedCloudRunScaleToZero } from './cloud/holdReady.ts'
import { getCloudApiBase, getCloudSessionToken } from './cloud/index.ts'
import { withEffectiveAiTransport } from './cloud/preferOfficialCloud.ts'
import { getCloudRefreshToken } from './cloud/prefs.ts'
import { hasNativeHostRpc, requireHostBridgeToken } from './nativeHostBridge.ts'
import { readAppFile } from './db.ts'
import { isShellDebugHudEnabled } from './diagnostics/shellDebug.ts'
import { recordStudioHeapCompact } from './studio/heapCompact.ts'
import {
  persistWorkspaceFiles,
  filesToSeedNativeWorkspace,
  slimWorkingSet,
} from './studio/workingSetRelease.ts'
import { isIdeaDiscussActive } from './studio/ideaDiscuss.ts'
import {
  hasUsableCreatePlan,
  parseCreatePlanIcon,
  type CreatePlan,
} from './studio/createPlan.ts'
import { workspaceIndex } from './studio/workspaceCrossing.ts'
import { dirtyPathsMutateApp } from './studio/planFiles.ts'
import { readStudioRunLease, writeStudioRunLease } from './studioRunLease.ts'
import { MAX_RUN_TESTS_PER_RUN } from './agent/appTestRunner.ts'
import { MAX_INTERACT_PREVIEW_PER_RUN } from './agent/previewInteract.ts'

import { STUDIO_AGENT_NATIVE_EVENT } from './studioAgentIds.assembled.ts'
export { STUDIO_AGENT_NATIVE_EVENT }
/** While follow waits, poll native phase so a dropped `done` event cannot leave busy stuck. */
export const STUDIO_NATIVE_FOLLOW_STATUS_MS = 1000
export const STUDIO_PREVIEW_RAIN_EVENT = 'sepzok-preview-rain'
export const STUDIO_PREVIEW_TRIAL_EVENT = 'sepzok-preview-trial'
export const STUDIO_PREVIEW_REVEAL_EVENT = 'sepzok-preview-reveal'

export type StudioAgentNativePhase =
  | 'idle'
  | 'running'
  | 'awaiting_user'
  | 'done'
  | 'error'
  | 'aborted'

export type StudioNativeAsk = {
  question: string
  options?: string[]
  purpose?: 'feedback' | 'choice' | 'plan'
  assumption?: string
  askedAt?: number
  rows?: import('./agent/askRows.ts').AskTableRow[]
  optionActions?: string[]
}

export type StudioAgentNativeStatus = {
  runId: string
  phase: StudioAgentNativePhase
  endReason?: AgentRunResult['endReason']
  seq: number
  entry?: string
  name?: string
  description?: string
  assistantSummary?: string
  error?: string
  liveAsk?: StudioNativeAsk | null
  pendingAsk?: StudioNativeAsk | null
}

type RpcEnvelope = {
  ok: boolean
  status: number
  body: Record<string, unknown> & {
    error?: string
    runId?: string
    phase?: string
    events?: AgentEvent[]
    seq?: number
    entry?: string
    name?: string
    description?: string
    endReason?: string
    assistantSummary?: string
    liveAsk?: unknown
    pendingAsk?: unknown
    icon?: unknown
    workspace?: Record<string, unknown>
  }
}

export function isStudioAgentNativeAvailable(): boolean {
  return isAndroidShell() && hasNativeHostRpc('studioAgentRpc')
}

function callRpc(method: string, body: Record<string, unknown>): RpcEnvelope {
  const token = requireHostBridgeToken()
  const android = window.SepzokAndroid
  if (!android || typeof android.studioAgentRpc !== 'function') {
    return { ok: false, status: 501, body: { error: 'studioAgentRpc missing' } }
  }
  const raw = android.studioAgentRpc(token, method, JSON.stringify(body))
  const parsed = JSON.parse(raw) as RpcEnvelope
  if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
    return { ok: false, status: 500, body: { error: 'invalid envelope' } }
  }
  if (!parsed.body || typeof parsed.body !== 'object') parsed.body = {}
  return parsed
}

export function studioAgentStatus(runId: string): StudioAgentNativeStatus | null {
  if (!isStudioAgentNativeAvailable()) return null
  const env = callRpc('status', { runId })
  if (!env.ok) return null
  const id = typeof env.body.runId === 'string' ? env.body.runId : runId
  const phase = env.body.phase
  if (
    phase !== 'running' &&
    phase !== 'awaiting_user' &&
    phase !== 'done' &&
    phase !== 'error' &&
    phase !== 'aborted'
  ) {
    return null
  }
  return {
    runId: id,
    phase,
    endReason: parseEndReason(env.body.endReason),
    seq: typeof env.body.seq === 'number' ? env.body.seq : 0,
    entry: typeof env.body.entry === 'string' ? env.body.entry : undefined,
    name: typeof env.body.name === 'string' ? env.body.name : undefined,
    description:
      typeof env.body.description === 'string' ? env.body.description : undefined,
    assistantSummary:
      typeof env.body.assistantSummary === 'string'
        ? env.body.assistantSummary
        : undefined,
    error: typeof env.body.error === 'string' ? env.body.error : undefined,
    liveAsk: parseNativeAsk(env.body.liveAsk),
    pendingAsk: parseNativeAsk(env.body.pendingAsk),
  }
}

export function provideStudioAgentFile(
  runId: string,
  path: string,
  body: string | null,
): void {
  if (!isStudioAgentNativeAvailable()) return
  callRpc('provideFile', { runId, path, body })
}

async function applyCrossingEvent(
  runId: string,
  event: AgentEvent,
  appId?: string,
  signal?: AbortSignal,
): Promise<void> {
  if (event.type === 'need_file' && event.path) {
    let body: string | null = null
    if (appId) {
      try {
        body = await readAppFile(appId, event.path)
      } catch {
        body = null
      }
    }
    if (!signal?.aborted) provideStudioAgentFile(runId, event.path, body)
    return
  }
  if (event.type === 'studio_heap_compact') {
    try {
      recordStudioHeapCompact(event)
    } catch {
      /* technician journal must not stop the run */
    }
  }
}

export function studioAgentPreviewShow(
  appId: string,
  entry?: string,
  rect?: {
    left: number
    top: number
    width: number
    height: number
    cssWidth: number
    cssHeight: number
    viewportWidth: number
    viewportHeight: number
    bezel?: boolean
    trialHint?: string
    trialHintDismiss?: string
    /** Corner label the native frame shows once per document load, then fades. */
    surfaceMark?: string
  },
): void {
  if (!isStudioAgentNativeAvailable() || !appId) return
  if (
    !rect ||
    rect.width < 2 ||
    rect.height < 2 ||
    rect.cssWidth < 2 ||
    rect.cssHeight < 2 ||
    rect.viewportWidth < 2 ||
    rect.viewportHeight < 2
  ) {
    return
  }
  callRpc('previewShow', {
    appId,
    entry: entry || 'index.html',
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    cssWidth: rect.cssWidth,
    cssHeight: rect.cssHeight,
    viewportWidth: rect.viewportWidth,
    viewportHeight: rect.viewportHeight,
    bezel: Boolean(rect.bezel),
    trialHint: rect.trialHint ?? '',
    trialHintDismiss: rect.trialHintDismiss ?? '',
    surfaceMark: rect.surfaceMark ?? '',
  })
}

export function studioAgentPreviewHide(): void {
  if (!isStudioAgentNativeAvailable()) return
  callRpc('previewHide', {})
}

/** JPEG of the live isolate overlay. Null when it is not showing. */
export function studioAgentPreviewCapture(): string | null {
  if (!isStudioAgentNativeAvailable()) return null
  const env = callRpc('previewCapture', {})
  if (!env.ok) return null
  const url = env.body.dataUrl
  if (typeof url !== 'string') return null
  const trimmed = url.trim()
  return trimmed.startsWith('data:image/') ? trimmed : null
}

export function studioAgentPreviewReload(appId: string, entry?: string): void {
  if (!isStudioAgentNativeAvailable() || !appId) return
  callRpc('previewReload', { appId, entry: entry || 'index.html' })
}

/**
 * Corp-style reveal inside the native preview document (glass only; the phone chassis is
 * never clipped). `arm` blanks the glass, `skeleton` shows the placeholder, `start` scans
 * once the document is ready (event STUDIO_PREVIEW_REVEAL_EVENT when finished), `cancel`
 * settles without an event.
 */
export function studioAgentPreviewReveal(
  action: 'arm' | 'skeleton' | 'start' | 'cancel',
  durationMs?: number,
): boolean {
  if (!isStudioAgentNativeAvailable()) return false
  return callRpc('previewReveal', {
    action,
    ...(durationMs != null ? { durationMs } : {}),
  }).ok
}

export function studioAgentPreviewRain(
  rain: {
    source: string
    variant: 'cover' | 'ghost'
    persist?: boolean
    active?: boolean
  } | null,
): void {
  if (!isStudioAgentNativeAvailable()) return
  if (!rain) {
    callRpc('previewRain', { variant: 'off' })
    return
  }
  callRpc('previewRain', {
    variant: rain.variant,
    source: rain.source,
    persist: Boolean(rain.persist),
    active: rain.active !== false,
  })
}

/** Native overlay -> chrome: a probe script inside the previewed app posted a message. */
export const STUDIO_PREVIEW_PROBE_EVENT = 'sepzok-preview-probe'

/**
 * Install the probe scripts that run inside the native preview document.
 * Native reloads the live document when the list changes. A bad list fails loudly.
 */
export function studioAgentPreviewProbeSet(
  probes: readonly { id: string; script: string }[],
): void {
  if (!isStudioAgentNativeAvailable()) return
  const env = callRpc('previewProbeSet', {
    probes: probes.map((row) => ({ id: row.id, script: row.script })),
  })
  if (!env.ok) {
    throw new Error(env.body.error || 'previewProbeSet failed')
  }
}

/** Deliver one host message to a probe script. False when the preview is not showing. */
export function studioAgentPreviewProbePost(
  message: Record<string, unknown>,
): boolean {
  if (!isStudioAgentNativeAvailable()) return false
  return callRpc('previewProbePost', { message }).ok
}

export function abortStudioAgentNative(runId: string): void {
  if (!isStudioAgentNativeAvailable() || !runId) return
  callRpc('abort', { runId })
}

export function resumeStudioAgentAsk(runId: string, answer: string): void {
  const env = callRpc('resumeAsk', { runId, answer })
  if (!env.ok) {
    throw new Error(env.body.error || 'resumeAsk failed')
  }
}

/** Mid-run supplement. Does not abort. Native loop injects at the next turn. */
export function injectStudioAgentLive(runId: string, text: string): void {
  if (!isStudioAgentNativeAvailable() || !runId) return
  const env = callRpc('injectLive', { runId, text })
  if (!env.ok) {
    throw new Error(env.body.error || 'injectLive failed')
  }
}

export function parseNativeAppIcon(raw: unknown): AppIcon | null | undefined {
  if (raw === undefined) return undefined
  if (raw === null) return null
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const rec = raw as Record<string, unknown>
  if (rec.kind !== 'catalog' || typeof rec.id !== 'string' || !rec.id.trim()) {
    return undefined
  }
  const icon: AppIcon = { kind: 'catalog', id: rec.id.trim() }
  if (typeof rec.color === 'string' && rec.color.trim()) icon.color = rec.color.trim()
  if (typeof rec.background === 'string' && rec.background.trim()) {
    icon.background = rec.background.trim()
  }
  return icon
}

export function parseNativeRequestedCapabilities(
  raw: unknown,
): CapabilityRequest[] | null | undefined {
  if (raw === undefined) return undefined
  if (raw === null) return null
  if (!Array.isArray(raw)) return undefined
  if (raw.length === 0) return null
  try {
    return normalizeRequestedCapabilitiesArg(raw)
  } catch {
    return undefined
  }
}

export function subscribeStudioAgentNative(runId: string, afterSeq = 0): {
  events: AgentEvent[]
  seq: number
  entry?: string
  name?: string
  description?: string
  icon?: AppIcon | null
  recordDeclaration?: 'managed'|'explicit'|'cleared'
  recordContractVersion?:1
  requestedCapabilities?: CapabilityRequest[] | null
  appSpec?: AppSpec
  phase?: StudioAgentNativePhase
  endReason?: AgentRunResult['endReason']
  assistantSummary?: string
  liveAsk?: StudioNativeAsk | null
  pendingAsk?: StudioNativeAsk | null
} {
  const env = callRpc('subscribe', { runId, afterSeq })
  if (!env.ok) {
    throw new Error(env.body.error || 'subscribe failed')
  }
  const events = Array.isArray(env.body.events)
    ? (env.body.events as AgentEvent[]).map(normalizeNativeAgentEvent)
    : []
  return {
    events,
    seq: typeof env.body.seq === 'number' ? env.body.seq : afterSeq,
    entry: typeof env.body.entry === 'string' ? env.body.entry : undefined,
    name: typeof env.body.name === 'string' ? env.body.name : undefined,
    description:
      typeof env.body.description === 'string' ? env.body.description : undefined,
    phase: parsePhase(env.body.phase),
    endReason: parseEndReason(env.body.endReason),
    assistantSummary:
      typeof env.body.assistantSummary === 'string'
        ? env.body.assistantSummary
        : undefined,
    liveAsk: parseNativeAsk(env.body.liveAsk),
    pendingAsk: parseNativeAsk(env.body.pendingAsk),
    icon: parseNativeAppIcon(env.body.icon),
    recordDeclaration: env.body.recordDeclaration==='managed' || env.body.recordDeclaration==='explicit' || env.body.recordDeclaration==='cleared' ? env.body.recordDeclaration:undefined,
    recordContractVersion:env.body.recordContractVersion===1?1:undefined,
    requestedCapabilities: parseNativeRequestedCapabilities(
      env.body.requestedCapabilities,
    ),
    appSpec: parseAppSpec(env.body.appSpec),
  }
}

export function subscribeStudioAgentNativeEvents(
  listener: (detail: { runId: string; event: AgentEvent; seq: number }) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const onEvent = (ev: Event) => {
    const detail = (ev as CustomEvent<{ runId?: string; event?: AgentEvent; seq?: number }>)
      .detail
    if (!detail?.runId || !detail.event) return
    listener({
      runId: detail.runId,
      event: detail.event,
      seq: typeof detail.seq === 'number' ? detail.seq : 0,
    })
  }
  return addHostCustomEventListener(STUDIO_AGENT_NATIVE_EVENT, onEvent)
}

export async function followStudioAgentNative(options: {
  runId: string
  signal?: AbortSignal
  onEvent?: (event: AgentEvent) => void
  afterSeq?: number
  appId?: string
}): Promise<AgentRunResult> {
  const { runId, signal, appId } = options
  let seq = options.afterSeq ?? 0

  return new Promise<AgentRunResult>((resolve, reject) => {
    let settled = false
    let poll: ReturnType<typeof setInterval> | null = null
    const onAbort = () => {
      try {
        abortStudioAgentNative(runId)
      } catch {
        /* bridge can throw; the follow still has to settle */
      }
      finish(() => reject(new DOMException('Aborted', 'AbortError')))
    }
    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      if (poll) {
        clearInterval(poll)
        poll = null
      }
      signal?.removeEventListener('abort', onAbort)
      unsub()
      fn()
    }
    // Loop completion can precede the final disk flush on older hosts. Only
    // publish the terminal snapshot, once per follow, after ordered replay.
    let pendingDone: AgentEvent | undefined
    const deliver = async (event: AgentEvent) => {
      if (settled || signal?.aborted || (event.seq && event.seq <= seq)) return
      if (event.seq) seq = event.seq
      if (event.type === 'done') {
        pendingDone = event
        return
      }
      await applyCrossingEvent(runId, event, appId, signal)
      if (!settled && !signal?.aborted) options.onEvent?.(event)
    }
    const applyTerminal = async (trigger?: AgentEvent) => {
      if (settled) return
      // Read from zero for metadata and files even if the event cursor is current.
      const snap = subscribeStudioAgentNative(runId, 0)
      if (!isTerminal(snap.phase) && trigger?.type !== 'error') return
      for (const event of snap.events) {
        if (settled) return
        if (event.seq && event.seq > seq) await deliver(event)
      }
      if (settled) return
      if (snap.phase === 'error' || snap.phase === 'aborted' || trigger?.type === 'error') {
        const errText = snap.assistantSummary || trigger?.text || 'aborted'
        if (signal?.aborted || snap.phase === 'aborted') {
          finish(() => reject(new DOMException('Aborted', 'AbortError')))
          return
        }
        finish(() => reject(new Error(errText)))
        return
      }
      const result = resultFromSnap(runId, snap)
      if (snap.phase === 'done' && pendingDone) {
        options.onEvent?.({
          ...pendingDone,
          text: result.assistantSummary || pendingDone.text,
          nextSteps: result.workspace.finishNextSteps ?? pendingDone.nextSteps,
        })
      }
      finish(() => resolve(result))
    }
    // Live notifications must not pass history while a file read is pending.
    let queue = Promise.resolve()
    const enqueue = (work: () => Promise<void>) => {
      queue = queue.then(async () => {
        if (!settled) await work()
      }).catch(err => finish(() => reject(err)))
    }
    const unsub = subscribeStudioAgentNativeEvents((detail) => {
      if (detail.runId !== runId || detail.seq <= seq || settled) return
      enqueue(async () => {
        if (detail.seq <= seq) return
        const event = withEventSeq(detail.event, detail.seq)
        // A live completion may jump over a buffered file update. Keep the
        // cursor before it until the full terminal snapshot has filled the gap.
        if (event.type === 'done') pendingDone = event
        else await deliver(event)
        if (event.type === 'done' || event.type === 'needs_input' || event.type === 'error') {
          await applyTerminal(event)
        }
      })
    })
    if (signal?.aborted) {
      onAbort()
      return
    }
    signal?.addEventListener('abort', onAbort)
    enqueue(async () => {
      const snap = subscribeStudioAgentNative(runId, seq)
      for (const event of snap.events) {
        if (settled) return
        await deliver(event)
      }
      if (settled) return
      seq = Math.max(seq, snap.seq)
      if (isTerminal(snap.phase)) await applyTerminal()
      if (settled) return
      poll = setInterval(() => {
        enqueue(async () => {
          const st = studioAgentStatus(runId)
          if (st && isTerminal(st.phase)) await applyTerminal()
        })
      }, STUDIO_NATIVE_FOLLOW_STATUS_MS)
    })
  })
}

export async function runStudioAgentNative(
  options: StudioAgentRunInput & { pack: StudioHarnessPack },
): Promise<AgentRunResult> {
  if (!isStudioAgentNativeAvailable()) {
    throw new Error('studioAgentRpc unavailable')
  }
  if (options.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError')
  }
  const pack = applyMinicpmShortCtxOverlay(options.pack)
  if (options.currentAppId) {
    try {
      const { reloadAppFiles } = await import('./db.ts')
      let read:
        | { ok: true; disk: Record<string, string> }
        | { ok: false }
      try {
        read = { ok: true, disk: await reloadAppFiles(options.currentAppId) }
      } catch {
        read = { ok: false }
      }
      const seed = filesToSeedNativeWorkspace(read, options.files || {})
      if (seed) {
        await persistWorkspaceFiles(options.currentAppId, seed)
      }
    } catch {
      /* durable tree may be missing in unit tests */
    }
  }
  const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
  const absorb = readAbsorbFlagsForPack(pack.id)
  const packToolsBase = absorb.explore
    ? pack.tools
    : pack.tools.filter((name) => name !== 'explore_readonly')
  /** official.app attachment gateway tools — same four the web loop adds. */
  const packToolNames: string[] = [...packToolsBase]
  const officialApp = pack.id === 'official.app'
  if (officialApp) {
    for (const name of [
      'list_capabilities',
      'call_capability',
      'read_provider_docs',
      'register_http_routes',
      'request_http_gateway',
    ]) {
      if (!packToolNames.includes(name)) packToolNames.push(name)
    }
  }
  const httpGatewaySchemas = officialApp
    ? localizeToolList(GATEWAY_AGENT_TOOLS, false, locale)
    : []
  const files = options.files || {}
  const ideaDiscussActive = isIdeaDiscussActive({
    files,
    messages: options.history,
  })
  const hintWorkspace = createWorkspace(files, options.meta)
  hintWorkspace.ideaDiscussActive = ideaDiscussActive
  const hintCap = agentOutputTokenCap(options.settings)
  const rawUser = isMinicpmFamilyPackId(pack.id)
    ? `${stripGuideConstraintTail(options.userPrompt)}\n\n${
        isMinicpm2bPackId(pack.id)
          ? minicpm2bWorkHint(hintWorkspace, 0)
          : minicpmWorkHint(hintWorkspace, 0)
      }`
    : pack.id === 'official.app'
      ? `${options.userPrompt}

${appWorkHint(hintWorkspace, hintCap)}`
      : options.userPrompt
  const userPrompt = appendUserVisibleLangLine(rawUser, locale)
  recordLlmUserTurn(userPrompt)
  const startBody = {
    appId: options.currentAppId || '',
    locale,
    absorb: {
      parallel: absorb.parallel,
      jobs: absorb.jobs,
      explore: absorb.explore,
    },
    ...(isLlmTraceEnabled() && options.sessionId?.trim()
      ? { sessionId: options.sessionId.trim() }
      : {}),
    userPrompt,
    ideaDiscussActive,
    history: historyToNativeRows(options.history, {
      recentLimit:
        options.pack.loop.historyRecent ??
        getEffortLimits(options.effortTier || 'standard').historyRecent,
      starterEmpty: isEmptyStarterApp(options.files),
      entry: options.meta?.entry,
      taskBrief: options.meta?.taskBrief,
      cap: historyWindowSummaryCap(options.pack.loop.contextCharBudget),
    }),
    fileIndex: workspaceIndex(options.files || {}).files,
    meta: options.meta,
    settings: {
      ...withEffectiveAiTransport(options.settings),
      canReadImages: providerSupportsVision(options.settings),
    },
    effortTier: options.effortTier || 'standard',
    attachments: options.attachments,
    pack: {
      id: pack.id,
      title: pack.title,
      domain: pack.domain,
      workspace: pack.workspace,
      systemPrompt: pack.systemPrompt,
      tools: packToolNames,
      toolSchemas: [
        ...toolsForPack(pack, locale, { includeExplore: absorb.explore }),
        ...httpGatewaySchemas,
      ],
      loop: pack.loop,
      official: pack.official === true,
    },
    cloud: {
      apiBase: getCloudApiBase() || '',
      accessToken: getCloudSessionToken() || '',
      refreshToken: getCloudRefreshToken() || '',
      scaleToZero: rememberedCloudRunScaleToZero(getCloudApiBase() || '') === true,
    },
    heapSampleVerbose: isShellDebugHudEnabled(),
    liveOutput: loadLiveOutput(),
  }
  if (options.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError')
  }
  const env = callRpc('start', startBody)
  if (!env.ok || typeof env.body.runId !== 'string' || !env.body.runId) {
    throw new Error(env.body.error || 'studioAgentRpc start failed')
  }
  const runId = env.body.runId
  const openPath = options.meta?.entry || 'index.html'
  options.onWorkingSetReleased?.(slimWorkingSet(options.files || {}, openPath))
  const lease = readStudioRunLease()
  if (lease) {
    writeStudioRunLease({ ...lease, nativeRunId: runId })
  }
  try {
    return await followStudioAgentNative({
      runId,
      signal: options.signal,
      onEvent: options.onEvent,
      appId: options.currentAppId,
    })
  } finally {
    if (options.signal?.aborted) {
      abortStudioAgentNative(runId)
    }
  }
}

function parsePhase(raw: unknown): StudioAgentNativePhase | undefined {
  if (
    raw === 'running' ||
    raw === 'awaiting_user' ||
    raw === 'done' ||
    raw === 'error' ||
    raw === 'aborted' ||
    raw === 'idle'
  ) {
    return raw
  }
  return undefined
}

function parseEndReason(raw: unknown): AgentRunResult['endReason'] | undefined {
  if (
    raw === 'finished' ||
    raw === 'awaiting_user' ||
    raw === 'effort_cap' ||
    raw === 'incomplete'
  ) {
    return raw
  }
  return undefined
}

function isTerminal(phase?: StudioAgentNativePhase): boolean {
  return (
    phase === 'done' ||
    phase === 'awaiting_user' ||
    phase === 'error' ||
    phase === 'aborted'
  )
}

function withEventSeq(event: AgentEvent, seq: number): AgentEvent {
  const normalized = normalizeNativeAgentEvent(event)
  if (typeof normalized.seq === 'number' && normalized.seq > 0) return normalized
  if (seq > 0) return { ...normalized, seq }
  return normalized
}

export function parseNativeCreatePlan(
  raw: unknown,
): CreatePlan | null | undefined {
  if (raw === undefined) return undefined
  if (raw === null) return null
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const row = raw as Record<string, unknown>
  const revision =
    typeof row.revision === 'number' && Number.isFinite(row.revision)
      ? row.revision
      : NaN
  const updatedAt =
    typeof row.updatedAt === 'number' && Number.isFinite(row.updatedAt)
      ? row.updatedAt
      : NaN
  if (!Number.isFinite(revision) || !Number.isFinite(updatedAt)) return undefined
  const icon = parseCreatePlanIcon(row.icon)
  const plan: CreatePlan = {
    goal: typeof row.goal === 'string' ? row.goal : '',
    items: Array.isArray(row.items) ? (row.items as CreatePlan['items']) : [],
    revision,
    updatedAt,
    ...(typeof row.name === 'string' ? { name: row.name } : {}),
    ...(typeof row.description === 'string' ? { description: row.description } : {}),
    ...(icon !== undefined ? { icon } : {}),
    ...(typeof row.edition === 'number' ? { edition: row.edition } : {}),
    ...(typeof row.confirmedAt === 'number' ? { confirmedAt: row.confirmedAt } : {}),
    ...(typeof row.executeRequestedAt === 'number'
      ? { executeRequestedAt: row.executeRequestedAt }
      : {}),
    ...(typeof row.editionSealedAt === 'number'
      ? { editionSealedAt: row.editionSealedAt }
      : {}),
    ...(typeof row.previewStatus === 'string'
      ? { previewStatus: row.previewStatus as CreatePlan['previewStatus'] }
      : {}),
    ...(typeof row.iconStatus === 'string'
      ? { iconStatus: row.iconStatus as CreatePlan['iconStatus'] }
      : {}),
    ...(typeof row.seenRevision === 'number' ? { seenRevision: row.seenRevision } : {}),
    ...(typeof row.submittedRevision === 'number'
      ? { submittedRevision: row.submittedRevision }
      : {}),
    ...(Array.isArray(row.groups)
      ? { groups: row.groups as CreatePlan['groups'] }
      : {}),
    ...(Array.isArray(row.outOfScope)
      ? { outOfScope: row.outOfScope.filter((v): v is string => typeof v === 'string') }
      : {}),
    ...(Array.isArray(row.opinions)
      ? { opinions: row.opinions as CreatePlan['opinions'] }
      : {}),
  }
  return hasUsableCreatePlan(plan) ? plan : undefined
}

export function latestCreatePlanFromEvents(
  events: AgentEvent[] | undefined,
): CreatePlan | null | undefined {
  if (!events?.length) return undefined
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const ev = events[i]!
    if (ev.type !== 'tool_end' || ev.isError) continue
    if (ev.createPlan === undefined) continue
    // Null / thin rows must not win over an earlier usable plan (native
    // update_create_plan used to emit createPlan:null and wipe the card).
    const plan = parseNativeCreatePlan(ev.createPlan)
    if (plan) return plan
  }
  return undefined
}

export function latestQuickActionsFromEvents(
  events: AgentEvent[] | undefined,
): AppQuickAction[] | null | undefined {
  if (!events?.length) return undefined
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const ev = events[i]!
    if (ev.type !== 'tool_end' || ev.isError) continue
    if (ev.quickActions === undefined) continue
    if (ev.quickActions === null) return null
    if (!Array.isArray(ev.quickActions)) continue
    const rows: AppQuickAction[] = []
    for (const raw of ev.quickActions) {
      if (!raw || typeof raw !== 'object') continue
      const id = typeof raw.id === 'string' ? raw.id.trim() : ''
      const label = typeof raw.label === 'string' ? raw.label.trim() : ''
      if (!id || !label) continue
      const row: AppQuickAction = { id, label }
      if (typeof raw.description === 'string' && raw.description.trim()) {
        row.description = raw.description.trim()
      }
      rows.push(row)
    }
    return rows.length ? rows : null
  }
  return undefined
}

export function latestPackageMetaFromEvents(
  events: AgentEvent[] | undefined,
): {
  packageKey?: string | null
  packageVersion?: string | null
  ports?: PortDecl[] | null
} | undefined {
  if (!events?.length) return undefined
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const ev = events[i]!
    if (ev.type !== 'tool_end' || ev.isError) continue
    if (
      ev.packageKey === undefined &&
      ev.packageVersion === undefined &&
      ev.ports === undefined
    ) {
      continue
    }
    const ports =
      ev.ports === null
        ? null
        : Array.isArray(ev.ports)
          ? (normalizePorts(ev.ports) ?? null)
          : undefined
    return {
      ...(ev.packageKey !== undefined ? { packageKey: ev.packageKey } : {}),
      ...(ev.packageVersion !== undefined
        ? { packageVersion: ev.packageVersion }
        : {}),
      ...(ports !== undefined ? { ports } : {}),
    }
  }
  return undefined
}

function normalizeNativeAgentEvent(event: AgentEvent): AgentEvent {
  if (event.type !== 'tool_end' || event.createPlan === undefined) return event
  const createPlan = parseNativeCreatePlan(event.createPlan)
  if (createPlan === undefined) {
    const { createPlan: _omit, ...rest } = event
    return rest as AgentEvent
  }
  return { ...event, createPlan }
}

export function parseNativeAsk(raw: unknown): StudioNativeAsk | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const row = raw as Record<string, unknown>
  const question =
    typeof row.question === 'string'
      ? row.question.trim()
      : typeof row.text === 'string'
        ? row.text.trim()
        : ''
  if (!question) return null
  const options = Array.isArray(row.options)
    ? row.options.filter((o): o is string => typeof o === 'string' && o.trim() !== '')
    : undefined
  const purpose =
    row.purpose === 'feedback' || row.purpose === 'choice' || row.purpose === 'plan'
      ? row.purpose
      : undefined
  const assumption =
    typeof row.assumption === 'string' && row.assumption.trim()
      ? row.assumption.trim()
      : undefined
  const askedAt =
    typeof row.askedAt === 'number' && Number.isFinite(row.askedAt)
      ? row.askedAt
      : undefined
  const rows = Array.isArray(row.rows)
    ? row.rows
        .map((item) => {
          if (!item || typeof item !== 'object' || Array.isArray(item)) return null
          const rec = item as Record<string, unknown>
          const label = String(rec.label ?? '').trim()
          const detail = String(rec.detail ?? '').trim()
          if (!label || !detail) return null
          return { label, detail }
        })
        .filter((item): item is { label: string; detail: string } => Boolean(item))
    : undefined
  const optionActions = Array.isArray(row.optionActions)
    ? row.optionActions.filter(
        (id): id is string => typeof id === 'string' && id.trim() !== '',
      )
    : undefined
  return {
    question,
    ...(options?.length ? { options } : {}),
    ...(purpose ? { purpose } : {}),
    ...(assumption ? { assumption } : {}),
    ...(askedAt ? { askedAt } : {}),
    ...(rows?.length ? { rows } : {}),
    ...(optionActions?.length ? { optionActions } : {}),
  }
}

function latestFinishNextStepsFromEvents(
  events: AgentEvent[] | undefined,
): string[] | undefined {
  if (!events?.length) return undefined
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const ev = events[i]
    if (ev.type === 'done' && ev.nextSteps?.length) return ev.nextSteps
  }
  return undefined
}

export function latestAskFromEvents(events: AgentEvent[] | undefined): {
  liveAsk: StudioNativeAsk | null
  pendingAsk: StudioNativeAsk | null
} {
  if (!events?.length) return { liveAsk: null, pendingAsk: null }
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const ev = events[i]
    if (ev.type === 'needs_input') {
      const pendingAsk = parseNativeAsk({
        question: ev.question || ev.text,
        options: ev.options,
        purpose: ev.purpose,
        rows: ev.rows,
        optionActions: ev.optionActions,
      })
      return { liveAsk: null, pendingAsk }
    }
    if (ev.type === 'live_ask') {
      const liveAsk = parseNativeAsk({
        question: ev.question || ev.text,
        options: ev.options,
        purpose: ev.purpose || 'plan',
        rows: ev.rows,
      })
      return { liveAsk, pendingAsk: null }
    }
  }
  return { liveAsk: null, pendingAsk: null }
}

export function resolveNativeSnapshotAsk(snap: {
  liveAsk?: StudioNativeAsk | null
  pendingAsk?: StudioNativeAsk | null
  events?: AgentEvent[]
  phase?: StudioAgentNativePhase | string
}): { liveAsk: StudioNativeAsk | null; pendingAsk: StudioNativeAsk | null } {
  const fromEvents = latestAskFromEvents(snap.events)
  // status/subscribe omit null pendingAsk; without a phase gate the last
  // needs_input in the event buffer would resurrect the same inquiry after resumeAsk.
  const pendingFromEvents =
    snap.phase == null || snap.phase === 'awaiting_user'
      ? fromEvents.pendingAsk
      : null
  return {
    liveAsk: snap.liveAsk ?? fromEvents.liveAsk,
    pendingAsk: snap.pendingAsk ?? pendingFromEvents,
  }
}

function resultFromSnap(
  runId: string,
  snap: {
    entry?: string
    name?: string
    description?: string
    icon?: AppIcon | null
    recordDeclaration?: 'managed'|'explicit'|'cleared'
  recordContractVersion?:1
  requestedCapabilities?: CapabilityRequest[] | null
    appSpec?: AppSpec
    endReason?: AgentRunResult['endReason']
    assistantSummary?: string
    phase?: StudioAgentNativePhase
    events?: AgentEvent[]
    liveAsk?: StudioNativeAsk | null
    pendingAsk?: StudioNativeAsk | null
  },
): AgentRunResult {
  const files: Record<string, string> = {}
  const endReason =
    snap.endReason ||
    (snap.phase === 'awaiting_user' ? 'awaiting_user' : 'finished')
  const ask = resolveNativeSnapshotAsk(snap)
  const pending = ask.pendingAsk
  const awaitingUser =
    pending?.question
      ? {
          question: pending.question,
          options: pending.options,
          purpose: pending.purpose ?? 'choice',
          ...(pending.rows?.length ? { rows: pending.rows } : {}),
        }
      : endReason === 'awaiting_user'
        ? {
            question:
              ask.liveAsk?.question || snap.assistantSummary || '',
            options: ask.liveAsk?.options,
            purpose: ask.liveAsk?.purpose ?? 'choice',
            ...(ask.liveAsk?.rows?.length ? { rows: ask.liveAsk.rows } : {}),
          }
        : null
  const liveAsk = ask.liveAsk?.question
    ? {
        question: ask.liveAsk.question,
        options: ask.liveAsk.options,
        purpose: 'plan' as const,
        ...(ask.liveAsk.assumption
          ? { assumption: ask.liveAsk.assumption }
          : {}),
        ...(ask.liveAsk.rows?.length ? { rows: ask.liveAsk.rows } : {}),
      }
    : null
  const createPlan = latestCreatePlanFromEvents(snap.events)
  const quickActions = latestQuickActionsFromEvents(snap.events)
  const packageMeta = latestPackageMetaFromEvents(snap.events)
  const restored = snap.events?.some(
    ev => ev.type === 'tool_end' && ev.toolName === 'restore_app_version' && !ev.isError,
  )
  const workspace = {
    files,
    meta: {
      name: snap.name || '',
      description: snap.description || '',
      entry: snap.entry || 'index.html',
      ...(snap.icon !== undefined ? { icon: snap.icon } : {}),
      ...(restored || snap.recordDeclaration ? {recordDeclaration:snap.recordDeclaration}:{}),
      ...(restored || snap.recordContractVersion ? {recordContractVersion:snap.recordContractVersion}:{}),
      ...(restored || snap.requestedCapabilities !== undefined
        ? { requestedCapabilities: snap.requestedCapabilities ?? null }
        : {}),
      ...(snap.appSpec !== undefined ? { appSpec: snap.appSpec } : {}),
      ...(createPlan !== undefined ? { createPlan } : {}),
      ...(quickActions !== undefined ? { quickActions } : {}),
      ...(packageMeta ?? {}),
    },
    finished: endReason === 'finished',
    finishSummary: snap.assistantSummary || '',
    finishNextSteps:
      endReason === 'finished'
        ? latestFinishNextStepsFromEvents(snap.events)
        : undefined,
    awaitingUser,
    liveAsk,
    readPaths: new Set<string>(),
    checkPreviewCount: 0,
    maxCheckPreviewPerRun: null,
    lastPreviewCheckOk: false,
    lastPreviewUnsupported: false,
    runTestsCount: 0,
    maxRunTestsPerRun: MAX_RUN_TESTS_PER_RUN,
    lastRunTestsOk: false,
    lastRunTestsUnsupported: false,
    interactPreviewCount: 0,
    maxInteractPreviewPerRun: MAX_INTERACT_PREVIEW_PER_RUN,
    interactPreviewScreenshotCount: 0,
    mutatedThisRun: Boolean(
      snap.events?.some(
        (ev) => ev.type === 'tool_end' && dirtyPathsMutateApp(ev.dirtyPaths),
      ),
    ),
    currentAppId: runId,
    requireTests: 'never' as const,
    requirePreview: true,
  } as WorkspaceState
  return {
    workspace,
    assistantSummary: snap.assistantSummary || '',
    toolLog: [],
    usage: null,
    endReason,
  }
}
