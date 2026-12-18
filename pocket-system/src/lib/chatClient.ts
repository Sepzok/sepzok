import {
  CloudApiError,
  CloudNotConfiguredError,
  cloudChatCompletions,
  isCloudEnabled,
} from './cloud/index.ts'
import { injectHostSpace } from './capability/context.ts'
import { HOST_SPACES } from './capability/hostSpaces.ts'
import { isSlotRouterError } from './capability/facadeLog.ts'
import { isOfficialAiProviderAvailable } from './cloud/serviceProfile.ts'
import { effectiveAiTransport } from './cloud/preferOfficialCloud.ts'
import { isNginxUnavailableHtml } from './cloud/holdReady.ts'
import { isCloudSessionUnauthorizedBody } from './cloud/sessionAuth.ts'
import { chatBinding, ownChatSettings } from './llm/chatConnection.ts'
import { hostDialogueModel, hostStandardChatModel } from './gateway/syncLlm.ts'
import { t } from './i18n/runtime.ts'
import { prepareMessagesForLlm } from './llm/prepareMessagesForLlm.ts'
import { protocolWireById } from './llm/protocolWireRegistry.ts'
import { completeVisionCaption } from './llm/captionUserImages.ts'
import { providerSupportsTools } from './llm/toolsCapability.ts'
import { type MessageContent } from './llm/messageContent.ts'
import type { ApiSettings, ChatMessage, LlmCapabilityId, TokenUsage } from '../types'
import {
  isStudioOnDeviceModel,
  onDeviceMinicpmOutputCap,
  onDevicePageOutputCap,
} from './llm/ondevice/catalog.ts'
import {
  collectHttpArgPiecesByCallId,
  type FileToolHttpArgPiece,
} from './agent/tools/fileToolShape.ts'
import {
  loadLiveOutput,
  officialRequestUsesStream,
} from './agent/liveOutput.ts'
import { assertPointsAvailable } from './cloud/pointsSpendGuard.ts'
import { recordByokHopIfNeeded } from './llm/byokPointsStore.ts'
import { reportByokTokenUsage } from './cloud/tokenUsage.ts'
import {
  notePromoReplayTurn,
  promoReplayCaptureArmed,
  type PromoTurnRecord,
} from './studio/promoReplayCapture.ts'

export type { TokenUsage }

function aiTransport(
  settings: ApiSettings,
): 'byok' | 'pocket_proxy' | 'ondevice' | 'off' {
  return effectiveAiTransport(settings)
}

function flattenOnDeviceContent(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part
        if (part && typeof part === 'object' && 'text' in part) {
          const text = (part as { text?: unknown }).text
          return typeof text === 'string' ? text : ''
        }
        return ''
      })
      .join('')
  }
  return ''
}

/** Keep OpenAI image_url parts so native mtmd can decode data URLs. */
export function onDeviceChatContent(content: unknown): string | Array<Record<string, unknown>> {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    const parts = content.filter(
      (part): part is Record<string, unknown> => Boolean(part) && typeof part === 'object',
    )
    if (parts.some((p) => p.type === 'image_url' || p.type === 'image')) {
      return parts
    }
    return flattenOnDeviceContent(content)
  }
  return flattenOnDeviceContent(content)
}

/** 从 OpenAI 兼容响应解析 usage；缺失或非法则 null */
export function parseTokenUsage(raw: unknown): TokenUsage | null {
  if (!raw || typeof raw !== 'object') return null
  const usage = (raw as { usage?: unknown }).usage
  if (!usage || typeof usage !== 'object') return null
  const u = usage as Record<string, unknown>
  const prompt = numOrUndef(u.prompt_tokens)
  const completion = numOrUndef(u.completion_tokens)
  const total = numOrUndef(u.total_tokens)
  if (prompt === undefined && completion === undefined && total === undefined) {
    return null
  }
  const promptTokens = prompt ?? 0
  const completionTokens = completion ?? 0
  const cacheHit = numOrUndef(u.prompt_cache_hit_tokens)
  const cacheMissRaw = numOrUndef(u.prompt_cache_miss_tokens)
  const completionMs = numOrUndef(u.completion_ms)
  const out: TokenUsage = {
    promptTokens,
    completionTokens,
    totalTokens: total ?? promptTokens + completionTokens,
  }
  if (prompt === undefined) out.promptUnknown = true
  if (completionMs !== undefined) out.completionMs = completionMs
  if (cacheHit !== undefined || cacheMissRaw !== undefined) {
    const cacheHitTokens = cacheHit ?? 0
    out.cacheHitTokens = cacheHitTokens
    out.cacheMissTokens =
      cacheMissRaw !== undefined
        ? cacheMissRaw
        : Math.max(0, promptTokens - cacheHitTokens)
  }
  return out
}

