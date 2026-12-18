import { rewriteOfficialConnectionId } from '../capability/officialConnectionIds.ts'
import { hostDialogueModel, hostDialogueSettings } from './syncLlm.ts'
import { maybeInjectHarnessIntoCapabilityArgs } from '../harness/bridge'
import { t } from '../i18n/runtime.ts'
import { prepareMessagesForLlm } from '../llm/prepareMessagesForLlm.ts'
import { completeVisionCaption } from '../llm/captionUserImages.ts'
import { type LlmChatMessage } from '../llm/messageContent.ts'
import { loadSettings } from '../settings'
import { hostWebSearch } from '../webSearch/host.ts'
import { localWebSearchEngine } from '../webSearch/resolve.ts'
import { WEB_SEARCH_NOT_SHIPPED, webSearchCapabilityOn } from '../webSearch/shipped.ts'
import {
  acquireTaskKeepAlive,
  ensureTaskKeepAliveNotificationPermission,
  releaseTaskKeepAlive,
} from '../taskKeepAlive'
import {
  GatewayError,
  invokeGatewayCapability,
  invokeGatewayCapabilityStream,
  isGatewayPaired,
  listGatewayCapabilities,
  readHttpProviderDocs,
  registerHttpProviderRoutes,
  requestGatewayConfirm,
  type CapabilityStreamHandlers,
} from './client'
import type { GatewayCapability } from './types'
import { formatCapabilityResultForAgent } from './sanitize'
import { formatGatewayFailureForAgent, toGatewayFailure } from '../capability/errors.ts'
import { getFiber } from '../capability/fiber.ts'
import { noteConnectionOutcome } from '../capability/connectionOutcome.ts'
import {
  invokeLightAppCapability,
  isLightAppConnectionId,
  loadLightAppApps,
  resolveLiveLightAppCapability,
} from '../capability/lightAppInvoke.ts'
import { LightAppInvokeError } from '../capability/lightAppInvokeError.ts'
import { APP_ACCESS_DENIED } from '../appAccess/types.ts'
import { hasInvokeGrant } from '../appAccess/store.ts'
import { appendLightAppGrantAudit } from '../capability/lightAppGrants.ts'
import { hasHostGrant } from '../capability/hostGrants.ts'

export type ConfirmHandler = (payload: {
  summary: string
  connectionId: string
  name: string
  principal: string
}) => Promise<boolean>

let confirmHandler: ConfirmHandler | null = null

export function setGatewayConfirmHandler(handler: ConfirmHandler | null): void {
  confirmHandler = handler
}

export async function agentListCapabilities(): Promise<string> {
  try {
    const listGw =
      officialHostInvokeTestHooks.listGateway ?? listGatewayCapabilities
    let gatewayCaps: GatewayCapability[] = []
    try {
      gatewayCaps = await listGw('agent')
    } catch {
      gatewayCaps = []
    }
    const { listMergedMineEnvironmentCapabilities } = await import(
      '../environment/invoke.ts'
    )
    const lightCaps = await listMergedMineEnvironmentCapabilities({
      localApps: await loadLightAppApps(),
    })
    const caps = [...gatewayCaps, ...lightCaps].filter(
      (c) =>
        rewriteOfficialConnectionId(c.connectionId) !== 'sepzok-web' ||
        webSearchCapabilityOn(),
    )
    const localEngine = webSearchCapabilityOn()
      ? localWebSearchEngine(loadSettings(), 'studio')
      : undefined
    if (
      localEngine &&
      !caps.some(
        (c) =>
          rewriteOfficialConnectionId(c.connectionId) === 'sepzok-web' &&
          c.name === 'web_search',
      )
    ) {
      caps.push({
        connectionId: 'sepzok-web',
        connectionLabel: '联网搜索',
        name: 'web_search',
        type: 'http',
        provider: localEngine.gatewayProvider,
        readOnly: true,
        confirmRequired: false,
        description: `${localEngine.label} 联网搜索`,
      })
    }
    if (!caps.length) {
      return t('errors.gateway.agentNoCapabilities')
    }
    return JSON.stringify(
      caps.map((c) => ({
        connectionId: c.connectionId,
        name: c.name,
        label: c.connectionLabel,
        type: c.type,
        provider: c.provider,
        readOnly: c.readOnly,
        confirmRequired: c.confirmRequired,
        description: c.description || undefined,
        inputSchema: c.inputSchema,
        fiberState: getFiber(c.connectionId)?.state,
        kind: c.type === 'light-app' ? 'light-app' : 'gateway',
        envId:
          'envId' in c && typeof (c as { envId?: string }).envId === 'string'
            ? (c as { envId: string }).envId
            : 'local',
      })),
      null,
      2,
    )
  } catch (err) {
    return formatGatewayFailureForAgent(toGatewayFailure(err))
  }
}

