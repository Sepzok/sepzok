import { onBillingReturn } from '../billing/billingReturn.ts'
import { CREATE_ROUND_RISK_TOKENS } from '../studio/createRoundRiskTokens.ts'
import { readLastOfficialCreateSpend } from '../studio/createQuotaRisk.ts'
import { canUseOnDeviceLlm } from '../llm/ondevice/infer.ts'
import { loadOnDeviceLlmPrefs } from '../llm/ondevice/prefs.ts'
import { getCloudSessionToken, loadCachedCloudAccount } from './prefs.ts'

/** Same contract as voiceChat/route.ts `isOnDeviceChatReady` (import avoided to break cycles). */
function isOnDeviceChatReadyForGate(): boolean {
  const prefs = loadOnDeviceLlmPrefs()
  const id = prefs.activeModelId.trim()
  if (!id || !prefs.installedModelIds.includes(id)) return false
  return canUseOnDeviceLlm()
}

export type PointsGateState =
  | 'loggedOut'
  | 'exhausted'
  | 'low'
  | 'ok'
  | 'unknown'

export type PointsGateAction =
  | 'login'
  | 'getPoints'
  | 'downloadLocalModel'
  | 'none'

export type PointsGateSnapshot = {
  state: PointsGateState
  remaining: number | null
  lastSpend: number | null
  action: PointsGateAction
  localReady: boolean
}

export const POINTS_LOW_THRESHOLD = CREATE_ROUND_RISK_TOKENS

const listeners = new Set<() => void>()
let billingHooked = false

const snapshotCache: {
  create?: PointsGateSnapshot
  chat?: PointsGateSnapshot
} = {}

function snapshotsEqual(
  a: PointsGateSnapshot,
  b: PointsGateSnapshot,
): boolean {
  return (
    a.state === b.state &&
    a.remaining === b.remaining &&
    a.lastSpend === b.lastSpend &&
    a.action === b.action &&
    a.localReady === b.localReady
  )
}

function pickLoggedOutAction(
  localReady: boolean,
  offerLocalDownload: boolean,
): PointsGateAction {
  if (localReady) return 'none'
  // 「下载本机模型」只服务本机 LLM；境内等关掉 ondevice.llm 的渠道不得出现该动作。
  if (offerLocalDownload) return 'downloadLocalModel'
  return 'login'
}

export function derivePointsGate(input: {
  loggedIn: boolean
  remaining: number | null
  lastSpend: number | null
  localReady: boolean
  surface: 'create' | 'chat'
  /** When omitted, follows canUseOnDeviceLlm() (channel + host). */
  offerLocalDownload?: boolean
}): PointsGateSnapshot {
  const lastSpend = input.lastSpend
  const localReady = input.localReady
  const offerLocalDownload =
    input.offerLocalDownload ?? canUseOnDeviceLlm()

  if (!input.loggedIn) {
    const state: PointsGateState = 'loggedOut'
    return {
      state,
      remaining: null,
      lastSpend,
      action: pickLoggedOutAction(localReady, offerLocalDownload),
      localReady,
    }
  }

  const remaining = input.remaining
  if (remaining === null) {
    return {
      state: 'unknown',
      remaining: null,
      lastSpend,
      action: 'none',
      localReady,
    }
  }

  if (remaining <= 0) {
    return {
      state: 'exhausted',
      remaining,
      lastSpend,
      action: 'getPoints',
      localReady,
    }
  }

  if (
    input.surface === 'create' &&
    remaining > 0 &&
    remaining < POINTS_LOW_THRESHOLD
  ) {
    return {
      state: 'low',
      remaining,
      lastSpend,
      action: 'getPoints',
      localReady,
    }
  }

  return {
    state: 'ok',
    remaining,
    lastSpend,
    action: 'none',
    localReady,
  }
}

function readRemaining(): number | null {
  const cached = loadCachedCloudAccount()
  if (!cached) return null
  const n = Number(cached.quotaRemaining)
  return Number.isFinite(n) ? n : null
}

export function readPointsGate(surface: 'create' | 'chat'): PointsGateSnapshot {
  const loggedIn = Boolean(getCloudSessionToken())
  const next = derivePointsGate({
    loggedIn,
    remaining: loggedIn ? readRemaining() : null,
    lastSpend: readLastOfficialCreateSpend(),
    localReady: isOnDeviceChatReadyForGate(),
    surface,
  })
  const prev = snapshotCache[surface]
  if (prev && snapshotsEqual(prev, next)) return prev
  snapshotCache[surface] = next
  return next
}

export function notifyPointsGate(): void {
  for (const listener of listeners) listener()
}

export function subscribePointsGate(listener: () => void): () => void {
  if (!billingHooked && typeof window !== 'undefined') {
    billingHooked = true
    onBillingReturn(() => {
      void refreshPointsGate()
    })
  }
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export async function refreshPointsGate(): Promise<void> {
  try {
    const { clearMePayloadMemo, fetchMe } = await import(
      './providers/api-client.ts'
    )
    clearMePayloadMemo()
    await fetchMe()
  } catch {
    /* leave cache untouched */
  }
  notifyPointsGate()
}