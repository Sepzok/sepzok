import { rewriteOfficialConnectionId } from '../capability/officialConnectionIds.ts'
import {
  VOXEL_CONNECTION_NEXT,
  VOXEL_MIME_LEFTOVERS,
  VOXEL_MIME_NEXT,
} from '../engIdLeftovers.ts'
import type { PocketApp } from '../../types.ts'

export const VOXEL_PACKAGE_PREFIX = 'sepzok.voxel.world:'
export const PVOX_FILE = 'world.pvox'
export const PVOX_IMPORT_MIME = VOXEL_MIME_NEXT
/** Small app-row marker. The binary payload lives in voxelPackages / world.pvox. */
export const VOXEL_META_FILE = 'voxel.json'
export const SETTINGS_VOXEL_STAGE_ID = '__settings-voxel__'

const VOXEL_MIMES = [VOXEL_MIME_NEXT, ...VOXEL_MIME_LEFTOVERS] as const

export function isPvoxImportFile(name: string, mimeType = ''): boolean {
  const fileName = name.trim().toLowerCase()
  const mime = mimeType.trim().toLowerCase().split(';', 1)[0]
  return fileName.endsWith('.pvox') || (VOXEL_MIMES as readonly string[]).includes(mime)
}

export function requestsVoxelWorldCapability(
  app: Pick<PocketApp, 'requestedCapabilities'> | null | undefined,
): boolean {
  return Boolean(
    app?.requestedCapabilities?.some(
      (req) =>
        rewriteOfficialConnectionId(req.connectionId) === VOXEL_CONNECTION_NEXT &&
        Array.isArray(req.capabilities) &&
        req.capabilities.includes('world'),
    ),
  )
}

export function hasVoxelWorldPayload(
  app: Pick<PocketApp, 'files'> | null | undefined,
): boolean {
  return Boolean(app?.files?.[VOXEL_META_FILE] || app?.files?.[PVOX_FILE])
}

export function voxelAppHasOverlay(app: Pick<PocketApp, 'files'> | null | undefined): boolean {
  const files = app?.files
  if (!files) return false
  return Object.keys(files).some(
    (name) =>
      name !== VOXEL_META_FILE &&
      name !== PVOX_FILE &&
      /\.(html|css|js)$/i.test(name),
  )
}

export function isVoxelWorldApp(
  app: Pick<PocketApp, 'packageKey' | 'files' | 'requestedCapabilities'> | null | undefined,
): boolean {
  return Boolean(
    app?.packageKey?.startsWith(VOXEL_PACKAGE_PREFIX) ||
      app?.files?.[VOXEL_META_FILE] ||
      app?.files?.[PVOX_FILE] ||
      requestsVoxelWorldCapability(app),
  )
}

export function voxelPackageKey(name: string, contentHash: string): string {
  const slug = (name.trim() || 'world')
    .replace(/[^a-zA-Z0-9_\-\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'world'
  return `${VOXEL_PACKAGE_PREFIX}${slug}:${contentHash}`
}
