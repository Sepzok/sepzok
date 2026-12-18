/**
 * Peer/cloud "follow" path: write scope cache only — never listApps.
 */
import { parsePackage } from '../../../../src/lib/exportImport.ts'
import { contentDigest } from '../../../../src/lib/openApp/edition/digest.ts'
import { parseInstallableLightAppPackage } from '../../../../src/lib/openApp/parse.ts'
import { applyRecordsToAppStorage } from '../../../../src/lib/replicaBridge.ts'
import { storageBagDigest } from './digest.ts'
import { putScopeCache } from './store.ts'
import { pocketAppFromScopeCache } from './appFromCache.ts'
import type { ScopeCacheIo, ScopeCacheScope } from './types.ts'
import type { CachePeerAppResult } from '../../../../src/lib/mineBridge.ts'
export type { CachePeerAppResult } from '../../../../src/lib/mineBridge.ts'



function extractLinkedStorageBag(
  packJson: string,
  packageKey: string,
): Record<string, string> {
  try {
    const parsed = JSON.parse(packJson) as {
      storage?: Array<{
        package_key: string
        key: string
        value: string
        updated_at: string
        deleted_at: string | null
        sync?: string
      }>
    }
    const linked = (parsed.storage || []).filter(
      (r) => r.sync === 'linked' || r.sync === 'cloud',
    )
    if (!linked.length) return {}
    return applyRecordsToAppStorage(
      linked.map((r) => ({
        package_key: r.package_key,
        key: r.key,
        value: r.value,
        updated_at: r.updated_at,
        deleted_at: r.deleted_at,
        sync: (r.sync === 'cloud' ? 'cloud' : 'linked') as 'linked' | 'cloud',
      })),
      packageKey,
    )
  } catch {
    return {}
  }
}

/** Parse pack JSON and upsert scope cache (feature + optional peer storage). */
export function cachePeerAppFromPackJson(
  opts: {
    scope: ScopeCacheScope
    peerId: string
    packJson: string
    packageKey: string
    includePeerStorage: boolean
  },
  io: ScopeCacheIo = {},
): CachePeerAppResult {
  const packJson = opts.packJson.trim()
  if (!packJson) {
    throw new Error('empty_pack')
  }
  const pkg = parseInstallableLightAppPackage(packJson, parsePackage)
  const packageKey =
    (pkg.app.packageKey || opts.packageKey || '').trim() || opts.packageKey
  const files = pkg.app.files || {}
  const digest = contentDigest(files)
  const storageBag = opts.includePeerStorage
    ? extractLinkedStorageBag(packJson, packageKey)
    : {}
  const entry = putScopeCache(
    {
      scope: opts.scope,
      peerId: opts.peerId,
      packageKey,
      name: pkg.app.name || packageKey,
      description: pkg.app.description || '',
      entry: pkg.app.entry || 'index.html',
      files,
      packageVersion: pkg.app.packageVersion || '1.0.0',
      icon: pkg.app.icon,
      contentDigest: digest,
      syncedStorageDigest: storageBagDigest(storageBag),
    },
    io,
  )
  return {
    entry,
    app: pocketAppFromScopeCache(entry),
    storageBag,
  }
}