export async function agentReadProviderDocs(connectionId: string): Promise<string> {
  const id = connectionId?.trim()
  if (!id) return t('errors.gateway.providerDocsNeedConnection')
  try {
    const result = await readHttpProviderDocs(id, 'agent')
    if (!result.ok) {
      return formatGatewayFailureForAgent({
        code: result.code || 'docs_fetch_failed',
        message: result.message || t('errors.gateway.providerDocsNone'),
        retryable: result.code === 'docs_fetch_failed',
        connectionId: id,
      })
    }
    if (result.empty || !result.docs?.length) {
      return result.message || t('errors.gateway.providerDocsNone')
    }
    return JSON.stringify(
      {
        ok: true,
        docs: result.docs.map((doc) => ({
          path: doc.path,
          title: doc.title || undefined,
          truncated: doc.truncated,
          text: doc.text,
        })),
      },
      null,
      2,
    )
  } catch (err) {
    return formatGatewayFailureForAgent(toGatewayFailure(err, { connectionId: id }))
  }
}

export async function agentRegisterHttpRoutes(
  connectionId: string,
  routes: unknown[],
): Promise<string> {
  const id = connectionId?.trim()
  if (!id) return t('errors.gateway.registerRoutesNeedConnection')
  if (!Array.isArray(routes) || !routes.length) {
    return t('errors.gateway.registerRoutesNeedRoutes')
  }
  const names = routes
    .map((row) =>
      row && typeof row === 'object' && !Array.isArray(row)
        ? String((row as { name?: string }).name || '')
        : '',
    )
    .filter(Boolean)
  const summary = t('errors.gateway.registerRoutesSummary', {
    connectionId: id,
    names: names.join('、') || String(routes.length),
  })
  try {
    if (!confirmHandler) {
      return formatGatewayFailureForAgent({
        code: 'confirm_required',
        message: t('errors.gateway.agentConfirmNoUi'),
        retryable: true,
        confirmRequired: true,
        connectionId: id,
      })
    }
    const ok = await confirmHandler({
      summary,
      connectionId: id,
      name: 'register_http_routes',
      principal: 'agent',
    })
    if (!ok) {
      return formatGatewayFailureForAgent({
        code: 'confirm_required',
        message: t('errors.gateway.agentConfirmCancelled'),
        retryable: false,
        confirmRequired: true,
        connectionId: id,
      })
    }
    const result = await registerHttpProviderRoutes(id, routes, 'agent')
    if (!result.ok) {
      return formatGatewayFailureForAgent({
        code: result.code || 'index_invalid',
        message: result.error || t('errors.gateway.registerRoutesFailed'),
        retryable: false,
        connectionId: id,
      })
    }
    return JSON.stringify(
      {
        ok: true,
        names: result.names || names,
        hint: t('errors.gateway.registerRoutesOkHint'),
      },
      null,
      2,
    )
  } catch (err) {
    return formatGatewayFailureForAgent(toGatewayFailure(err, { connectionId: id }))
  }
}

