/**
 * Commercial L2 LLM proxy + preference writes.
 */

import { getCloudSessionToken as getCloudSessionTokenFromPrefs } from './prefs.ts'
import type { CloudAccount } from './types.ts'
import {
  CloudApiError,
  CloudNotConfiguredError,
  getCloudApiBase,
  requireCloud,
} from './commercial-core.ts'
import { t } from '../i18n/runtime.ts'
import { protocolWireById } from '../llm/protocolWireRegistry.ts'
import { ensureOfficialLegalAccepted } from '../legal/reconsent.ts'
import {
  OFFICIAL_LLM_SSE_FIRST_BYTE_MS,
  isOfficialSseIdleAbort,
  readOfficialLlmSse,
} from '../chatClient/officialSse.ts'
import {
  OFFICIAL_AI_PAYLOAD_TOO_LARGE_CODE,
  encodeOfficialLlmBody,
  officialLlmBodyOverLimit,
} from './llmBody.ts'
import { fetchCloudWithSessionRetry } from './sessionAuth.ts'
import { fetchPublicAuthConfig } from './providers/api-client.ts'
import {
  ensureCloudRunReady,
  isCloudRunColdStatus,
  isNginxUnavailableHtml,
  rememberedCloudRunScaleToZero,
} from './holdReady.ts'

/** Below server 270s budget and CloudBase HTTP ~300s cliff. */
export const OFFICIAL_LLM_CLIENT_BUDGET_MS = 260_000
/**
 * Failed-fetch fallback only. Budget abort and SSE idle abort are timeouts
 * regardless of elapsed. 8s was too short: mobile TCP / hold-ready often
 * exceeds it and got labeled timeout with no retry.
 */
export const OFFICIAL_LLM_SHORT_NETWORK_MS = OFFICIAL_LLM_SSE_FIRST_BYTE_MS
export const OFFICIAL_AI_TIMEOUT_CODE = 'official_ai_timeout'

export type OfficialLlmFetchFailureKind = 'user_abort' | 'timeout' | 'network'

export function classifyOfficialLlmFetchFailure(input: {
  elapsedMs: number
  userAborted: boolean
  budgetAborted: boolean
  idleAborted?: boolean
}): OfficialLlmFetchFailureKind {
  if (input.userAborted) return 'user_abort'
  if (input.budgetAborted || input.idleAborted) return 'timeout'
  if (input.elapsedMs >= OFFICIAL_LLM_SHORT_NETWORK_MS) return 'timeout'
  return 'network'
}

function officialAiTimeoutError(): CloudApiError {
  return new CloudApiError(
    t('errors.soft.officialAiTimeout'),
    504,
    OFFICIAL_AI_TIMEOUT_CODE,
  )
}

function linkAbortSignals(user: AbortSignal | undefined, budget: AbortController): () => void {
  if (!user) return () => {}
  if (user.aborted) {
    budget.abort()
    return () => {}
  }
  const onAbort = () => budget.abort()
  user.addEventListener('abort', onAbort, { once: true })
  return () => user.removeEventListener('abort', onAbort)
}

/** Update official LLM config-set / customize prefs (server-validated). */
export async function cloudPutLlmPreferences(body: {
  preferredConfigSetId?: string | null
  customizeEnabled?: boolean
  customBindings?: Record<
    string,
    Record<string, { providerId: string; modelId: string } | null>
  > | null
}): Promise<CloudAccount> {
  await ensureOfficialLegalAccepted('account')
  requireCloud('account')
  const { putLlmPreferences } = await import('./providers/api-client.ts')
  return putLlmPreferences(body)
}

export async function fetchOfficialLlmWithSessionRetry(input: {
  url: string
  headers: Record<string, string>
  body: BodyInit
  signal: AbortSignal
  accessToken: string
  base: string
  fetchImpl?: typeof fetch
  recover?: Parameters<typeof fetchCloudWithSessionRetry>[0]['recover']
}): Promise<Response> {
  return fetchCloudWithSessionRetry({
    url: input.url,
    init: {
      method: 'POST',
      headers: input.headers,
      body: input.body,
      signal: input.signal,
    },
    accessToken: input.accessToken,
    base: input.base,
    fetchImpl: input.fetchImpl,
    recover: input.recover,
  })
}