/** 从 message 上读取常见思考/推理字段 */
export function extractThinking(message: unknown): string | null {
  if (!message || typeof message !== 'object') return null
  const m = message as Record<string, unknown>
  for (const key of ['reasoning_content', 'reasoning', 'thinking'] as const) {
    const v = m[key]
    if (typeof v === 'string' && v.trim()) return v.trim()
  }
  return null
}

function numOrUndef(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined
}

export class ApiConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ApiConfigError'
  }
}

export class ApiRequestError extends Error {
  status?: number
  body?: string
  /** Agent 循环可对瞬时失败自动重试（如连接抖动） */
  transient?: boolean
  constructor(
    message: string,
    status?: number,
    body?: string,
    opts?: { transient?: boolean },
  ) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
    this.body = body
    if (opts?.transient) this.transient = true
  }
}

/** On-device Studio / SLM calls do not need navigator.onLine. */
export function llmAllowsOffline(settings?: ApiSettings): boolean {
  if (!settings) return false
  return (
    aiTransport(settings) === 'ondevice' ||
    isStudioOnDeviceModel(settings.model || '')
  )
}

function assertOnline(settings?: ApiSettings): void {
  if (llmAllowsOffline(settings)) return
  // Node / SSR: no navigator — skip. Browser: respect navigator.onLine.
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.onLine === 'boolean' &&
    !navigator.onLine
  ) {
    throw new ApiConfigError(t('errors.chat.offline'))
  }
}

function assertSettings(settings: ApiSettings): void {
  if (!settings.model.trim()) {
    throw new ApiConfigError(t('errors.chat.missingModel'))
  }
  if (aiTransport(settings) === 'off') {
    throw new ApiConfigError(t('errors.chat.moduleOff'))
  }
  if (aiTransport(settings) === 'ondevice') return
  if (aiTransport(settings) === 'pocket_proxy') {
    if (!isOfficialAiProviderAvailable() && !isCloudEnabled()) {
      throw new ApiConfigError(t('errors.chat.proxyCloudDisabled'))
    }
    if (!isOfficialAiProviderAvailable()) {
      throw new ApiConfigError(t('errors.chat.proxyCloudDisabled'))
    }
    return
  }
  if (!settings.baseUrl.trim()) {
    throw new ApiConfigError(t('errors.chat.missingBaseUrl'))
  }
  if (!settings.apiKey.trim()) {
    throw new ApiConfigError(t('errors.chat.missingApiKey'))
  }
}

export async function testConnection(settings: ApiSettings): Promise<string> {
  assertOnline(settings)
  assertSettings(settings)
  const body: Record<string, unknown> = {
    messages: [{ role: 'user', content: 'Reply with exactly: ok' }],
    max_tokens: 8,
    temperature: 0,
    model: settings.model,
  }
  let status: number
  let text: string
  try {
    ;({ status, text } = await postChatCompletions({ settings, body }))
  } catch (err) {
    if (err instanceof CloudNotConfiguredError || err instanceof CloudApiError) {
      throw new ApiConfigError(err.message)
    }
    throw err
  }
  if (!status || status < 200 || status >= 300) {
    throw new ApiRequestError(humanizeHttpError(status, text), status, text)
  }
  try {
    const data = JSON.parse(text) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    return data.choices?.[0]?.message?.content?.trim() || t('errors.chat.connectionOk')
  } catch {
    return t('errors.chat.connectionOk')
  }
}

