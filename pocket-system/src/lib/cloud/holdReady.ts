/**
 * Wait-until-ready for CloudRun min=0 (hold / mine).
 * Gated by public-config cloudRunScaleToZero; default off for official.
 */
import { CloudApiError } from './commercial-core.ts'
import { t } from '../i18n/runtime.ts'
import { isSelfhostCloudBackend } from './shopSelfhostOnly.ts'
import type { ServiceProfile } from './serviceProfile.ts'

export const HOLD_READY_PATH = '/v1/llm/ready'
export const MINE_READY_PATH = '/health'
export const HOLD_READY_MAX_ATTEMPTS = 4
export const HOLD_READY_CACHE_MS = 8 * 60 * 1000
export const HOLD_READY_NETWORK_COLD_MS = 25_000

const hotUntilMs = new Map<string, number>()
const inflight = new Map<string, Promise<void>>()
const scaleToZeroByBase = new Map<string, boolean>()

export function resetCloudRunReadyStateForTests(): void {
  hotUntilMs.clear()
  inflight.clear()
  scaleToZeroByBase.clear()
}

export function rememberCloudRunScaleToZero(base: string, value: boolean): void {
  scaleToZeroByBase.set(normalizeCloudApiBase(base), value)
}

export function rememberedCloudRunScaleToZero(
  base: string,
): boolean | undefined {
  return scaleToZeroByBase.get(normalizeCloudApiBase(base))
}

export function normalizeCloudApiBase(base: string): string {
  return base.replace(/\/$/, '')
}

export function isCloudRunColdStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504
}

export function isNginxUnavailableHtml(body: string): boolean {
  return /503 Service Temporarily Unavailable/i.test(body)
}

export function isCloudRunHotResponse(status: number, bodyText: string): boolean {
  if (isCloudRunColdStatus(status)) return false
  if (isNginxUnavailableHtml(bodyText)) return false
  return true
}

export function resolveCloudRunReadyTarget(input: {
  path: string
  backendId?: string
  serviceProfile?: ServiceProfile
  cloudRunScaleToZero?: boolean | null
}): { kind: 'hold' | 'mine'; enabled: boolean } | null {
  const mine =
    (typeof input.backendId === 'string' &&
      isSelfhostCloudBackend(input.backendId)) ||
    input.serviceProfile === 'selfhost'
  if (mine) {
    return {
      kind: 'mine',
      enabled: input.cloudRunScaleToZero !== false,
    }
  }
  if (
    input.path.startsWith('/v1/llm') ||
    input.path.startsWith('/v1/speech') ||
    input.path.startsWith('/v1/weixin-chat')
  ) {
    return {
      kind: 'hold',
      enabled: input.cloudRunScaleToZero === true,
    }
  }
  return null
}

function cacheKey(kind: 'hold' | 'mine', base: string): string {
  return `${kind}:${normalizeCloudApiBase(base)}`
}

export async function waitUntilCloudRunHot(input: {
  url: string
  signal?: AbortSignal
  fetchImpl?: typeof fetch
  now?: () => number
  maxAttempts?: number
}): Promise<void> {
  const fetchImpl = input.fetchImpl ?? fetch
  const max = input.maxAttempts ?? HOLD_READY_MAX_ATTEMPTS
  const clock = input.now ?? Date.now
  let lastErr: unknown
  for (let attempt = 0; attempt < max; attempt++) {
    if (input.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError')
    }
    const started = clock()
    try {
      const res = await fetchImpl(input.url, {
        method: 'GET',
        signal: input.signal,
      })
      const text = await res.text()
      if (isCloudRunHotResponse(res.status, text)) return
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err
      lastErr = err
      const elapsed = clock() - started
      if (elapsed < HOLD_READY_NETWORK_COLD_MS && attempt === max - 1) {
        throw lastErr instanceof Error
          ? lastErr
          : new CloudApiError(t('errors.cloud.connectFailedWithLocalOk'), 0, 'network')
      }
    }
  }
  throw new CloudApiError(t('errors.cloud.connectFailedWithLocalOk'), 0, 'network')
}

export async function ensureCloudRunReady(input: {
  kind: 'hold' | 'mine'
  base: string
  enabled: boolean
  force?: boolean
  signal?: AbortSignal
  fetchImpl?: typeof fetch
  now?: () => number
  cacheMs?: number
}): Promise<void> {
  if (!input.enabled) return
  const base = normalizeCloudApiBase(input.base)
  if (!base) return
  const key = cacheKey(input.kind, base)
  const clock = input.now ?? Date.now
  if (!input.force && (hotUntilMs.get(key) ?? 0) > clock()) return
  const pending = inflight.get(key)
  if (pending) return pending
  const path = input.kind === 'mine' ? MINE_READY_PATH : HOLD_READY_PATH
  const run = waitUntilCloudRunHot({
    url: `${base}${path}`,
    signal: input.signal,
    fetchImpl: input.fetchImpl,
    now: input.now,
  })
    .then(() => {
      hotUntilMs.set(key, clock() + (input.cacheMs ?? HOLD_READY_CACHE_MS))
    })
    .finally(() => {
      inflight.delete(key)
    })
  inflight.set(key, run)
  return run
}