export function isOfficialLlmHoldCold(status: number, text: string): boolean {
  if (isNginxUnavailableHtml(text)) return true
  if (!isCloudRunColdStatus(status)) return false
  const trimmed = String(text || '').trim()
  if (!trimmed) return true
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return false
  return true
}

export async function cloudChatCompletions(options: {
  usageSource?: import('../llm/usageSource.ts').UsageSource
  body: Record<string, unknown>
  signal?: AbortSignal
  onThinking?: (cumulative: string) => void
  onContent?: (cumulative: string) => void
}): Promise<{ status: number; text: string }> {
  await ensureOfficialLegalAccepted('llm_proxy')
  requireCloud('llm_proxy')
  const base = getCloudApiBase()!
  const token = getCloudSessionTokenFromPrefs()
  if (!token) {
    throw new CloudApiError(t('errors.cloud.loginRequiredForLlm'), 401, 'unauthorized')
  }
  const encoded = await encodeOfficialLlmBody(options.body)
  if (options.usageSource) {
    const { usageHeader } = await import('../llm/usageSource.ts')
    encoded.headers['X-Sepzok-Usage'] = await usageHeader(options.usageSource)
  }
  if (officialLlmBodyOverLimit(encoded)) {
    throw new CloudApiError(
      t('errors.cloud.llmProxyPayloadTooLarge'),
      413,
      OFFICIAL_AI_PAYLOAD_TOO_LARGE_CODE,
    )
  }
  const budget = new AbortController()
  const timer = setTimeout(() => budget.abort(), OFFICIAL_LLM_CLIENT_BUDGET_MS)
  const unlink = linkAbortSignals(options.signal, budget)
  let llmAttemptStarted = 0
  let res: Response
  let text: string
  try {
    const pub = await fetchPublicAuthConfig().catch(() => null)
    if (pub && pub.accountCloudAvailable === false) {
      throw new CloudApiError(
        pub.accountCloudMessage || t('errors.cloud.accountCloudUnavailable'),
        403,
        'region_unavailable',
      )
    }
    const scaleToZero = rememberedCloudRunScaleToZero(base) === true
    await ensureCloudRunReady({
      kind: 'hold',
      base,
      enabled: scaleToZero,
      signal: budget.signal,
    })
    let retriedHold = false
    for (;;) {
      llmAttemptStarted = Date.now()
      res = await fetchOfficialLlmWithSessionRetry({
        url: `${base}/v1/llm${protocolWireById('chat_completions').gatewayPath}`,
        headers: encoded.headers,
        body: encoded.payload,
        signal: budget.signal,
        accessToken: token,
        base,
      })
      const wantStream = options.body?.stream === true
      const streamable = Boolean(wantStream && res.ok && res.body)
      if (streamable && res.body) {
        text = await readOfficialLlmSse(res.body, {
          signal: budget.signal,
          onThinking: options.onThinking,
          onContent: options.onContent,
        })
        break
      }
      text = await res.text()
      if (!retriedHold && isOfficialLlmHoldCold(res.status, text)) {
        retriedHold = true
        await ensureCloudRunReady({
          kind: 'hold',
          base,
          enabled: true,
          force: true,
          signal: budget.signal,
        })
        continue
      }
      break
    }
  } catch (err) {
    if (err instanceof CloudApiError || err instanceof CloudNotConfiguredError) {
      throw err
    }
    const kind = classifyOfficialLlmFetchFailure({
      elapsedMs: llmAttemptStarted > 0 ? Date.now() - llmAttemptStarted : 0,
      userAborted: Boolean(options.signal?.aborted),
      budgetAborted: budget.signal.aborted && !options.signal?.aborted,
      idleAborted: isOfficialSseIdleAbort(err),
    })
    if (kind === 'user_abort') {
      if (err instanceof DOMException && err.name === 'AbortError') throw err
      throw new DOMException('Aborted', 'AbortError')
    }
    if (kind === 'timeout') throw officialAiTimeoutError()
    throw new CloudApiError(t('errors.cloud.llmProxyConnectFailed'), 0, 'network')
  } finally {
    clearTimeout(timer)
    unlink()
  }
  if (/EXCEED_MAX_PAYLOAD_SIZE|official_ai_payload_too_large/i.test(text)) {
    throw new CloudApiError(
      t('errors.cloud.llmProxyPayloadTooLarge'),
      413,
      OFFICIAL_AI_PAYLOAD_TOO_LARGE_CODE,
    )
  }
  return { status: res.status, text }
}