export async function agentCallCapability(
  connectionId: string,
  name: string,
  argsRaw: string,
): Promise<string> {
  let args: unknown = {}
  if (argsRaw?.trim()) {
    try {
      args = JSON.parse(argsRaw)
    } catch {
      return formatGatewayFailureForAgent({
        code: 'invoke_failed',
        message: t('errors.gateway.agentArgsInvalidJson'),
        retryable: false,
        connectionId,
      })
    }
  }

  connectionId = rewriteOfficialConnectionId(connectionId)
  const principal = 'agent'

  if (isLightAppConnectionId(connectionId)) {
    return agentCallLightAppCapability(connectionId, name, args)
  }

  if (connectionId === 'sepzok-web' && !webSearchCapabilityOn()) {
    return formatGatewayFailureForAgent({
      code: 'capability_unavailable',
      message: WEB_SEARCH_NOT_SHIPPED,
      retryable: false,
      connectionId,
    })
  }

  try {
    // Align with light-app path for sepzok-llm vision prepare; no harness inject (studio audience).
    const preparedArgs = await maybePrepareLlmCapabilityArgs(
      connectionId,
      name,
      args,
      { kind: 'studio' },
    )
    if (
      connectionId === 'sepzok-web' &&
      name === 'web_search' &&
      localWebSearchEngine(loadSettings(), 'studio') !== undefined
    ) {
      const doc = await hostWebSearch(preparedArgs, { principal, audience: 'studio' })
      noteConnectionOutcome(connectionId, true)
      return formatCapabilityResultForAgent(doc)
    }
    let confirmToken: string | undefined
    const confirmPreview = await requestGatewayConfirm(
      principal,
      connectionId,
      name,
      preparedArgs,
    )
    if (confirmPreview.confirmRequired) {
      if (!confirmHandler) {
        return formatGatewayFailureForAgent({
          code: 'confirm_required',
          message: t('errors.gateway.agentConfirmNoUi'),
          retryable: true,
          confirmRequired: true,
          connectionId,
        })
      }
      const ok = await confirmHandler({
        summary: confirmPreview.summary || `${connectionId}.${name}`,
        connectionId,
        name,
        principal,
      })
      if (!ok) {
        return formatGatewayFailureForAgent({
          code: 'confirm_required',
          message: t('errors.gateway.agentConfirmCancelled'),
          retryable: false,
          confirmRequired: true,
          connectionId,
        })
      }
      const reissue = await requestGatewayConfirm(
        principal,
        connectionId,
        name,
        preparedArgs,
      )
      confirmToken = reissue.confirmToken
      if (!confirmToken) {
        return formatGatewayFailureForAgent({
          code: 'confirm_expired',
          message: t('errors.gateway.agentMissingConfirmToken'),
          retryable: true,
          confirmRequired: true,
          connectionId,
        })
      }
    }

    if (connectionId === 'sepzok-web' && name === 'web_search') {
      const doc = await hostWebSearch(preparedArgs, {
        principal,
        confirmToken,
        audience: 'studio',
        invoke: invokeGatewayForRuntime,
      })
      noteConnectionOutcome(connectionId, true)
      return formatCapabilityResultForAgent(doc)
    }

    const result = await invokeGatewayForRuntime(
      principal,
      connectionId,
      name,
      preparedArgs,
      confirmToken,
    )
    noteConnectionOutcome(connectionId, true)
    return formatCapabilityResultForAgent(result.result ?? result)
  } catch (err) {
    noteConnectionOutcome(connectionId, false, err)
    const failure = toGatewayFailure(err, {
      connectionId,
      fiberState: getFiber(connectionId)?.state,
    })
    if (err instanceof GatewayError && err.confirmRequired) {
      failure.code = 'confirm_required'
      failure.message = t('errors.gateway.agentConfirmRequiredRetry')
      failure.confirmRequired = true
    }
    return formatGatewayFailureForAgent(failure)
  }
}

