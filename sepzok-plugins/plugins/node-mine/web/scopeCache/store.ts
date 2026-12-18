import { hostStorageGet, hostStorageSet, hostStorageRemove } from '../../../../src/lib/hostStorage.ts'
import {
  normalizePeerId,
  scopeCacheAppId,
  scopeCacheKey,
} from './ids.ts'
import type { ScopeCacheEntry, ScopeCacheIo, ScopeCacheScope } from './types.ts'
import type { GetScopeCacheOpts } from '../../../../src/lib/mineBridge.ts'
export type { GetScopeCacheOpts } from '../../../../src/lib/mineBridge.ts'

const INDEX_KEY = 'sepzok.scopeCache.index.v1'
const ENTRY_PREFIX = 'sepzok.scopeCache.v1.'

function ioGet(io: ScopeCacheIo, key: string): string | null {
  return (io.get ?? hostStorageGet)(key)
}

function ioSet(io: ScopeCacheIo, key: string, value: string): void {
  ;(io.set ?? hostStorageSet)(key, value)
}

function ioRemove(io: ScopeCacheIo, key: string): void {
  if (io.remove) {
    io.remove(key)
    return
  }
  try {
    hostStorageRemove(key)
  } catch {
    /* ignore */
  }
}

function entryStorageKey(logicalKey: string): string {
  return `${ENTRY_PREFIX}${logicalKey}`
}

function loadIndex(io: ScopeCacheIo): string[] {
  try {
    const raw = ioGet(io, INDEX_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((k): k is string => typeof k === 'string' && k.length > 0)
  } catch {
    return []
  }
}

function saveIndex(keys: string[], io: ScopeCacheIo): void {
  const unique = [...new Set(keys)]
  ioSet(io, INDEX_KEY, JSON.stringify(unique))
}

function readEntry(
  logical: string,
  packageKey: string,
  scope: ScopeCacheScope,
  io: ScopeCacheIo,
): ScopeCacheEntry | null {
  const raw = ioGet(io, entryStorageKey(logical))
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as ScopeCacheEntry
    if (!parsed || parsed.packageKey !== packageKey.trim()) return null
    if (parsed.scope !== scope) return null
    return parsed
  } catch {
    return null
  }
}



export function getScopeCache(
  scope: ScopeCacheScope,
  peerId: string,
  packageKey: string,
  io: ScopeCacheIo = {},
  opts?: GetScopeCacheOpts,
): ScopeCacheEntry | null {
  const provider = String(opts?.providerId || '').trim() || undefined
  if (scope === 'cloud' && provider) {
    const keyed = readEntry(
      scopeCacheKey(scope, peerId, packageKey, provider),
      packageKey,
      scope,
      io,
    )
    if (keyed) return keyed
    // Legacy rows: cloud|appId|pk without provider segment.
    const legacy = readEntry(
      scopeCacheKey(scope, peerId, packageKey),
      packageKey,
      scope,
      io,
    )
    if (
      legacy &&
      (!legacy.providerId || legacy.providerId === provider)
    ) {
      return legacy
    }
    return null
  }
  return readEntry(
    scopeCacheKey(scope, peerId, packageKey, provider),
    packageKey,
    scope,
    io,
  )
}

export function getScopeCacheByAppId(
  appId: string,
  io: ScopeCacheIo = {},
): ScopeCacheEntry | null {
  const index = loadIndex(io)
  for (const logical of index) {
    const raw = ioGet(io, entryStorageKey(logical))
    if (!raw) continue
    try {
      const parsed = JSON.parse(raw) as ScopeCacheEntry
      if (parsed?.appId === appId) return parsed
    } catch {
      /* skip */
    }
  }
  return null
}

