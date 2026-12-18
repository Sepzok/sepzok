import { hostStorageGet, hostStorageSet } from '../../../src/lib/hostStorage.ts'
export const PAIR_INBOX_POLL_MS = 45_000
export const PAIR_INBOX_PREFS_KEY = 'sepzok.pair.inboxWatch.v1'
export const PAIR_INBOX_PREFS_EVENT = 'pocket-pair-inbox-watch'
export const PAIR_INBOX_PUBLISHED_EVENT = 'pocket-pair-inbox-published'

export const PAIR_INBOX_INTERVALS = [30_000, 45_000, 120_000, 300_000, 900_000] as const

export type PairInboxIntervalMs = (typeof PAIR_INBOX_INTERVALS)[number]

export type PairInboxWatchPrefs = {
  enabled: boolean
  intervalMs: PairInboxIntervalMs
}

export const PAIR_INBOX_DEFAULT_PREFS: PairInboxWatchPrefs = {
  enabled: true,
  intervalMs: PAIR_INBOX_POLL_MS,
}

const INTERVAL_SET = new Set<number>(PAIR_INBOX_INTERVALS)

export function isPairInboxIntervalMs(value: unknown): value is PairInboxIntervalMs {
  return typeof value === 'number' && INTERVAL_SET.has(value)
}

export function parsePairInboxWatchPrefs(raw: unknown): PairInboxWatchPrefs {
  if (!raw || typeof raw !== 'object') return { ...PAIR_INBOX_DEFAULT_PREFS }
  const row = raw as { enabled?: unknown; intervalMs?: unknown }
  return {
    enabled: row.enabled !== false,
    intervalMs: isPairInboxIntervalMs(row.intervalMs)
      ? row.intervalMs
      : PAIR_INBOX_DEFAULT_PREFS.intervalMs,
  }
}

export function loadPairInboxWatchPrefs(): PairInboxWatchPrefs {
  try {
    if (typeof localStorage === 'undefined') return { ...PAIR_INBOX_DEFAULT_PREFS }
    const raw = hostStorageGet(PAIR_INBOX_PREFS_KEY)
    if (!raw) return { ...PAIR_INBOX_DEFAULT_PREFS }
    return parsePairInboxWatchPrefs(JSON.parse(raw))
  } catch {
    return { ...PAIR_INBOX_DEFAULT_PREFS }
  }
}

export function savePairInboxWatchPrefs(
  next: Partial<PairInboxWatchPrefs>,
): PairInboxWatchPrefs {
  const merged = parsePairInboxWatchPrefs({
    ...loadPairInboxWatchPrefs(),
    ...next,
  })
  try {
    if (typeof localStorage !== 'undefined') {
      hostStorageSet(PAIR_INBOX_PREFS_KEY, JSON.stringify(merged))
    }
  } catch {
    /* keep in-memory result */
  }
  notifyPairInboxWatchPrefsChanged()
  return merged
}

export function notifyPairInboxWatchPrefsChanged(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(PAIR_INBOX_PREFS_EVENT))
}

export function notifyPairInboxPublished(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(PAIR_INBOX_PUBLISHED_EVENT))
}

export function notifyPairInboxPublishedIfPair(kind: string): boolean {
  if (kind !== 'pair') return false
  notifyPairInboxPublished()
  return true
}

export function subscribePairInboxWatchSignals(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(PAIR_INBOX_PREFS_EVENT, listener)
  window.addEventListener(PAIR_INBOX_PUBLISHED_EVENT, listener)
  return () => {
    window.removeEventListener(PAIR_INBOX_PREFS_EVENT, listener)
    window.removeEventListener(PAIR_INBOX_PUBLISHED_EVENT, listener)
  }
}

export function pairInboxIntervalLabelKey(ms: number): string {
  switch (ms) {
    case 30_000:
      return 'settings.online.pairInbox.interval.30s'
    case 120_000:
      return 'settings.online.pairInbox.interval.2m'
    case 300_000:
      return 'settings.online.pairInbox.interval.5m'
    case 900_000:
      return 'settings.online.pairInbox.interval.15m'
    default:
      return 'settings.online.pairInbox.interval.45s'
  }
}