async function agentCallLightAppCapability(
  connectionId: string,
  name: string,
  args: unknown,
): Promise<string> {
  try {
    const apps = await loadLightAppApps()
    const resolved = await resolveLiveLightAppCapability(apps, connectionId, name)
    if (!resolved) {
      return JSON.stringify({
        error: 'not_found',
        message: `未找到轻应用能力：${connectionId}.${name}`,
      })
    }
    const granted = officialHostInvokeTestHooks.hasInvokeGrant
      ? await officialHostInvokeTestHooks.hasInvokeGrant(resolved.app.id)
      : await hasInvokeGrant(resolved.app.id)
    if (!granted) {
      return JSON.stringify({
        error: APP_ACCESS_DENIED,
        scope: 'invoke',
        targetAppId: resolved.app.id,
        targetName: resolved.app.name,
        message:
          '未允许打开该应用并带上内容。请用户在弹窗或「设置 → 开发者选项 → 跨应用代码参考」中允许。',
      })
    }
    const result = await invokeLightAppCapability({
      connectionId,
      name: resolved.name,
      arguments: args,
    })
    return JSON.stringify(result)
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

/** Light apps use the dialogue slot, never the Studio plus-page / coding-plan model. */
export function applyHostLlmTierDefaults(
  body: Record<string, unknown>,
  settings: ReturnType<typeof loadSettings>,
): Record<string, unknown> {
  const next = { ...body }
  next.capability = 'chat'
  delete next.tier
  delete next.effortTier
  delete next.model
  const model = hostDialogueModel(settings)
  if (model) next.model = model
  return next
}

/**
 * For sepzok-llm chat_completions: prepare multimodal parts (or reject
 * when the selected model cannot read images — no official sidecar fallback).
 * Exported for tests; used by Agent + light-app sepzok-llm invokes.
 */
export async function maybePrepareLlmCapabilityArgs(
  connectionId: string,
  name: string,
  args: unknown,
  usageSource?: import('../llm/usageSource.ts').UsageSource,
): Promise<unknown> {
  if (
    rewriteOfficialConnectionId(connectionId) !== 'sepzok-llm' ||
    name !== 'chat_completions'
  ) {
    return args
  }
  const base =
    args && typeof args === 'object' ? { ...(args as Record<string, unknown>) } : {}
  const body =
    base.body && typeof base.body === 'object'
      ? { ...(base.body as Record<string, unknown>) }
      : {}
  const rawMessages = Array.isArray(body.messages) ? body.messages : []
  if (!rawMessages.length) return args

  const settings = hostDialogueSettings(loadSettings())
  const prepared = await prepareMessagesForLlm({
    messages: rawMessages as LlmChatMessage[],
    settings,
    completeVision: input => completeVisionCaption({ ...input, usageSource }),
  })
  body.messages = prepared
  base.body = applyHostLlmTierDefaults(body, settings)
  return base
}

export type OfficialHostInvokeTestHooks = {
  listCapabilities?: (
    principal: string,
  ) => Promise<Array<Pick<GatewayCapability, 'connectionId' | 'name'>>>
  listGateway?: typeof listGatewayCapabilities
  isPaired?: () => boolean
  invokeGateway?: typeof invokeGatewayCapability
  invokeGatewayStream?: typeof invokeGatewayCapabilityStream
  hasInvokeGrant?: (appId: string) => Promise<boolean>
  resolveConfirm?: (
    principal: string,
    connectionId: string,
    name: string,
    args: unknown,
  ) => Promise<string | undefined>
}

let officialHostInvokeTestHooks: OfficialHostInvokeTestHooks = {}

export function setOfficialHostInvokeTestHooks(
  hooks: OfficialHostInvokeTestHooks | null,
): void {
  officialHostInvokeTestHooks = hooks ?? {}
}

function listCapabilitiesForGrant(
  principal: string,
): Promise<Array<Pick<GatewayCapability, 'connectionId' | 'name'>>> {
  const list =
    officialHostInvokeTestHooks.listCapabilities ?? listGatewayCapabilities
  return list(principal)
}

function invokeGatewayForRuntime(
  ...args: Parameters<typeof invokeGatewayCapability>
): ReturnType<typeof invokeGatewayCapability> {
  const invoke =
    officialHostInvokeTestHooks.invokeGateway ?? invokeGatewayCapability
  return invoke(...args)
}

function invokeGatewayStreamForRuntime(
  ...args: Parameters<typeof invokeGatewayCapabilityStream>
): ReturnType<typeof invokeGatewayCapabilityStream> {
  const invoke =
    officialHostInvokeTestHooks.invokeGatewayStream ??
    invokeGatewayCapabilityStream
  return invoke(...args)
}

export async function assertOfficialCapabilityGranted(
  principal: string,
  connectionId: string,
  name: string,
): Promise<void> {
  const want = rewriteOfficialConnectionId(connectionId)
  const caps = await listCapabilitiesForGrant(principal)
  const granted = caps.some(
    (c) =>
      rewriteOfficialConnectionId(c.connectionId) === want && c.name === name,
  )
  if (!granted) {
    throw new GatewayError(`未授权：${principal} → ${connectionId}.${name}`)
  }
}

export function isOfficialHostOneshot(
  connectionId: string,
  name: string,
): boolean {
  const id = rewriteOfficialConnectionId(connectionId)
  if (id === 'sepzok-speech') {
    return name === 'speech_synthesis' || name === 'speech_recognize'
  }
  return id === 'sepzok-llm' && name === 'chat_completions'
}

export function isOfficialHostStream(
  connectionId: string,
  name: string,
): boolean {
  const id = rewriteOfficialConnectionId(connectionId)
  if (id === 'sepzok-speech') return name === 'speech_recognize'
  return id === 'sepzok-llm' && name === 'chat_completions'
}

/** Cumulative host `onContent` → incremental `onDelta`. Only emit when `next` is prefixed by `prev`. */
export function takeCumulativeChatDelta(
  prev: string,
  next: string,
): { delta: string; nextPrev: string } {
  if (!next.startsWith(prev)) return { delta: '', nextPrev: prev }
  return { delta: next.slice(prev.length), nextPrev: next }
}

function preparedRecord(args: unknown): Record<string, unknown> {
  return args && typeof args === 'object' ? (args as Record<string, unknown>) : {}
}

function preparedLlmBody(args: unknown): Record<string, unknown> {
  const raw = preparedRecord(args)
  return raw.body && typeof raw.body === 'object'
    ? { ...(raw.body as Record<string, unknown>) }
    : {}
}

/**
 * Host slot returns `{ status, text }` (raw HTTP JSON or assistant text).
 * Light-app `sepzok.ai.chat` still reads `choices[0].message.content`.
 */
export function unwrapHostChatOneshotResult(result: unknown): unknown {
  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    return result
  }
  const rec = result as Record<string, unknown>
  if (Array.isArray(rec.choices)) return result
  const rawText = typeof rec.text === 'string' ? rec.text : ''
  if (!rawText.trim()) return result
  try {
    const parsed: unknown = JSON.parse(rawText)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const obj = parsed as Record<string, unknown>
      if (Array.isArray(obj.choices)) return parsed
    }
  } catch {
    /* plain assistant text */
  }
  return { choices: [{ message: { content: rawText } }] }
}

