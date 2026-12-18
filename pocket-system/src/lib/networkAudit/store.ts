import {
  clearNativeNetworkAudit,
  readNativeNetworkAuditTail,
  syncNetworkBlockedToNative,
} from './native.ts'
import {
  NETWORK_AUDIT_MAX_ENTRIES,
  NETWORK_AUDIT_STORAGE_KEY,
  type NetworkAuditEntry,
  type NetworkAuditOutcome,
  type NetworkAuditSource,
} from './types.ts'
import { sanitizeNetworkUrl } from './policy.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'

type Persist = {
  blocked: boolean
  entries: NetworkAuditEntry[]
}

const listeners = new Set<() => void>()
let seq = 0
let cached: Persist | null = null
let persistTimer: ReturnType<typeof setTimeout> | null = null
let visibilityFlushBound = false

/** Burst writes (boot / resume) stay in memory; disk flush is coalesced. */
export const NETWORK_AUDIT_PERSIST_DEBOUNCE_MS = 400

function emptyPersist(): Persist {
  return { blocked: false, entries: [] }
}

function readPersistFromStorage(): Persist {
  try {
    const raw = hostStorageGet(NETWORK_AUDIT_STORAGE_KEY)
    if (!raw) return emptyPersist()
    const parsed = JSON.parse(raw) as Persist
    if (!parsed || typeof parsed !== 'object') return emptyPersist()
    return {
      blocked: parsed.blocked === true,
      entries: Array.isArray(parsed.entries) ? parsed.entries.filter(isEntry) : [],
    }
  } catch {
    return emptyPersist()
  }
}

function writePersistToStorage(next: Persist): void {
  try {
    hostStorageSet(NETWORK_AUDIT_STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* quota / private mode */
  }
}

function notify(): void {
  for (const fn of listeners) fn()
}

function ensureCache(): Persist {
  if (!cached) cached = readPersistFromStorage()
  bindVisibilityFlush()
  return cached
}

function schedulePersist(): void {
  if (persistTimer != null) return
  persistTimer = setTimeout(() => {
    persistTimer = null
    flushNetworkAuditPersist()
  }, NETWORK_AUDIT_PERSIST_DEBOUNCE_MS)
}

function bindVisibilityFlush(): void {
  if (visibilityFlushBound) return
  if (typeof document === 'undefined') return
  visibilityFlushBound = true
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushNetworkAuditPersist()
  })
}

/** Flush the in-memory ring to localStorage. Policy changes already write immediately. */
export function flushNetworkAuditPersist(): void {
  if (persistTimer != null) {
    clearTimeout(persistTimer)
    persistTimer = null
  }
  if (!cached) return
  writePersistToStorage(cached)
}

/** @internal test helper */
export function resetNetworkAuditStoreForTests(): void {
  if (persistTimer != null) {
    clearTimeout(persistTimer)
    persistTimer = null
  }
  cached = null
}

function isEntry(value: unknown): value is NetworkAuditEntry {
  if (!value || typeof value !== 'object') return false
  const row = value as NetworkAuditEntry
  return (
    typeof row.id === 'string' &&
    typeof row.ts === 'number' &&
    typeof row.method === 'string' &&
    typeof row.url === 'string' &&
    (row.source === 'host' || row.source === 'app' || row.source === 'native') &&
    (row.outcome === 'ok' || row.outcome === 'blocked' || row.outcome === 'error')
  )
}

export function isNetworkBlocked(): boolean {
  return ensureCache().blocked
}

export function setNetworkBlocked(blocked: boolean): void {
  const cur = ensureCache()
  if (cur.blocked === blocked) {
    syncNetworkBlockedToNative(blocked)
    return
  }
  cached = { ...cur, blocked }
  flushNetworkAuditPersist()
  notify()
  syncNetworkBlockedToNative(blocked)
  broadcastNetworkAuditPolicy(blocked)
}

export function listNetworkAuditEntries(): NetworkAuditEntry[] {
  const local = ensureCache().entries
  const native = readNativeNetworkAuditTail()
  const byId = new Map<string, NetworkAuditEntry>()
  for (const row of [...native, ...local]) {
    byId.set(row.id, row)
  }
  return [...byId.values()].sort((a, b) => b.ts - a.ts)
}

export function recordNetworkAudit(
  partial: Omit<NetworkAuditEntry, 'id' | 'ts' | 'url'> & {
    url: string
    ts?: number
    id?: string
  },
): NetworkAuditEntry {
  const entry: NetworkAuditEntry = {
    id: partial.id || `js-${Date.now()}-${++seq}`,
    ts: partial.ts ?? Date.now(),
    method: String(partial.method || 'GET').toUpperCase(),
    url: sanitizeNetworkUrl(partial.url),
    source: partial.source,
    outcome: partial.outcome,
  }
  if (partial.appId) entry.appId = partial.appId
  if (typeof partial.status === 'number') entry.status = partial.status
  if (partial.error) entry.error = String(partial.error).slice(0, 300)
  if (partial.kind) entry.kind = partial.kind
  const cur = ensureCache()
  cached = {
    ...cur,
    entries: [entry, ...cur.entries].slice(0, NETWORK_AUDIT_MAX_ENTRIES),
  }
  schedulePersist()
  notify()
  return entry
}

export function clearNetworkAudit(): void {
  const cur = ensureCache()
  cached = { ...cur, entries: [] }
  flushNetworkAuditPersist()
  notify()
  clearNativeNetworkAudit()
}

export function subscribeNetworkAudit(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function ingestAppNetworkAudit(data: unknown): void {
  if (!data || typeof data !== 'object') return
  const row = data as {
    method?: unknown
    url?: unknown
    outcome?: unknown
    status?: unknown
    error?: unknown
    kind?: unknown
    appId?: unknown
    ts?: unknown
  }
  if (typeof row.url !== 'string' || !row.url) return
  const outcome: NetworkAuditOutcome =
    row.outcome === 'blocked' || row.outcome === 'error' ? row.outcome : 'ok'
  const source: NetworkAuditSource = 'app'
  recordNetworkAudit({
    method: typeof row.method === 'string' ? row.method : 'GET',
    url: row.url.slice(0, 2000),
    source,
    outcome,
    appId: typeof row.appId === 'string' && row.appId ? row.appId : undefined,
    status: typeof row.status === 'number' ? row.status : undefined,
    error: typeof row.error === 'string' ? row.error : undefined,
    kind:
      row.kind === 'fetch' ||
      row.kind === 'xhr' ||
      row.kind === 'ws' ||
      row.kind === 'eventsource' ||
      row.kind === 'beacon' ||
      row.kind === 'resource' ||
      row.kind === 'http'
        ? row.kind
        : 'fetch',
    ts: typeof row.ts === 'number' ? row.ts : undefined,
  })
}

export function broadcastNetworkAuditPolicy(blocked: boolean): void {
  if (typeof document === 'undefined') return
  const payload = { source: 'sepzap-network-audit', type: 'policy', blocked }
  const frames = document.querySelectorAll('iframe')
  for (let i = 0; i < frames.length; i += 1) {
    try {
      frames[i]?.contentWindow?.postMessage(payload, '*')
    } catch {
      /* ignore */
    }
  }
}
