import type { ScopeCacheScope } from '../../../../src/lib/mineBridge.ts'
import { hostStorageGet, hostStorageSet } from '../../../../src/lib/hostStorage.ts'

/** Remember open mode after the user picks 程序+自己数据 / 程序+对方数据. */
export const PEER_OPEN_PREFS_KEY = 'sepzok.peerOpenPrefs.v1'

/** own_data → install to local; peer_data → stay in linked/cloud scope cache. */
export type PeerOpenMode = 'own_data' | 'peer_data'

export type PeerOpenPref = {
  mode: PeerOpenMode
}

export type PeerOpenScope = ScopeCacheScope

export type PeerAffinity = 'none' | 'frequent'

export function peerOpenPrefKey(
  scope: PeerOpenScope,
  id: string,
  packageKey: string,
): string {
  const a = scope.trim()
  const b = id.trim().replace(/\/+$/, '')
  const c = packageKey.trim()
  return `${a}|${b}|${c}`
}

function normalizePref(row: Record<string, unknown>): PeerOpenPref | null {
  if (row.mode === 'own_data' || row.mode === 'peer_data') {
    return { mode: row.mode }
  }
  // Legacy boolean: includeLinkedStorage true → peer data; false → own data.
  if (typeof row.includeLinkedStorage === 'boolean') {
    return {
      mode: row.includeLinkedStorage ? 'peer_data' : 'own_data',
    }
  }
  return null
}

export function loadPeerOpenPrefs(): Record<string, PeerOpenPref> {
  try {
    const raw = hostStorageGet(PEER_OPEN_PREFS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    const out: Record<string, PeerOpenPref> = {}
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (!k || !v || typeof v !== 'object') continue
      const pref = normalizePref(v as Record<string, unknown>)
      if (pref) out[k] = pref
    }
    return out
  } catch {
    return {}
  }
}

export function getPeerOpenPref(
  scope: PeerOpenScope,
  id: string,
  packageKey: string,
): PeerOpenPref | null {
  const key = peerOpenPrefKey(scope, id, packageKey)
  return loadPeerOpenPrefs()[key] ?? null
}

export function setPeerOpenPref(
  scope: PeerOpenScope,
  id: string,
  packageKey: string,
  pref: PeerOpenPref,
): void {
  const key = peerOpenPrefKey(scope, id, packageKey)
  const all = loadPeerOpenPrefs()
  all[key] = { mode: pref.mode }
  try {
    hostStorageSet(PEER_OPEN_PREFS_KEY, JSON.stringify(all))
  } catch {
    /* ignore */
  }
}

/**
 * How to open a peer/cloud app.
 * Product default: always remote_use (peer_data). Dual open-tier pick removed;
 * 「拷到这台」is promote — not an open-mode choice.
 */
export function resolvePeerOpenAction(_opts: {
  affinity: PeerAffinity
  pref: PeerOpenPref | null
}): { kind: 'direct'; mode: PeerOpenMode } {
  void _opts
  return { kind: 'direct', mode: 'peer_data' }
}