export async function dispatchOfficialHostOneshot(
  appId: string,
  connectionId: string,
  name: string,
  preparedArgs: unknown,
  usageSource?: import('../llm/usageSource.ts').UsageSource,
): Promise<unknown> {
  if (connectionId === 'sepzok-speech' && name === 'speech_synthesis') {
    const { invokeHostSpeechSynthesis } = await import('../speech/speechBridge.generated.ts')
    const raw = preparedRecord(preparedArgs)
    return invokeHostSpeechSynthesis({
      text: String(raw.text || ''),
      speaker: typeof raw.speaker === 'string' ? raw.speaker : undefined,
      emotion: typeof raw.emotion === 'string' ? raw.emotion : undefined,
      emotionScale:
        typeof raw.emotionScale === 'number' ? raw.emotionScale : undefined,
      style: typeof raw.style === 'string' ? raw.style : undefined,
      speed: typeof raw.speed === 'number' ? raw.speed : undefined,
      format: typeof raw.format === 'string' ? raw.format : undefined,
      packId: typeof raw.packId === 'string' ? raw.packId : undefined,
      play: raw.play === true,
      appId,
      pin: raw.pin === true,
    })
  }
  if (connectionId === 'sepzok-speech' && name === 'speech_recognize') {
    const { invokeHostSpeechRecognize } = await import('../speech/speechBridge.generated.ts')
    const raw = preparedRecord(preparedArgs)
    return invokeHostSpeechRecognize({
      audioBase64: String(raw.audioBase64 || ''),
      format: typeof raw.format === 'string' ? raw.format : undefined,
      sampleRate:
        typeof raw.sampleRate === 'number' ? raw.sampleRate : undefined,
      packId: typeof raw.packId === 'string' ? raw.packId : undefined,
      skipPresence: raw.skipPresence === true,
    })
  }
  if (connectionId === 'sepzok-llm' && name === 'chat_completions') {
    const { invokeHostChatCompletionsBody } = await import(
      '../llm/gatewayLlmInvoke.ts'
    )
    const result = await invokeHostChatCompletionsBody(
      preparedLlmBody(preparedArgs),
      { usageSource },
    )
    return unwrapHostChatOneshotResult(result)
  }
  throw new GatewayError(`unsupported official host capability: ${connectionId}.${name}`)
}