export function listScopeCache(
  scope?: ScopeCacheScope,
  peerId?: string,
  io: ScopeCacheIo = {},
): ScopeCacheEntry[] {
  const wantPeer = peerId != null ? normalizePeerId(peerId) : null
  const out: ScopeCacheEntry[] = []
  for (const logical of loadIndex(io)) {
    const raw = ioGet(io, entryStorageKey(logical))
    if (!raw) continue
    try {
      const parsed = JSON.parse(raw) as ScopeCacheEntry
      if (!parsed?.packageKey || !parsed.appId) continue
      if (scope && parsed.scope !== scope) continue
      if (wantPeer != null && normalizePeerId(parsed.peerId) !== wantPeer) {
        continue
      }
      out.push(parsed)
    } catch {
      /* skip */
    }
  }
  out.sort((a, b) => b.updatedAt - a.updatedAt)
  return out
}

export function putScopeCache(
  entry: Omit<ScopeCacheEntry, 'appId' | 'createdAt' | 'updatedAt'> & {
    appId?: string
    createdAt?: number
    updatedAt?: number
  },
  io: ScopeCacheIo = {},
): ScopeCacheEntry {
  const peerId = normalizePeerId(entry.peerId)
  const packageKey = entry.packageKey.trim()
  const providerId =
    entry.scope === 'cloud'
      ? String(entry.providerId || '').trim() || undefined
      : undefined
  const logical = scopeCacheKey(entry.scope, peerId, packageKey, providerId)
  const prev = getScopeCache(entry.scope, peerId, packageKey, io, {
    providerId,
  })
  const now = Date.now()
  const full: ScopeCacheEntry = {
    scope: entry.scope,
    peerId,
    packageKey,
    ...(providerId ? { providerId } : {}),
    appId:
      entry.appId ||
      prev?.appId ||
      scopeCacheAppId(entry.scope, peerId, packageKey, providerId),
    name: entry.name,
    description: entry.description || '',
    entry: entry.entry || 'index.html',
    files: entry.files || {},
    packageVersion: entry.packageVersion || '1.0.0',
    icon: entry.icon,
    contentDigest: entry.contentDigest,
    syncedStorageDigest: entry.syncedStorageDigest,
    createdAt: entry.createdAt ?? prev?.createdAt ?? now,
    updatedAt: entry.updatedAt ?? now,
  }
  ioSet(io, entryStorageKey(logical), JSON.stringify(full))
  const index = loadIndex(io)
  if (!index.includes(logical)) {
    index.push(logical)
  }
  // Drop legacy cloud|appId|pk when writing a provider-scoped row.
  if (entry.scope === 'cloud' && providerId) {
    const legacyLogical = scopeCacheKey(entry.scope, peerId, packageKey)
    if (legacyLogical !== logical) {
      ioRemove(io, entryStorageKey(legacyLogical))
      const withoutLegacy = index.filter((k) => k !== legacyLogical)
      withoutLegacy.push(logical)
      saveIndex(withoutLegacy, io)
      return full
    }
  }
  saveIndex(index, io)
  return full
}

export function removeScopeCache(
  scope: ScopeCacheScope,
  peerId: string,
  packageKey: string,
  io: ScopeCacheIo = {},
  opts?: GetScopeCacheOpts,
): void {
  const provider = String(opts?.providerId || '').trim() || undefined
  const logical = scopeCacheKey(scope, peerId, packageKey, provider)
  ioRemove(io, entryStorageKey(logical))
  let next = loadIndex(io).filter((k) => k !== logical)
  if (scope === 'cloud' && provider) {
    const legacyLogical = scopeCacheKey(scope, peerId, packageKey)
    ioRemove(io, entryStorageKey(legacyLogical))
    next = next.filter((k) => k !== legacyLogical)
  }
  saveIndex(next, io)
}

export function clearDirtyAfterSync(
  scope: ScopeCacheScope,
  peerId: string,
  packageKey: string,
  syncedStorageDigest: string,
  contentDigest: string,
  io: ScopeCacheIo = {},
  opts?: GetScopeCacheOpts,
): ScopeCacheEntry | null {
  const prev = getScopeCache(scope, peerId, packageKey, io, opts)
  if (!prev) return null
  return putScopeCache(
    {
      ...prev,
      syncedStorageDigest,
      contentDigest,
      updatedAt: Date.now(),
    },
    io,
  )
}