export function humanizeHttpError(status: number, body: string): string {
  if (
    /"error"\s*:\s*"content_blocked"/i.test(body) ||
    /data_inspection_failed|DataInspectionFailed/i.test(body)
  ) {
    if (
      /"direction"\s*:\s*"output"/i.test(body) ||
      /Output(?: text)? data may contain inappropriate content/i.test(body)
    ) {
      return t('errors.cloud.contentBlockedOutput')
    }
    return t('errors.cloud.contentBlockedInput')
  }
  if (
    /official_ai_payload_too_large|EXCEED_MAX_PAYLOAD_SIZE/i.test(body) ||
    /官方 AI 请求过大|Official AI request is too large/i.test(body)
  ) {
    return t('errors.cloud.llmProxyPayloadTooLarge')
  }
  if (
    /official_ai_timeout/i.test(body) ||
    /官方 AI 响应超时/.test(body) ||
    /Official AI timed out/i.test(body)
  ) {
    return t('errors.soft.officialAiTimeout')
  }
  if (
    /official_ai_upstream_quota/i.test(body) ||
    /并非当前账号已用完|是官方 AI 这边暂时用不了|官方 AI 服务暂时额度不足|不是你的账号用完了/.test(
      body,
    ) ||
    /not because your account has been used up|unavailable on our side, not yours|Official AI is temporarily out of service quota/i.test(
      body,
    )
  ) {
    return t('errors.soft.officialAiUpstreamQuota')
  }
  if (
    /"error"\s*:\s*"quota_exceeded"/i.test(body) ||
    /当前账号的官方 AI 已用完|本月官方 AI 点数已用完|你的官方 AI 已经用完了|当前账号的官方 AI 额度已用完|Sepzok LLM 额度不足/.test(
      body,
    )
  ) {
    return t('errors.soft.officialAiUserQuota')
  }
  if (status === 0) {
    return t('errors.chat.httpNetwork')
  }
  if (status === 401 || status === 403) {
    if (isCloudSessionUnauthorizedBody(body)) {
      return t('errors.cloud.sessionExpired')
    }
    return t('errors.chat.httpAuth', { status })
  }
  if (status === 404) {
    return t('errors.chat.httpNotFound')
  }
  if (status === 429) {
    return t('errors.chat.httpRateLimit')
  }
  if (isNginxUnavailableHtml(body)) {
    return t('errors.soft.officialAiUnavailable')
  }
  const snippet = body.slice(0, 280)
  return t('errors.chat.httpGeneric', {
    status,
    detail: snippet ? t('errors.chat.httpGenericDetail', { snippet }) : '',
  })
}

export interface ChatToolDef {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: Record<string, unknown>
  }
}

export interface ChatCompletionMessage {
  role: string
  content: string | null
  tool_calls?: Array<{
    id: string
    type: 'function'
    function: { name: string; arguments: string }
  }>
  /** DeepSeek thinking passback; omitted on the wire when thinking is off. */
  reasoning_content?: string
  /** Legacy OpenAI field; normalized into tool_calls when present. */
  function_call?: { name?: string; arguments?: unknown }
}

function stringifyToolArguments(raw: unknown): string {
  if (typeof raw === 'string') return raw || '{}'
  if (raw === undefined || raw === null) return '{}'
  try {
    return JSON.stringify(raw)
  } catch {
    return '{}'
  }
}

/**
 * Normalize provider quirks before the agent loop:
 * - legacy `function_call` → `tool_calls`
 * - object `arguments` → JSON string
 */
export function normalizeChatCompletionMessage(
  message: ChatCompletionMessage,
): ChatCompletionMessage {
  let toolCalls = message.tool_calls ? [...message.tool_calls] : undefined

  if ((!toolCalls || toolCalls.length === 0) && message.function_call?.name) {
    toolCalls = [
      {
        id: 'call_legacy_function',
        type: 'function',
        function: {
          name: message.function_call.name,
          arguments: stringifyToolArguments(message.function_call.arguments),
        },
      },
    ]
  }

  if (toolCalls?.length) {
    toolCalls = toolCalls.map((tc, i) => ({
      id: tc.id || `call_${i + 1}`,
      type: 'function' as const,
      function: {
        name: tc.function?.name || '',
        arguments: stringifyToolArguments(tc.function?.arguments),
      },
    }))
  }

  return {
    ...message,
    tool_calls: toolCalls,
  }
}

export type FinishReason =
  | 'stop'
  | 'length'
  | 'tool_calls'
  | 'content_filter'
  | 'function_call'
  | string
  | null

type ApiMessage =
  | {
      role: 'system' | 'user' | 'assistant'
      content: MessageContent
      tool_calls?: ChatCompletionMessage['tool_calls']
      reasoning_content?: string
    }
  | { role: 'tool'; tool_call_id: string; content: MessageContent }