export async function dispatchOfficialHostStream(
  appId: string,
  connectionId: string,
  name: string,
  preparedArgs: unknown,
  handlers: CapabilityStreamHandlers,
  signal?: AbortSignal,
  usageSource?: import('../llm/usageSource.ts').UsageSource,
): Promise<string> {
  if (connectionId === 'sepzok-speech' && name === 'speech_recognize') {
    const result = (await dispatchOfficialHostOneshot(
      appId,
      connectionId,
      name,
      preparedArgs,
    )) as { text?: string; utterances?: unknown[] }
    const text = String(result?.text || '')
    const utterances = Array.isArray(result?.utterances) ? result.utterances : []
    handlers.onDelta(JSON.stringify({ type: 'partial', text }))
    handlers.onDelta(JSON.stringify({ type: 'final', text, utterances }))
    handlers.onDone?.({ text })
    return text
  }
  if (connectionId === 'sepzok-llm' && name === 'chat_completions') {
    const { invokeHostChatCompletionsBody } = await import(
      '../llm/gatewayLlmInvoke.ts'
    )
    await ensureTaskKeepAliveNotificationPermission()
    if (signal?.aborted) {
      throw new GatewayError(t('errors.gateway.cancelled'))
    }
    const keepAlive = acquireTaskKeepAlive('ai-stream')
    try {
      let prev = ''
      const body = preparedLlmBody(preparedArgs)
      body.stream = true
      const result = await invokeHostChatCompletionsBody(body, {
        usageSource,
        signal,
        onContent: (next) => {
          const step = takeCumulativeChatDelta(prev, next)
          prev = step.nextPrev
          if (step.delta) handlers.onDelta(step.delta)
        },
      })
      const doneText =
        prev ||
        (result && typeof result === 'object' && typeof (result as { text?: unknown }).text === 'string'
          ? String((result as { text: string }).text)
          : '')
      handlers.onDone?.({ text: doneText })
      return doneText
    } finally {
      releaseTaskKeepAlive(keepAlive)
    }
  }
  throw new GatewayError(`unsupported official host stream: ${connectionId}.${name}`)
}

async function resolveConfirmToken(
  principal: string,
  connectionId: string,
  name: string,
  args: unknown,
): Promise<string | undefined> {
  if (officialHostInvokeTestHooks.resolveConfirm) {
    return officialHostInvokeTestHooks.resolveConfirm(
      principal,
      connectionId,
      name,
      args,
    )
  }
  const confirmPreview = await requestGatewayConfirm(
    principal,
    connectionId,
    name,
    args,
  )
  if (!confirmPreview.confirmRequired) return undefined
  if (!confirmHandler) {
    throw new GatewayError(t('errors.gateway.confirmRequired'))
  }
  const ok = await confirmHandler({
    summary: confirmPreview.summary || `${connectionId}.${name}`,
    connectionId,
    name,
    principal,
  })
  if (!ok) throw new GatewayError(t('errors.gateway.userCancelled'))
  const reissue = await requestGatewayConfirm(principal, connectionId, name, args)
  return reissue.confirmToken
}

async function runtimeInvokeLightApp(
  appId: string,
  connectionId: string,
  name: string,
  args: unknown,
): Promise<unknown> {
  const principal = `app:${appId}`
  const granted = hasHostGrant(principal, connectionId, name)
  if (!granted) {
    appendLightAppGrantAudit({
      at: Date.now(),
      action: 'deny',
      principal,
      connectionId,
      capabilities: [name],
    })
    throw new LightAppInvokeError({
      code: 'not_granted',
      connectionId,
      name,
      message: '未授权',
    })
  }
  try {
    const result = await invokeLightAppCapability({
      connectionId,
      name,
      arguments: args,
    })
    appendLightAppGrantAudit({
      at: Date.now(),
      action: 'invoke',
      principal,
      connectionId,
      capabilities: [name],
    })
    noteConnectionOutcome(connectionId, true)
    return result
  } catch (err) {
    noteConnectionOutcome(connectionId, false, err)
    throw err
  }
}

