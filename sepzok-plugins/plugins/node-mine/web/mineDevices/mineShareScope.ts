/**
 * Mine share scope: which mine peers may receive an app via mine sync.
 * Default is all mine nodes; users may pick a subset or this-device-only.
 */

import { hostStorageGet, hostStorageSet } from '../../../../src/lib/hostStorage.ts'
import {
  grantLinkedStorage,
  isOpenAppReplicaAvailable,
  setMineSpaceAppNative,
} from '../../../../src/lib/replicaBridge.ts'
import { MINE_SHARE_SCOPE_KEY, MINE_SPACE_APPS_KEY } from '../../../../src/lib/mineBridge.ts'
export { MINE_SHARE_SCOPE_KEY, MINE_SPACE_APPS_KEY }
import type { MineShareScope } from '../../../../src/lib/mineBridge.ts'
export type { MineShareMode, MineShareScope } from '../../../../src/lib/mineBridge.ts'

/** Legacy opt-in list (empty = nothing shared). Migrated once into MINE_SHARE_SCOPE_KEY. */





type MineShareScopeStore = {
  scopes: Record<string, MineShareScope>
  /**
   * True after migrating a non-empty legacy opt-in list.
   * Packages without an explicit new-scope entry then default to `none`
   * (preserve prior privacy for apps that were never opted in).
   */
  legacyOptIn?: boolean
}

function emptyStore(): MineShareScopeStore {
  return { scopes: {} }
}

