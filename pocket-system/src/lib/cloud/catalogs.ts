/**
 * Commercial L2 catalogs: official apps, constraints, asset kits, art media.
 */

import type { ArtMediaMeta, OfficialAppMeta } from './types.ts'
import {
  CloudApiError,
  CloudNotConfiguredError,
  getCloudApiBase,
  requireCloud,
} from './commercial-core.ts'
import { ensureOfficialLegalAccepted } from '../legal/reconsent.ts'
import { businessProvider } from './auth.ts'
import { officialNetworkAllowed } from './officialNetwork.ts'
import { t } from '../i18n/runtime.ts'

function refuseOfficialCatalog(feature: string): void {
  if (officialNetworkAllowed()) return
  throw new CloudNotConfiguredError(feature)
}

async function gateOfficialCatalog(
  feature: 'official_apps' | 'agent_constraints' | 'asset_kits' | 'art_media',
): Promise<void> {
  refuseOfficialCatalog(feature)
  await ensureOfficialLegalAccepted(feature)
  requireCloud(feature)
}

export async function listOfficialApps(): Promise<OfficialAppMeta[]> {
  refuseOfficialCatalog('official_apps')
  const data = await businessProvider().businessApi<{ apps: OfficialAppMeta[] }>(
    'official_apps',
    '/v1/official-apps',
    { auth: false },
  )
  return Array.isArray(data.apps) ? data.apps : []
}

export async function downloadOfficialAppPackage(
  id: string,
): Promise<{ raw: string; sha256: string }> {
  await gateOfficialCatalog('official_apps')
  const base = getCloudApiBase()!
  let res: Response
  try {
    res = await fetch(`${base}/v1/official-apps/${encodeURIComponent(id)}/package`)
  } catch {
    throw new CloudApiError(t('errors.cloud.downloadOfficialFailed', { id }), 0, 'network')
  }
  const raw = await res.text()
  if (!res.ok) {
    throw new CloudApiError(t('errors.cloud.downloadHttpFailed', { status: res.status }), res.status)
  }
  const sha256 = res.headers.get('x-pocket-package-sha256') || ''
  return { raw, sha256 }
}

export async function downloadAgentConstraintPack(): Promise<{
  raw: string
  sha256: string
}> {
  await gateOfficialCatalog('agent_constraints')
  const base = getCloudApiBase()!
  let res: Response
  try {
    res = await fetch(`${base}/v1/agent-constraints/package`)
  } catch {
    throw new CloudApiError(
      t('errors.cloud.downloadOfficialFailed', { id: 'agent-constraints' }),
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
  const sha256 = res.headers.get('x-pocket-package-sha256') || ''
  return { raw, sha256 }
}

export async function downloadAssetKitCatalog(): Promise<{
  raw: string
  sha256: string
}> {
  await gateOfficialCatalog('asset_kits')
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
  const data = JSON.parse(raw) as { catalog?: unknown }
  const catalogRaw = JSON.stringify(data.catalog ?? data)
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(catalogRaw),
  )
  const sha256 = [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
  return { raw: catalogRaw, sha256 }
}

export async function downloadAssetKitModule(id: string): Promise<{
  body: string
  sha256: string
}> {
  await gateOfficialCatalog('asset_kits')
  const key = id.trim()
  if (!key) throw new Error('asset-kit 模块 id 必填')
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
  const sha256 = (
    res.headers.get('x-pocket-module-sha256') || ''
  ).toLowerCase()
  return { body, sha256 }
}

export async function listArtMedia(): Promise<ArtMediaMeta[]> {
  await gateOfficialCatalog('art_media')
  const base = getCloudApiBase()!
  let res: Response
  try {
    res = await fetch(`${base}/v1/art-media`)
  } catch {
    throw new CloudApiError(
      t('errors.cloud.downloadOfficialFailed', { id: 'art-media' }),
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
  let data: { items?: ArtMediaMeta[] }
  try {
    data = JSON.parse(raw) as { items?: ArtMediaMeta[] }
  } catch {
    throw new CloudApiError('art-media catalog JSON 无效', res.status)
  }
  return Array.isArray(data.items) ? data.items : []
}

export async function downloadArtMediaBlob(id: string): Promise<{
  body: Uint8Array
  sha256: string
  mime: string
}> {
  await gateOfficialCatalog('art_media')
  const key = id.trim()
  if (!key) throw new Error('art-media id 必填')
  const base = getCloudApiBase()!
  let res: Response
  try {
    res = await fetch(
      `${base}/v1/art-media/${encodeURIComponent(key)}/blob`,
    )
  } catch {
    throw new CloudApiError(
      t('errors.cloud.downloadOfficialFailed', { id: `art-media/${key}` }),
      0,
      'network',
    )
  }
  if (!res.ok) {
    throw new CloudApiError(
      t('errors.cloud.downloadHttpFailed', { status: res.status }),
      res.status,
    )
  }
  const buf = new Uint8Array(await res.arrayBuffer())
  const sha256 = (res.headers.get('x-pocket-art-sha256') || '').toLowerCase()
  const mime =
    res.headers.get('content-type')?.split(';')[0]?.trim() ||
    'application/octet-stream'
  return { body: buf, sha256, mime }
}
