import { fetchPeerCatalog } from '../../../src/lib/replicaBridge.ts'
import { listScopeCache } from '../../../src/lib/mineBridge.ts'
import { parseEnvId, type EnvIdString } from '../../../src/lib/environment/ids.ts'
import {
  EnvironmentError,
  type EnvironmentCatalogRow,
  type ParsedEnvId,
} from '../../../src/lib/environment/types.ts'
import {
  envIdForHomeScope,
  listLocalEnvironmentCatalog,
} from '../../../src/lib/meshBridge.ts'

export { envIdForHomeScope }

export type ListEnvironmentCatalogOpts = {
  /**
   * When peer live fetch fails, fall back to scope cache for that origin.
   * Default true. Never merges cache into a successful live catalog.
   */
  allowOfflineCache?: boolean
}

/** DEV / unit / e2e: override live peer catalog by origin (normalized). */
let peerCatalogTestOverride:
  | ((bondId: string) => EnvironmentCatalogRow[] | null | undefined)
  | null = null

export function setPeerCatalogTestOverride(
  fn:
    | ((bondId: string) => EnvironmentCatalogRow[] | null | undefined)
    | null,
): void {
  peerCatalogTestOverride = fn
}

async function listPeer(
  bondId: string,
  allowOfflineCache: boolean,
): Promise<EnvironmentCatalogRow[]> {
  if (peerCatalogTestOverride) {
    const forced = peerCatalogTestOverride(bondId)
    if (forced) return forced
  }
  try {
    const live = await fetchPeerCatalog(bondId)
    return live.map((app) => ({
      packageKey: app.packageKey,
      name: app.name,
      icon: app.icon,
      peerId: bondId,
      exportable: app.exportable !== false,
      offline: false,
      ...(app.actions?.length ? { actions: app.actions } : {}),
      ...(app.ports?.length ? { ports: app.ports } : {}),
    }))
  } catch (err) {
    if (!allowOfflineCache) throw err
    const cached = listScopeCache('peer', bondId)
    if (cached.length === 0) {
      throw err instanceof EnvironmentError
        ? err
        : new EnvironmentError(
            'peer_unreachable',
            err instanceof Error ? err.message : String(err),
          )
    }
    return cached.map((c) => ({
      packageKey: c.packageKey,
      name: c.name,
      icon: c.icon,
      peerId: c.peerId,
      exportable: true,
      offline: true,
    }))
  }
}

/** Offline-only catalog for a peer origin (no live fetch). */
export function listPeerOfflineCatalog(
  bondId: string,
): EnvironmentCatalogRow[] {
  return listScopeCache('peer', bondId).map((c) => ({
    packageKey: c.packageKey,
    name: c.name,
    icon: c.icon,
    peerId: c.peerId,
    exportable: true,
    offline: true,
  }))
}

/** All cached peer rows when no device selected. */
export function listAllPeerOfflineCatalog(): EnvironmentCatalogRow[] {
  return listScopeCache('peer').map((c) => ({
    packageKey: c.packageKey,
    name: c.name,
    icon: c.icon,
    peerId: c.peerId,
    exportable: true,
    offline: true,
  }))
}

export async function listEnvironmentCatalog(
  envId: EnvIdString | ParsedEnvId,
  opts?: ListEnvironmentCatalogOpts,
): Promise<EnvironmentCatalogRow[]> {
  const parsed = typeof envId === 'string' ? parseEnvId(envId) : envId
  const allowOffline = opts?.allowOfflineCache !== false
  if (parsed.kind === 'local') return listLocalEnvironmentCatalog()
  if (parsed.kind === 'peer') {
    return listPeer(parsed.bondId, allowOffline)
  }
  // Official / mine cloud-cap live library retired — apps live on local or peer.
  throw new EnvironmentError(
    'cloud_library_retired',
    '云端活目录已停用；请用本机或已认领的随造 peer',
  )
}

