import { installOrUpdateFromPackage } from '../../../../src/lib/appsDedupe.ts'
import { replaceAppStorage } from '../../../../src/lib/db.ts'
import type { PocketApp, PocketPackage } from '../../../../src/types.ts'
import { getScopeCache } from './store.ts'
import type { ScopeCacheIo, ScopeCacheScope } from './types.ts'
import type { PromoteScopeCacheDeps } from '../../../../src/lib/mineBridge.ts'
export type { PromoteScopeCacheDeps } from '../../../../src/lib/mineBridge.ts'



/**
 * Copy a scope-cache follow copy into This-device apps (own data).
 * Does not remove the cache entry — Linked/Cloud grid can still follow peer.
 */
export async function promoteScopeCacheToLocal(
  opts: {
    scope: ScopeCacheScope
    peerId: string
    packageKey: string
    /** Cloud rows: which capability provider owns this follow copy. */
    providerId?: string
  },
  deps: PromoteScopeCacheDeps = {},
  io: ScopeCacheIo = {},
): Promise<PocketApp> {
  const entry = getScopeCache(opts.scope, opts.peerId, opts.packageKey, io, {
    providerId: opts.providerId,
  })
  if (!entry) {
    throw new Error('scope_cache_missing')
  }
  const pkg: PocketPackage = {
    format: 'sepzok-app',
    version: 1,
    exportedAt: new Date().toISOString(),
    app: {
      name: entry.name,
      description: entry.description,
      files: entry.files,
      entry: entry.entry,
      messages: [],
      role: 'app',
      packageKey: entry.packageKey,
      packageVersion: entry.packageVersion,
      icon: entry.icon,
    },
  }
  const install = deps.installOrUpdateFromPackage ?? installOrUpdateFromPackage
  const { app } = await install(pkg, { replaceExisting: false })
  if (!app?.id) {
    throw new Error('promote_install_failed')
  }
  const loadBag = deps.loadStorageBag
  if (loadBag) {
    const bag = await loadBag(entry.appId)
    if (bag && Object.keys(bag).length) {
      const replace = deps.replaceAppStorage ?? replaceAppStorage
      await replace(app.id, bag)
    }
  }
  return app
}
