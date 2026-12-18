import type { PointsGateSnapshot } from './pointsGate.ts'

export const POINTS_GATE_NOTICE_DISMISS_KEY = 'sepzok.pointsGateNotice.dismissed.v1'

const listeners = new Set<() => void>()

let dismissedKey: string | null = null
let loaded = false

function loadDismissedKeyFromSession(): void {
  if (loaded) return
  loaded = true
  try {
    if (typeof sessionStorage === 'undefined') return
    const raw = sessionStorage.getItem(POINTS_GATE_NOTICE_DISMISS_KEY)
    dismissedKey = raw && raw.length > 0 ? raw : null
  } catch {
    dismissedKey = null
  }
}

function notifyDismissListeners(): void {
  for (const listener of listeners) listener()
}

/** Stable identity for a gate snapshot; changes when the banner meaning changes. */
export function pointsGateNoticeDismissKey(
  snapshot: PointsGateSnapshot,
): string {
  return [
    snapshot.state,
    String(snapshot.remaining),
    String(snapshot.lastSpend),
    snapshot.action,
    snapshot.localReady ? '1' : '0',
  ].join('\u0001')
}

export function subscribePointsGateNoticeDismiss(
  onStoreChange: () => void,
): () => void {
  listeners.add(onStoreChange)
  return () => {
    listeners.delete(onStoreChange)
  }
}

export function readPointsGateNoticeDismissSnapshot(): string | null {
  loadDismissedKeyFromSession()
  return dismissedKey
}

export function isPointsGateNoticeDismissed(
  snapshot: PointsGateSnapshot,
): boolean {
  loadDismissedKeyFromSession()
  if (dismissedKey === null) return false
  return dismissedKey === pointsGateNoticeDismissKey(snapshot)
}

export function dismissPointsGateNotice(snapshot: PointsGateSnapshot): void {
  const key = pointsGateNoticeDismissKey(snapshot)
  dismissedKey = key
  loaded = true
  try {
    sessionStorage?.setItem(POINTS_GATE_NOTICE_DISMISS_KEY, key)
  } catch {
    /* ignore quota / privacy mode */
  }
  notifyDismissListeners()
}

export function resetPointsGateNoticeDismissForTests(): void {
  dismissedKey = null
  loaded = true
  try {
    sessionStorage?.removeItem(POINTS_GATE_NOTICE_DISMISS_KEY)
  } catch {
    /* ignore */
  }
  notifyDismissListeners()
}