import type { ApiSettings } from '../../types.ts'
import { effectiveAiTransport, prefersOfficialCloud } from '../cloud/preferOfficialCloud.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'

export { CREATE_ROUND_RISK_TOKENS } from './createRoundRiskTokens.ts'

const LAST_OFFICIAL_CREATE_SPEND_KEY = 'sepzok.create.lastOfficialSpend'

type StoredCreateSpend = { tokens: number; at: number }

/** Account-quota stored units from billing `officialPoints` only (not LLM tokens). */
export function spendFromCreateUsage(
  usage:
    | { officialPoints?: number; totalTokens?: number }
    | null
    | undefined,
): number | null {
  if (!usage) return null
  const points = Number(usage.officialPoints)
  if (Number.isFinite(points) && points > 0) return Math.floor(points)
  return null
}

export function readLastOfficialCreateSpend(): number | null {
  const raw = hostStorageGet(LAST_OFFICIAL_CREATE_SPEND_KEY)
  if (!raw) return null
  try {
    const o = JSON.parse(raw) as Partial<StoredCreateSpend>
    const tokens = Number(o.tokens)
    if (!Number.isFinite(tokens) || tokens <= 0) return null
    return Math.floor(tokens)
  } catch {
    return null
  }
}

export function clearLastOfficialCreateSpend(): void {
  try {
    hostStorageRemove(LAST_OFFICIAL_CREATE_SPEND_KEY)
  } catch {
    /* ignore */
  }
}

export function recordLastOfficialCreateSpend(
  tokens: number,
  now = Date.now(),
): number | null {
  const n = Math.floor(Number(tokens))
  if (!Number.isFinite(n) || n <= 0) return readLastOfficialCreateSpend()
  hostStorageSet(
    LAST_OFFICIAL_CREATE_SPEND_KEY,
    JSON.stringify({ tokens: n, at: now }),
  )
  return n
}

export function shouldSealOfficialCreateSpend(input: {
  pausedForAsk: boolean
  pendingContinue: unknown
  emptyStarter: boolean
}): boolean {
  return !input.pausedForAsk && !input.pendingContinue && !input.emptyStarter
}

export function isOfficialCreateQuota(
  settings: Pick<ApiSettings, 'aiTransport' | 'providers' | 'apiKey'>,
  prefer = prefersOfficialCloud(),
): boolean {
  return effectiveAiTransport(settings, prefer) === 'pocket_proxy'
}

export async function resolveCreateQuotaRemaining(deps?: {
  fetchAccount?: () => Promise<{ quotaRemaining?: number } | null>
  readCached?: () => { quotaRemaining?: number } | null
}): Promise<number | null> {
  const fetchAccount =
    deps?.fetchAccount ??
    (async () => {
      const { clearMePayloadMemo, fetchMe } = await import(
        '../cloud/providers/api-client.ts'
      )
      clearMePayloadMemo()
      return fetchMe()
    })
  const readCached =
    deps?.readCached ??
    (await import('../cloud/prefs.ts')).loadCachedCloudAccount
  try {
    const live = await fetchAccount()
    if (live && Number.isFinite(live.quotaRemaining)) return Number(live.quotaRemaining)
  } catch {
    /* use cache */
  }
  const cached = readCached()
  if (cached && Number.isFinite(cached.quotaRemaining)) return Number(cached.quotaRemaining)
  return null
}
