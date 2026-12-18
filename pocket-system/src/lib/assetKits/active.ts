import { isLocalCatalog } from './builtin.ts'
import { readLocalModule } from './local.ts'
import { getBuiltinAssetKitPack } from './builtin.ts'
import { mergeAssetKitCatalogs } from './merge.ts'
import { loadRemoteCatalog, loadRemoteModule } from './store.ts'
import type { AssetKitCatalog } from './types.ts'

let cachedMerged: AssetKitCatalog | null = null
let cachedRemoteVersion: string | null = null

export function getBuiltinAssetKitCatalog(): AssetKitCatalog {
  return getBuiltinAssetKitPack().catalog
}

/**
 * Active catalog = builtin ⊕ cached remote overlay.
 * Does not fetch network; call syncAssetKitFromCloud separately.
 */
export async function getActiveAssetKitCatalog(): Promise<AssetKitCatalog> {
  const builtin = getBuiltinAssetKitCatalog()
  if (isLocalCatalog(builtin)) return builtin
  const remote = await loadRemoteCatalog()
  const remoteVersion = remote?.catalog.packVersion ?? null
  if (cachedMerged && cachedRemoteVersion === remoteVersion) {
    return cachedMerged
  }
  const merged = mergeAssetKitCatalogs(builtin, remote?.catalog ?? null)
  cachedMerged = merged
  cachedRemoteVersion = remoteVersion
  return merged
}

/**
 * Resolve module JS: remote IndexedDB (verified) → builtin body.
 * Throws if module unknown or no body available.
 */
export async function resolveAssetKitModuleBody(
  id: string,
): Promise<{ body: string; sha256: string; source: 'remote' | 'builtin' }> {
  const catalog = await getActiveAssetKitCatalog()
  const meta = catalog.modules.find((m) => m.id === id.trim())
  if (!meta) {
    const known = catalog.modules.map((m) => m.id).join(', ')
    throw new Error(`未知 asset-kit 模块：${id}。可用：${known}`)
  }

  if (isLocalCatalog(catalog)) return readLocalModule(meta)
  const remote = await loadRemoteModule(meta.id)
  if (remote && remote.sha256.toLowerCase() === meta.sha256.toLowerCase()) {
    return { body: remote.body, sha256: remote.sha256, source: 'remote' }
  }

  const builtin = getBuiltinAssetKitPack()
  const body = builtin.modules[meta.id]
  if (typeof body !== 'string' || !body) {
    if (meta.builtin === false) {
      throw new Error(
        `线上素材包 ${meta.id} 需联网下载（无安装包内置镜像）；请先 syncAssetKitFromCloud / ensure_asset_module（preferCloud）后再用`,
      )
    }
    throw new Error(
      `asset-kit 模块 ${meta.id} 无内置镜像且本地无已校验远程副本；请联网 sync 或重新构建 packages`,
    )
  }
  return { body, sha256: meta.sha256, source: 'builtin' }
}

export function resetActiveAssetKitCache(): void {
  cachedMerged = null
  cachedRemoteVersion = null
}

export function formatAssetKitStatus(catalog: AssetKitCatalog): string {
  return [
    `asset-kit packVersion=${catalog.packVersion}`,
    `minAppVersion=${catalog.minAppVersion}`,
    `modules=${catalog.modules.length}`,
  ].join(' · ')
}