export async function runtimeInvokeCapability(
  appId: string,
  connectionId: string,
  name: string,
  args: unknown,
  usageSource?: import('../llm/usageSource.ts').UsageSource,
): Promise<unknown> {
  connectionId = rewriteOfficialConnectionId(connectionId)
  if (isLightAppConnectionId(connectionId)) {
    return runtimeInvokeLightApp(appId, connectionId, name, args)
  }
  if (connectionId === 'sepzok-web' && !webSearchCapabilityOn()) {
    throw new GatewayError(WEB_SEARCH_NOT_SHIPPED)
  }
  const injectedArgs = await maybeInjectHarnessIntoCapabilityArgs(
    appId,
    connectionId,
    name,
    args,
  )
  const preparedArgs = await maybePrepareLlmCapabilityArgs(
    connectionId,
    name,
    injectedArgs,
    usageSource,
  )
  if (connectionId === 'sepzok-image') {
    const { invokePocketImageCapability } = await import(
      '../capability/plugins/onDeviceCapabilityInvoke.ts'
    )
    try {
      const result = await invokePocketImageCapability(name, preparedArgs)
      noteConnectionOutcome(connectionId, true)
      return result
    } catch (err) {
      noteConnectionOutcome(connectionId, false, err)
      throw err
    }
  }
  if (connectionId === 'sepzok-detect') {
    const { invokePocketDetectCapability } = await import(
      '../capability/plugins/onDeviceCapabilityInvoke.ts'
    )
    try {
      const result = await invokePocketDetectCapability(name, preparedArgs)
      noteConnectionOutcome(connectionId, true)
      return result
    } catch (err) {
      noteConnectionOutcome(connectionId, false, err)
      throw err
    }
  }
  if (connectionId === 'sepzok-decision') {
    const { invokeDecisionCapability } = await import(
      '../capability/plugins/onDeviceCapabilityInvoke.ts'
    )
    try {
      const result = await invokeDecisionCapability(name, preparedArgs)
      return { ok: true, result }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { ok: false, error: message }
    }
  }

  if (connectionId === 'sepzok-ocr') {
    const { invokePocketOcrCapability } = await import(
      '../capability/plugins/onDeviceCapabilityInvoke.ts'
    )
    try {
      const result = await invokePocketOcrCapability(name, preparedArgs)
      noteConnectionOutcome(connectionId, true)
      return result
    } catch (err) {
      noteConnectionOutcome(connectionId, false, err)
      throw err
    }
  }
  if (connectionId === 'sepzok-video') {
    const { invokePocketVideoCapability } = await import('../video/hostVideoInvoke.ts')
    try {
      const result = await invokePocketVideoCapability(name, preparedArgs)
      noteConnectionOutcome(connectionId, true)
      return result
    } catch (err) {
      noteConnectionOutcome(connectionId, false, err)
      throw err
    }
  }
  if (
    connectionId === 'sepzok-web' &&
    name === 'web_search' &&
    localWebSearchEngine(loadSettings()) !== undefined
  ) {
    try {
      const doc = await hostWebSearch(preparedArgs, { principal: `app:${appId}` })
      noteConnectionOutcome(connectionId, true)
      return doc
    } catch (err) {
      noteConnectionOutcome(connectionId, false, err)
      throw err
    }
  }
  const principal = `app:${appId}`
  const confirmToken = await resolveConfirmToken(
    principal,
    connectionId,
    name,
    preparedArgs,
  )
  if (connectionId === 'sepzok-web' && name === 'web_search') {
    try {
      const doc = await hostWebSearch(preparedArgs, {
        principal: `app:${appId}`,
        confirmToken,
        invoke: invokeGatewayForRuntime,
      })
      noteConnectionOutcome(connectionId, true)
      return doc
    } catch (err) {
      noteConnectionOutcome(connectionId, false, err)
      throw err
    }
  }
  if (isOfficialHostOneshot(connectionId, name)) {
    try {
      await assertOfficialCapabilityGranted(principal, connectionId, name)
      const result = await dispatchOfficialHostOneshot(
        appId,
        connectionId,
        name,
        preparedArgs,
        usageSource,
      )
      noteConnectionOutcome(connectionId, true)
      return result
    } catch (err) {
      noteConnectionOutcome(connectionId, false, err)
      throw err
    }
  }
  try {
    const result = await invokeGatewayForRuntime(
      principal,
      connectionId,
      name,
      preparedArgs,
      confirmToken,
    )
    noteConnectionOutcome(connectionId, true)
    return result.result ?? result
  } catch (err) {
    noteConnectionOutcome(connectionId, false, err)
    throw err
  }
}

