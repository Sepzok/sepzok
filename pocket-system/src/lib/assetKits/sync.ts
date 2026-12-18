import { sha256HexText as sha256Hex } from '../bytes.ts'
import {
  CloudApiError,
  CloudNotConfiguredError,
  getCloudApiBase,
  requireCloud,
} from '../cloud/index.ts'
import { ensureOfficialLegalAccepted } from '../legal/reconsent.ts'
import { t } from '../i18n/runtime.ts'
import {
  appMeetsMinVersion,
  assertShaMatch,
  parseAssetKitCatalog,
} from './parse.ts'
import { resetActiveAssetKitCache } from './active.ts'
import {
  saveRemoteCatalog,
  saveRemoteModule,
} from './store.ts'
import type { AssetKitCatalog, AssetKitModuleMeta } from './types.ts'

export async function fetchAssetKitCatalogMeta(): Promise<{
  packVersion: string
  minAppVersion: string
  modules: AssetKitModuleMeta[]
}> {
  await ensureOfficialLegalAccepted('asset_kits')
  requireCloud('asset_kits')
  const base = getCloudApiBase()!
  let res: Response
  try {
    res = await fetch(`${base}/v1/asset-kits`)
  } catch {
    throw new CloudApiError(
      t('errors.cloud.downloadOfficialFailed', { id: 'asset-kits' }),
      0,
      'network',
    )
  }
  const data = (await res.json()) as {
    catalog?: AssetKitCatalog
    packVersion?: string
    modules?: AssetKitModuleMeta[]
  }
  if (!res.ok || !data.catalog) {
    throw new CloudApiError(
      t('errors.cloud.downloadHttpFailed', { status: res.status }),
      res.status,
    )
  }
  return {
    packVersion: data.catalog.packVersion,
    minAppVersion: data.catalog.minAppVersion,
    modules: data.catalog.modules,
  }
}

export async function downloadAssetKitCatalog(): Promise<{
  raw: string
  sha256: string
  catalog: AssetKitCatalog
}> {
  await ensureOfficialLegalAccepted('asset_kits')
  requireCloud('asset_kits')
  const base = getCloudApiBase()!
  let res: Response
  try {
    res = await fetch(`${base}/v1/asset-kits`)
  } catch {
    throw new CloudApiError(
      t('errors.cloud.downloadOfficialFailed', { id: 'asset-kits' }),
      0,
      'network',
    )
  }
  const raw = await res.text()
  if (!res.ok) {
    throw new CloudApiError(
      t('errors.cloud.downloadHttpFailed', { status: res.status }),
      res.status,
    )
  }
  const catalog = parseAssetKitCatalog(raw.includes('"catalog"')
    ? (JSON.parse(raw) as { catalog: unknown }).catalog
    : raw)
  // API returns { catalog }; persist the catalog object itself
  const catalogRaw = JSON.stringify(catalog)
  const computed = (await sha256Hex(catalogRaw)).toLowerCase()
  return { raw: catalogRaw, sha256: computed, catalog }
}

/**
 * Download a single module body. Verifies X-Sepzok-Module-Sha256 vs body.
 * Throws on mismatch (fail-closed — never persist bad bytes).
 */
export async function downloadAssetKitModule(id: string): Promise<{
  body: string
  sha256: string
}> {
  await ensureOfficialLegalAccepted('asset_kits')
  requireCloud('asset_kits')
  const key = id.trim()
  if (!key) throw new Error('模块 id 必填')
  const base = getCloudApiBase()!
  let res: Response
  try {
    res = await fetch(
      `${base}/v1/asset-kits/modules/${encodeURIComponent(key)}`,
    )
  } catch {
    throw new CloudApiError(
      t('errors.cloud.downloadOfficialFailed', { id: `asset-kits/${key}` }),
      0,
      'network',
    )
  }
  const body = await res.text()
  if (!res.ok) {
    throw new CloudApiError(
      t('errors.cloud.downloadHttpFailed', { status: res.status }),
      res.status,
    )
  }
  const headerSha = (
    res.headers.get('x-pocket-module-sha256') || ''
  ).toLowerCase()
  const computed = (await sha256Hex(body)).toLowerCase()
  if (headerSha) {
    assertShaMatch(computed, headerSha, key)
  }
  return { body, sha256: headerSha || computed }
}

export type SyncAssetKitResult =
  | { ok: true; catalog: AssetKitCatalog; sha256: string }
  | {
      ok: false
      error: string
      code: 'cloud_unavailable' | 'version' | 'other'
    }

/**
 * Pull remote catalog best-effort. Fail-closed on sha / parse.
 * Missing cloud → explicit cloud_unavailable (caller keeps builtin).
 */
export async function syncAssetKitFromCloud(options?: {
  appVersion?: string
}): Promise<SyncAssetKitResult> {
  try {
    const { raw, sha256, catalog } = await downloadAssetKitCatalog()
    const appVersion = options?.appVersion?.trim()
    if (appVersion && !appMeetsMinVersion(appVersion, catalog.minAppVersion)) {
      return {
        ok: false,
        code: 'version',
        error: `应用版本 ${appVersion} 低于 asset-kit 要求 ${catalog.minAppVersion}，请升级应用`,
      }
    }
    await saveRemoteCatalog(raw, sha256)
    resetActiveAssetKitCache()
    return { ok: true, catalog, sha256 }
  } catch (err) {
    if (err instanceof CloudNotConfiguredError) {
      return {
        ok: false,
        code: 'cloud_unavailable',
        error: err.message || '云未配置，仅使用内置 asset-kit',
      }
    }
    return {
      ok: false,
      code: 'other',
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

/**
 * Fetch + verify + cache one module. Rejects when sha ≠ catalog expectation.
 */
export async function syncAssetKitModuleFromCloud(
  meta: AssetKitModuleMeta,
): Promise<{ body: string; sha256: string }> {
  const { body, sha256 } = await downloadAssetKitModule(meta.id)
  assertShaMatch(sha256, meta.sha256, meta.id)
  await saveRemoteModule(meta.id, body, sha256)
  return { body, sha256 }
}