/** BYOK / self-hosted: SCF 900s can buffer a 64K completion. */
const AGENT_MAX_TOKENS = 65536
/** Agent 请求 max_tokens 被拒时逐级回退（仍高于旧版 8K/16K 默认） */
const AGENT_MAX_TOKEN_ATTEMPTS = [65536, 32768, 16384, 8192] as const
/**
 * Official CloudBase HTTP access dies at ~300s. 64K buffered completions
 * miss that cliff; keep official Agent at the server HTTP-safe cap.
 */
const OFFICIAL_AGENT_MAX_TOKENS = 16_384
const OFFICIAL_AGENT_MAX_TOKEN_ATTEMPTS = [16_384, 8192] as const

export function agentMaxTokenPlan(
  transport: 'byok' | 'pocket_proxy' | 'ondevice' | 'off',
  options?: { pageOnDevice?: boolean; minicpmOnDevice?: boolean; nCtx?: number },
): { maxTokens: number; maxTokenAttempts: readonly number[] } {
  if (transport === 'pocket_proxy') {
    return {
      maxTokens: OFFICIAL_AGENT_MAX_TOKENS,
      maxTokenAttempts: OFFICIAL_AGENT_MAX_TOKEN_ATTEMPTS,
    }
  }
  if (transport === 'ondevice') {
    if (options?.minicpmOnDevice) {
      const cap = onDeviceMinicpmOutputCap(options.nCtx ?? 0)
      const retry = Math.max(128, Math.floor(cap / 2))
      return {
        maxTokens: cap,
        maxTokenAttempts: cap >= 2048 ? [2048, 1536] : [cap, retry],
      }
    }
    if (options?.pageOnDevice) {
      const cap = onDevicePageOutputCap(options.nCtx ?? 0)
      return {
        maxTokens: cap,
        maxTokenAttempts: cap >= 1536 ? [1536, 768] : [768, 512],
      }
    }
    return {
      maxTokens: 768,
      maxTokenAttempts: [768, 512],
    }
  }
  return {
    maxTokens: AGENT_MAX_TOKENS,
    maxTokenAttempts: AGENT_MAX_TOKEN_ATTEMPTS,
  }
}

export function agentOutputTokenCap(
  settings: ApiSettings,
  options?: { pageOnDevice?: boolean; minicpmOnDevice?: boolean; nCtx?: number },
): number {
  return agentMaxTokenPlan(aiTransport(settings), options).maxTokens
}
const DEFAULT_MAX_TOKENS = 8192

function looksLikeMaxTokensRejection(status: number, body: string): boolean {
  if (status !== 400 && status !== 422) return false
  const lower = body.toLowerCase()
  return (
    lower.includes('max_tokens') ||
    lower.includes('max tokens') ||
    lower.includes('context_length') ||
    lower.includes('maximum context') ||
    lower.includes('too large')
  )
}