/** Stream-capable invoke for light apps (RunnerFrame). */
export function runtimeInvokeCapabilityStream(
  appId: string,
  connectionId: string,
  name: string,
  args: unknown,
  handlers: CapabilityStreamHandlers,
  usageSource?: import('../llm/usageSource.ts').UsageSource,
): { cancel: () => void; done: Promise<string> } {
  if (isLightAppConnectionId(connectionId)) {
    throw new Error('轻应用动作请用一次性调用，不要走流式')
  }
  const principal = `app:${appId}`
  const ac = new AbortController()
  let cancelInner: (() => void) | null = null

  const done = (async () => {
    try {
      const injectedArgs = await maybeInjectHarnessIntoCapabilityArgs(
        appId,
        connectionId,
        name,
        args,
      )
      const preparedArgs = await maybePrepareLlmCapabilityArgs(
        connectionId,
        name,
        injectedArgs,
        usageSource,
      )
      const confirmToken = await resolveConfirmToken(
        principal,
        connectionId,
        name,
        preparedArgs,
      )
      if (ac.signal.aborted) {
        throw new GatewayError(t('errors.gateway.cancelled'))
      }
      if (isOfficialHostStream(connectionId, name)) {
        await assertOfficialCapabilityGranted(principal, connectionId, name)
        const text = await dispatchOfficialHostStream(
          appId,
          connectionId,
          name,
          preparedArgs,
          handlers,
          ac.signal,
          usageSource,
        )
        noteConnectionOutcome(connectionId, true)
        return text
      }
      const handle = invokeGatewayStreamForRuntime(
        principal,
        connectionId,
        name,
        preparedArgs,
        handlers,
        { confirmToken, signal: ac.signal },
      )
      cancelInner = handle.cancel
      const text = await handle.done
      noteConnectionOutcome(connectionId, true)
      return text
    } catch (err) {
      noteConnectionOutcome(connectionId, false, err)
      throw err
    }
  })()

  return {
    cancel: () => {
      ac.abort()
      cancelInner?.()
    },
    done,
  }
}

export async function runtimeListCapabilities(appId: string): Promise<unknown[]> {
  const listGw =
    officialHostInvokeTestHooks.listGateway ?? listGatewayCapabilities
  const { listMergedMineEnvironmentCapabilities } = await import(
    '../environment/invoke.ts'
  )
  const mineMerged = await listMergedMineEnvironmentCapabilities({
    localApps: await loadLightAppApps(),
  })
  const principal = `app:${appId}`
  const grantedLight = mineMerged.filter((row) =>
    hasHostGrant(principal, row.connectionId, row.name),
  )
  let paired = false
  try {
    paired = officialHostInvokeTestHooks.isPaired
      ? officialHostInvokeTestHooks.isPaired()
      : isGatewayPaired()
  } catch {
    paired = false
  }
  if (!paired) {
    return grantedLight.map((c) => ({
      ...c,
      kind: 'light-app' as const,
      envId: c.envId,
    }))
  }
  let gw: Awaited<ReturnType<typeof listGatewayCapabilities>> = []
  try {
    gw = await listGw(principal)
  } catch {
    gw = []
  }
  return [
    ...grantedLight.map((c) => ({
      ...c,
      kind: 'light-app' as const,
      envId: c.envId,
    })),
    ...gw
      .filter((c) => !isLightAppConnectionId(c.connectionId))
      .map((c) => ({
        ...c,
        fiberState: getFiber(c.connectionId)?.state,
        kind: 'gateway',
        envId: 'local' as const,
      })),
  ]
}
