import { withStoredName } from '../appNames.ts'
import { newId } from '../id.ts'
import { listBusinessApps } from '../homes.ts'
import {
  getVoxelPackage,
  putApp,
  putVoxelPackage,
} from '../db.ts'
import type { PocketApp } from '../../types.ts'
import { base64ToBytes } from '../bytes.ts'
import { inspectPvox } from 'sepzok-voxel/world'
import {
  PVOX_FILE,
  VOXEL_META_FILE,
  isVoxelWorldApp,
  voxelPackageKey,
} from './identity.ts'

export {
  PVOX_FILE,
  VOXEL_META_FILE,
  isVoxelWorldApp,
  voxelPackageKey,
} from './identity.ts'

export { base64ToBytes } from '../bytes.ts'

export function assertReadablePvox(bytes: Uint8Array): Uint8Array {
  inspectPvox(bytes)
  return bytes
}

export function voxelContentHash(bytes: Uint8Array): string {
  let hash = 2166136261
  for (let i = 0; i < bytes.length; i += 1) {
    hash ^= bytes[i]!
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function copyBuffer(source: Uint8Array | ArrayBuffer): ArrayBuffer {
  const bytes = source instanceof Uint8Array ? source : new Uint8Array(source)
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}

function worldNameFromPackage(bytes: Uint8Array, fallback: string): string {
  const inspected = inspectPvox(bytes)
  const packageName = inspected.worldJson?.name
  return typeof packageName === 'string' && packageName.trim()
    ? packageName.trim()
    : fallback.trim() || '方块世界'
}

function overlayFilesFromExisting(existing?: PocketApp): Record<string, string> {
  const files = existing?.files || {}
  const overlay: Record<string, string> = {}
  for (const [name, body] of Object.entries(files)) {
    if (name === VOXEL_META_FILE || name === PVOX_FILE) continue
    if (typeof body !== 'string' || !/\.(html|css|js)$/i.test(name)) continue
    overlay[name] = body
  }
  return overlay
}

export function voxelAppFromWorld(
  bytes: Uint8Array,
  name = '方块世界',
  existing?: PocketApp,
): PocketApp {
  // Parsing here gives import/install one authoritative validation boundary.
  const resolvedName = existing?.name?.trim() || worldNameFromPackage(bytes, name)
  const contentHash = voxelContentHash(bytes)
  const packageKey = voxelPackageKey(resolvedName, contentHash)
  const now = Date.now()
  const overlayFiles = overlayFilesFromExisting(existing)
  const overlayEntry =
    existing?.entry &&
    existing.entry.endsWith('.html') &&
    existing.entry !== VOXEL_META_FILE &&
    overlayFiles[existing.entry]
      ? existing.entry
      : overlayFiles['index.html']
        ? 'index.html'
        : VOXEL_META_FILE
  return {
    id: existing?.id ?? newId('app'),
    name: resolvedName,
    description: '可探索、可编辑的方块世界',
    // Keep app rows/list hydration small; bytes are in voxelPackages.
    files: {
      ...overlayFiles,
      [VOXEL_META_FILE]: JSON.stringify({
        format: 'pvox',
        version: 1,
        contentHash,
        storage: 'voxelPackages',
        payload: PVOX_FILE,
      }),
    },
    entry: overlayEntry,
    messages: existing?.messages ?? [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    role: 'app',
    packageKey,
    packageVersion: '1.0.0',
    category: existing?.category || '世界',
    icon: existing?.icon ?? {
      kind: 'catalog',
      id: 'star',
      color: '#1a2233',
      background: '#e8edf4',
    },
    themeColor: '#eef2f6',
    colorScheme: 'light',
    preferredOrientation: 'landscape',
  }
}

export function readVoxelWorldFromApp(app: PocketApp): Uint8Array {
  const raw = app.files[PVOX_FILE]
  if (!raw) {
    throw new Error('方块世界尚未加载，请稍后重试')
  }
  return base64ToBytes(raw)
}

/** Read the durable binary payload, migrating一期 inline rows when encountered. */
export async function readVoxelWorldPackage(app: PocketApp): Promise<Uint8Array> {
  const stored = await getVoxelPackage(app.id)
  if (stored) return assertReadablePvox(new Uint8Array(copyBuffer(stored)))
  const raw = app.files[PVOX_FILE]
  if (!raw) throw new Error('方块世界文件不存在')
  const bytes = base64ToBytes(raw)
  // Validate before persisting a legacy payload; malformed data must not be migrated.
  assertReadablePvox(bytes)
  await putVoxelPackage(app.id, copyBuffer(bytes))
  const { [PVOX_FILE]: _legacy, ...restFiles } = app.files
  await putApp({
    ...app,
    files: restFiles,
    entry: VOXEL_META_FILE,
    updatedAt: Date.now(),
  })
  return bytes
}

export async function installVoxelWorld(
  bytes: Uint8Array,
  name = '方块世界',
): Promise<{ app: PocketApp; updated: boolean }> {
  // inspectPvox enforces the binary contract and rejects truncated/unknown files.
  const resolvedName = worldNameFromPackage(bytes, name)
  const packageKey = voxelPackageKey(resolvedName, voxelContentHash(bytes))
  const apps = await listBusinessApps()
  const existing =
    apps.find((app) => app.packageKey === packageKey) ??
    apps.find((app) => isVoxelWorldApp(app) && app.name === resolvedName)
  const app = voxelAppFromWorld(bytes, resolvedName, existing)
  const stored = withStoredName(app, await putApp(app))
  await putVoxelPackage(app.id, copyBuffer(bytes))
  return { app: stored, updated: Boolean(existing) }
}