async function postChatCompletions(options: {
  usageSource?: import('./llm/usageSource.ts').UsageSource
  settings: ApiSettings
  body: Record<string, unknown>
  signal?: AbortSignal
  onThinking?: (cumulative: string) => void
  onContent?: (cumulative: string) => void
}): Promise<{ status: number; text: string }> {
  const { settings, body, signal, onThinking, onContent } = options
  const llm = injectHostSpace<{
      chatCompletions?: (params: {
        usageSource?: import('./llm/usageSource.ts').UsageSource
        settings: ApiSettings
        body: Record<string, unknown>
        signal?: AbortSignal
        onThinking?: (cumulative: string) => void
        onContent?: (cumulative: string) => void
      }) => Promise<{ status: number; text: string }>
    }>(HOST_SPACES.llmChat)
  if (llm?.chatCompletions) {
    try {
      return await llm.chatCompletions({
        usageSource: options.usageSource,
        settings,
        body,
        signal,
        onThinking,
        onContent,
      })
    } catch (err) {
      if (isSlotRouterError(err)) {
        throw new ApiRequestError(t('errors.chat.llmSlotUnavailable'))
      }
      throw err
    }
  }
  // A space entry without chatCompletions is only a capability declaration
  // stub ({ id }), not a chat backend. Transport selection below (official
  // cloud / BYOK) is the single source of truth, so a stub must not block it.
  if (aiTransport(settings) === 'pocket_proxy') {
    try {
      return await cloudChatCompletions({ usageSource: options.usageSource, body, signal, onThinking, onContent })
    } catch (err) {
      if (err instanceof CloudNotConfiguredError || err instanceof CloudApiError) {
        throw new ApiRequestError(
          err.message,
          err instanceof CloudApiError ? err.status : undefined,
          err instanceof CloudApiError && err.code
            ? JSON.stringify({ error: err.code })
            : undefined,
        )
      }
      throw err
    }
  }
  const { resolveByokHttpWire } = await import('./llm/aiProviders.ts')
  try {
    return await protocolWireById(resolveByokHttpWire(settings)).post({
      baseUrl: settings.baseUrl,
      apiKey: settings.apiKey,
      body,
      signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new ApiRequestError(t('errors.chat.connectFailed'), undefined, undefined, {
      transient: true,
    })
  }
}

export async function chatCompletions(options: {
  usageSource?: import('./llm/usageSource.ts').UsageSource
  settings: ApiSettings
  messages: ApiMessage[]
  tools?: ChatToolDef[]
  toolChoice?: 'auto' | 'none' | 'required'
  signal?: AbortSignal
  /** 单次 completion 上限；默认 8192（兼容旧调用） */
  maxTokens?: number
  /** max_tokens 被拒时的重试序列；默认仅尝试 maxTokens 一次 */
  maxTokenAttempts?: readonly number[]
  /**
   * Sampling temperature. Default 0.2 (Agent / coding). Idea oneshots pass a higher value.
   */
  temperature?: number
  /**
   * DeepSeek 风格 thinking。
   * Agent 默认 disabled（把输出配额留给 tool_calls）；复杂任务可开 enabled。
   * 未设置则不传该字段（云代理会默认 disabled）。
   */
  thinking?: 'enabled' | 'disabled'
  /**
   * `text` = Studio / 创作 (coding-plan OK). `chat` = light apps / host dialogue.
   * Default `chat` so a missed caller cannot leak a coding-plan hop.
   */
  capability?: Extract<LlmCapabilityId, 'text' | 'chat'>
  /**
   * Skip vision prepare (passthrough). Callers that already hold
   * multimodal parts for a vision model can set this to avoid a second pass.
   */
  skipPrepare?: boolean
  /**
   * Page-studio on-device tool prompt. Only attached when transport is ondevice.
   * Official / BYOK bodies must not include this field.
   */
  onDeviceToolsPrompt?: string
  onThinking?: (cumulative: string) => void
  onContent?: (cumulative: string) => void
  /** Official path only. Default: stored plus-sheet pref (on). */
  liveOutput?: boolean
}): Promise<{
  message: ChatCompletionMessage
  finishReason: FinishReason
  raw: unknown
  maxTokensUsed: number
  usage: TokenUsage | null
  thinking: string | null
  httpArgPiecesByCallId?: Record<string, FileToolHttpArgPiece[]>
}> {
  const { tools, toolChoice, signal, onDeviceToolsPrompt, onThinking, onContent } = options
  const capability = options.capability ?? 'chat'
  // A caption is already resolved for the visual slot. Only its wire format
  // uses the chat endpoint. Do not reroute the image to the dialogue service.
  const visual = !options.capability && options.settings.capability === 'visual_understanding'
  let settings: ApiSettings = { ...options.settings, capability }
  if (visual) {
    const ref = Object.values(settings.configSets ?? {}).find((set) => set.isDefault)
      ?.bindings.visual_understanding?.[settings.effortTier ?? 'standard']
    if (!ref || ref.modelId !== settings.model) throw new ApiConfigError(t('errors.chat.missingModel'))
    settings = { ...options.settings, effortBindings: { ...settings.effortBindings, standard: ref } }
  } else if (capability === 'chat' && chatBinding(settings) && aiTransport(settings) === 'byok') {
    settings = ownChatSettings(settings)
  }
  assertOnline(settings)
  assertSettings(settings)

  if (aiTransport(settings) === 'pocket_proxy') {
    assertPointsAvailable({
      surface: capability === 'text' ? 'create' : 'chat',
      official: true,
    })
  }

  const messages = options.skipPrepare
    ? options.messages
    : ((await prepareMessagesForLlm({
        messages: options.messages,
        settings,
        signal,
        completeVision: input => completeVisionCaption({ ...input, usageSource: options.usageSource }),
      })) as ApiMessage[])

  const tryTokens = options.maxTokenAttempts?.length
    ? [...options.maxTokenAttempts]
    : [options.maxTokens ?? DEFAULT_MAX_TOKENS]

  const baseBody: Record<string, unknown> = {
    temperature: resolveChatTemperature(options.temperature),
    messages: messagesForThinkingMode(messages, options.thinking),
  }
  if (aiTransport(settings) === 'pocket_proxy') {
    if (
      officialRequestUsesStream({
        transport: 'pocket_proxy',
        liveOutput: options.liveOutput ?? loadLiveOutput(),
      })
    ) {
      // Assembled back into one JSON completion (not the buffered {status,text} parse).
      baseBody.stream = true
    }
  }
  // Studio plus-page → capability text. Light apps / host chat → chat.
  baseBody.capability = capability
  const model = visual ? settings.model
    : capability === 'text'
      ? hostStandardChatModel(settings)
      : hostDialogueModel(settings)
  if (model) baseBody.model = model
  const thinkingField = resolveThinkingField(options.thinking)
  if (thinkingField) {
    baseBody.thinking = thinkingField
  }
  if (tools?.length) {
    if (!providerSupportsTools(settings)) {
      throw new ApiRequestError(t('errors.chat.toolsUnsupported'))
    }
    baseBody.tools = tools
    if (shouldSendToolChoice(options.thinking)) {
      baseBody.tool_choice = toolChoice || 'auto'
    }
  }
  if (
    aiTransport(settings) === 'ondevice' &&
    typeof onDeviceToolsPrompt === 'string'
  ) {
    baseBody.onDeviceToolsPrompt = onDeviceToolsPrompt
  }

  let lastText = ''
  let maxTokensUsed = tryTokens[0]
  let lastAttemptMs: number | undefined
  const turnStarted = Date.now()

  for (let i = 0; i < tryTokens.length; i++) {
    maxTokensUsed = tryTokens[i]
    const attemptStarted = Date.now()
    const { status, text } = await postChatCompletions({
      usageSource: options.usageSource,
      settings,
      signal,
      onThinking,
      onContent,
      body: { ...baseBody, max_tokens: maxTokensUsed },
    })
    lastText = text
    if (status >= 200 && status < 300) {
      lastAttemptMs = Date.now() - attemptStarted
      break
    }
    const canRetry =
      i < tryTokens.length - 1 &&
      looksLikeMaxTokensRejection(status, text)
    if (!canRetry) {
      throw new ApiRequestError(humanizeHttpError(status, text), status, text)
    }
  }

  let data: {
    choices?: Array<{
      message?: ChatCompletionMessage
      finish_reason?: FinishReason
    }>
    usage?: unknown
  }
  try {
    data = JSON.parse(lastText) as typeof data
  } catch {
    throw new ApiRequestError(t('errors.chat.invalidJson'))
  }

  const choice = data.choices?.[0]
  const rawMessage = choice?.message
  if (!rawMessage) {
    throw new ApiRequestError(t('errors.chat.emptyModel'))
  }
  const message = normalizeChatCompletionMessage(rawMessage)
  const usage = parseTokenUsage(data)
  if (usage && usage.completionMs == null && lastAttemptMs != null) {
    usage.completionMs = lastAttemptMs
  }
  if (usage) {
    const transport = aiTransport(settings)
    recordByokHopIfNeeded(transport, usage.totalTokens, settings.model)
    reportByokTokenUsage(transport, usage.totalTokens, settings.model)
  }
  if (promoReplayCaptureArmed()) {
    notePromoReplayTurn(
      promoTurnFromCompletion({
        elapsedMs: Date.now() - turnStarted,
        raw: data,
        usage,
        finishReason: choice?.finish_reason ?? null,
        message,
        user: lastUserText(messages),
      }),
    )
  }
  return {
    message,
    finishReason: choice?.finish_reason ?? null,
    raw: data,
    maxTokensUsed,
    usage,
    thinking: extractThinking(message),
    httpArgPiecesByCallId: collectHttpArgPiecesByCallId(data),
  }
}

/** Agent 循环：官方通道按 HTTP 安全上限；自备密钥 仍 64K。网关拒则逐级回退 */
export async function agentChatCompletions(
  options: Omit<
    Parameters<typeof chatCompletions>[0],
    'maxTokens' | 'maxTokenAttempts' | 'thinking'
  > & {
    /** 复杂任务可开；默认 false（关 thinking，配额留给 tool_calls） */
    enableThinking?: boolean
    tokenPlan?: { maxTokens: number; maxTokenAttempts: readonly number[] }
  },
): Promise<Awaited<ReturnType<typeof chatCompletions>>> {
  const { enableThinking, tokenPlan, ...rest } = options
  const plan =
    tokenPlan ?? agentMaxTokenPlan(aiTransport(rest.settings))
  return chatCompletions({
    ...rest,
    capability: rest.capability ?? 'text',
    maxTokens: plan.maxTokens,
    maxTokenAttempts: plan.maxTokenAttempts,
    thinking: enableThinking ? 'enabled' : 'disabled',
  })
}

/** 纯函数：显式 thinking 字段（供单测与请求体组装） */
export function resolveThinkingField(
  thinking?: 'enabled' | 'disabled',
): { type: 'enabled' | 'disabled' } | undefined {
  if (thinking === 'enabled' || thinking === 'disabled') {
    return { type: thinking }
  }
  return undefined
}

/** Thinking mode rejects tool_choice on DeepSeek; omit it when enabled. */
export function shouldSendToolChoice(
  thinking?: 'enabled' | 'disabled',
): boolean {
  return thinking !== 'enabled'
}

type ThinkingWireMessage = {
  role?: string
  reasoning_content?: string
  [key: string]: unknown
}

/** Thinking on: every assistant row carries reasoning_content (maybe ""). Off: strip it. */
export function messagesForThinkingMode<T extends ThinkingWireMessage>(
  messages: readonly T[],
  thinking?: 'enabled' | 'disabled',
): T[] {
  if (thinking === 'enabled') {
    return messages.map((row) => {
      if (row.role !== 'assistant') return { ...row }
      const existing =
        typeof row.reasoning_content === 'string' ? row.reasoning_content : ''
      return { ...row, reasoning_content: existing }
    })
  }
  return messages.map((row) => {
    if (!Object.prototype.hasOwnProperty.call(row, 'reasoning_content')) {
      return { ...row }
    }
    const next = { ...row }
    delete next.reasoning_content
    return next
  })
}

export const DEFAULT_CHAT_TEMPERATURE = 0.2

/** 未传或非有限数时用编码默认 0.2，不静默改到其它值。 */
export function resolveChatTemperature(temperature?: number): number {
  return typeof temperature === 'number' && Number.isFinite(temperature)
    ? temperature
    : DEFAULT_CHAT_TEMPERATURE
}

export async function streamChat(options: {
  usageSource?: import('./llm/usageSource.ts').UsageSource
  settings: ApiSettings
  system: string
  messages: Array<
    Pick<ChatMessage, 'role' | 'content'> & {
      content?: MessageContent
    }
  >
  onDelta: (chunk: string) => void
  signal?: AbortSignal
}): Promise<string> {
  const { settings, system, onDelta, signal } = options
  assertOnline(settings)
  assertSettings(settings)

  const prepared = await prepareMessagesForLlm({
    messages: [
      { role: 'system', content: system },
      ...options.messages
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .map((m) => ({ role: m.role, content: m.content as MessageContent })),
    ],
    settings,
    signal,
    completeVision: input => completeVisionCaption({ ...input, usageSource: options.usageSource }),
  })

  const { resolveByokHttpWire } = await import('./llm/aiProviders.ts')
  const protocol = protocolWireById(resolveByokHttpWire(settings))
  if (protocol.id === 'messages') {
    // Anthropic SSE not wired yet: one buffered completion, then a single delta.
    try {
      const { status, text } = await protocol.post({
        baseUrl: settings.baseUrl,
        apiKey: settings.apiKey,
        body: {
          model: settings.model,
          temperature: 0.3,
          max_tokens: 8192,
          messages: prepared,
        },
        signal,
      })
      if (status < 200 || status >= 300) {
        throw new ApiRequestError(humanizeHttpError(status, text), status, text)
      }
      let content = ''
      try {
        const data = JSON.parse(text) as {
          choices?: Array<{ message?: { content?: string | null } }>
        }
        content = data.choices?.[0]?.message?.content?.trim() || ''
      } catch {
        content = ''
      }
      if (!content) {
        throw new ApiRequestError(t('errors.chat.emptyModel'))
      }
      onDelta(content)
      return content
    } catch (err) {
      if (err instanceof ApiRequestError) throw err
      if (err instanceof DOMException && err.name === 'AbortError') throw err
      throw new ApiRequestError(t('errors.chat.connectFailed'), undefined, undefined, {
        transient: true,
      })
    }
  }

  let res: Response
  try {
    res = await fetch(protocol.url(settings.baseUrl), {
      method: 'POST',
      headers: protocol.headers(settings.apiKey),
      body: JSON.stringify({
        model: settings.model,
        stream: true,
        temperature: 0.3,
        max_tokens: 8192,
        messages: prepared,
      }),
      signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new ApiRequestError(t('errors.chat.connectFailed'), undefined, undefined, {
      transient: true,
    })
  }

  if (!res.ok) {
    const text = await res.text()
    throw new ApiRequestError(humanizeHttpError(res.status, text), res.status, text)
  }

  if (!res.body) {
    throw new ApiRequestError(t('errors.chat.noReadableStream'))
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let full = ''
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() || ''
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed.startsWith('data:')) continue
      const data = trimmed.slice(5).trim()
      if (data === '[DONE]') continue
      try {
        const json = JSON.parse(data) as {
          choices?: Array<{ delta?: { content?: string } }>
        }
        const delta = json.choices?.[0]?.delta?.content
        if (delta) {
          full += delta
          onDelta(delta)
        }
      } catch {
        // skip partial json
      }
    }
  }

  if (!full.trim()) {
    throw new ApiRequestError(t('errors.chat.emptyModel'))
  }
  return full
}

function lastUserText(
  messages: ReadonlyArray<{ role?: string; content?: unknown }>,
): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const row = messages[i]
    if (row?.role !== 'user') continue
    if (typeof row.content === 'string') return row.content
    try {
      return JSON.stringify(row.content ?? '')
    } catch {
      return ''
    }
  }
  return ''
}

function rawUsageNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  return null
}

function promoTurnFromCompletion(input: {
  elapsedMs: number
  raw: { model?: unknown; usage?: unknown }
  usage: TokenUsage | null
  finishReason: FinishReason
  message: ChatCompletionMessage
  user: string
}): PromoTurnRecord {
  const usageObj =
    input.raw.usage && typeof input.raw.usage === 'object'
      ? (input.raw.usage as Record<string, unknown>)
      : null
  const promptTokens = rawUsageNumber(usageObj?.prompt_tokens)
  const completionTokens = rawUsageNumber(usageObj?.completion_tokens)
  const totalTokens = rawUsageNumber(usageObj?.total_tokens)
  if (
    promptTokens == null ||
    completionTokens == null ||
    totalTokens == null ||
    input.usage?.promptUnknown
  ) {
    throw new Error('做同款记录缺 token')
  }
  const cacheHitReported =
    usageObj != null &&
    Object.prototype.hasOwnProperty.call(usageObj, 'prompt_cache_hit_tokens') &&
    usageObj.prompt_cache_hit_tokens != null
  const cacheMissReported =
    usageObj != null &&
    Object.prototype.hasOwnProperty.call(usageObj, 'prompt_cache_miss_tokens') &&
    usageObj.prompt_cache_miss_tokens != null
  const completionMsReported =
    usageObj != null &&
    Object.prototype.hasOwnProperty.call(usageObj, 'completion_ms') &&
    usageObj.completion_ms != null
  const content =
    typeof input.message.content === 'string' ? input.message.content : null
  return {
    elapsedMs: input.elapsedMs,
    model: typeof input.raw.model === 'string' ? input.raw.model : null,
    finishReason: input.finishReason,
    user: input.user,
    promptTokens,
    completionTokens,
    totalTokens,
    cacheHitTokens: cacheHitReported
      ? rawUsageNumber(usageObj?.prompt_cache_hit_tokens)
      : null,
    cacheHitReported,
    cacheMissTokens: cacheMissReported
      ? rawUsageNumber(usageObj?.prompt_cache_miss_tokens)
      : null,
    cacheMissReported,
    completionMs: completionMsReported
      ? rawUsageNumber(usageObj?.completion_ms)
      : null,
    completionMsReported,
    toolCalls: (input.message.tool_calls ?? []).map((call) => ({
      name: call.function?.name || '',
      arguments: call.function?.arguments || '',
    })),
    content,
  }
}