function normalizePeerIds(ids: string[] | undefined): string[] {
  if (!ids || ids.length === 0) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const raw of ids) {
    const id = String(raw || '').trim()
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

function normalizeScope(raw: unknown): MineShareScope | null {
  if (!raw || typeof raw !== 'object') return null
  const mode = (raw as { mode?: unknown }).mode
  if (mode !== 'all' && mode !== 'none' && mode !== 'peers') return null
  const peerIds = normalizePeerIds(
    (raw as { peerIds?: unknown }).peerIds as string[] | undefined,
  )
  if (mode === 'peers') {
    return { mode: 'peers', peerIds }
  }
  return { mode }
}

function loadStoreRaw(): MineShareScopeStore {
  try {
    const raw = hostStorageGet(MINE_SHARE_SCOPE_KEY)
    if (!raw) return emptyStore()
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return emptyStore()
    const scopesIn = (parsed as { scopes?: unknown }).scopes
    const scopes: Record<string, MineShareScope> = {}
    if (scopesIn && typeof scopesIn === 'object') {
      for (const [k, v] of Object.entries(scopesIn as Record<string, unknown>)) {
        const key = k.trim()
        if (!key) continue
        const scope = normalizeScope(v)
        if (scope) scopes[key] = scope
      }
    }
    const legacyOptIn = (parsed as { legacyOptIn?: unknown }).legacyOptIn === true
    return { scopes, legacyOptIn: legacyOptIn || undefined }
  } catch {
    return emptyStore()
  }
}

function saveStore(store: MineShareScopeStore): void {
  try {
    const body: MineShareScopeStore = {
      scopes: store.scopes,
      ...(store.legacyOptIn ? { legacyOptIn: true } : {}),
    }
    hostStorageSet(MINE_SHARE_SCOPE_KEY, JSON.stringify(body))
  } catch {
    /* ignore */
  }
}

function loadLegacyOptInIds(): string[] {
  try {
    const raw = hostStorageGet(MINE_SPACE_APPS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .map((x) => x.trim())
  } catch {
    return []
  }
}

let migrated = false

/** One-shot: fold legacy sepzok.mineSpaceApps.v1 into share-scope store. */
export function ensureMineShareScopeMigrated(): void {
  if (migrated) return
  migrated = true
  try {
    if (hostStorageGet(MINE_SHARE_SCOPE_KEY)) return
  } catch {
    /* continue */
  }
  const legacy = loadLegacyOptInIds()
  if (legacy.length === 0) {
    // No legacy list (or empty): everyone stays on default `all`.
    saveStore(emptyStore())
    return
  }
  const scopes: Record<string, MineShareScope> = {}
  for (const id of legacy) {
    scopes[id] = { mode: 'all' }
  }
  saveStore({ scopes, legacyOptIn: true })
}

function store(): MineShareScopeStore {
  ensureMineShareScopeMigrated()
  return loadStoreRaw()
}

/** Resolved scope for a package (applies default / legacy rules). */
export function getMineShareScope(packageKeyOrAppId: string): MineShareScope {
  const id = packageKeyOrAppId.trim()
  if (!id) return { mode: 'none' }
  const s = store()
  const explicit = s.scopes[id]
  if (explicit) return explicit
  if (s.legacyOptIn) return { mode: 'none' }
  return { mode: 'all' }
}

export function setMineShareScope(
  packageKeyOrAppId: string,
  scope: MineShareScope,
): void {
  const id = packageKeyOrAppId.trim()
  if (!id) return
  const normalized = normalizeScope(scope)
  if (!normalized) return
  const s = store()
  if (normalized.mode === 'peers' && normalized.peerIds?.length === 0) {
    s.scopes[id] = { mode: 'none' }
  } else if (
    normalized.mode === 'peers' &&
    (normalized.peerIds?.length ?? 0) > 0
  ) {
    s.scopes[id] = {
      mode: 'peers',
      peerIds: normalizePeerIds(normalized.peerIds),
    }
  } else {
    s.scopes[id] = { mode: normalized.mode }
  }
  saveStore(s)
  syncNativeMineSpace(id, s.scopes[id]!.mode !== 'none')
}

/**
 * Same key the home share picker uses (`packageKey || id`).
 * Sync / native allowlists must resolve the same way or default-all apps never export.
 */
export function mineAppPackageKey(app: {
  id?: string
  packageKey?: string
}): string {
  const pk = String(app.packageKey || '').trim()
  if (pk) return pk
  return String(app.id || '').trim()
}

/** True when this package may leave the device for at least one mine peer. */
export function mayExportAppRecords(packageKeyOrAppId: string): boolean {
  return getMineShareScope(packageKeyOrAppId).mode !== 'none'
}

/** True when this package may sync to the given mine peer deviceId. */
export function mayExportAppToMinePeer(
  packageKeyOrAppId: string,
  peerDeviceId: string,
): boolean {
  const peer = peerDeviceId.trim()
  if (!peer) return false
  const scope = getMineShareScope(packageKeyOrAppId)
  if (scope.mode === 'none') return false
  if (scope.mode === 'all') return true
  return (scope.peerIds ?? []).includes(peer)
}

export function isAppSharedWithMinePeer(
  packageKeyOrAppId: string,
  peerDeviceId: string,
): boolean {
  return mayExportAppToMinePeer(packageKeyOrAppId, peerDeviceId)
}

/** Keep native mine_packages in lockstep for mayExport (any peer). */
function syncNativeMineSpace(id: string, inMine: boolean): void {
  void (async () => {
    if (!isOpenAppReplicaAvailable()) return
    await setMineSpaceAppNative(id, inMine)
    if (inMine) {
      try {
        await grantLinkedStorage(id)
      } catch {
        /* grant may fail off-device */
      }
    }
  })().catch(() => {
    /* web without replica */
  })
}

/** @deprecated Prefer getMineShareScope / mayExportAppRecords. Opt-in name: any share. */
export function isAppInMineSpace(packageKeyOrAppId: string): boolean {
  return mayExportAppRecords(packageKeyOrAppId)
}

/** Set share scope to all mine nodes. */
export function placeAppInMineSpace(packageKeyOrAppId: string): void {
  setMineShareScope(packageKeyOrAppId, { mode: 'all' })
}

/** Set share scope to this device only. */
export function removeAppFromMineSpace(packageKeyOrAppId: string): void {
  setMineShareScope(packageKeyOrAppId, { mode: 'none' })
}

/**
 * Packages with an explicit non-none scope entry.
 * Default-all packages are not listed — callers that sync must scan apps + mayExport*.
 */
export function listMineSpaceAppIds(): string[] {
  const s = store()
  return Object.entries(s.scopes)
    .filter(([, scope]) => scope.mode !== 'none')
    .map(([id]) => id)
}

/** Test helper: reset migration latch (unit tests only). */
export function resetMineShareScopeMigrationForTests(): void {
  migrated = false
}
