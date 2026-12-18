import { withStoredName } from '../appNames.ts'
import { newId } from '../id.ts'
import { listBusinessApps } from '../homes.ts'
import { putApp } from '../db.ts'
import type { PocketApp } from '../../types'
import { getActor2dPlayerRuntimeFiles } from '../presets/actor2dPlayerRuntime.ts'
import {
  parseActor2dBundle,
  serializeActor2dBundle,
  validateActor2dBundle,
  type Actor2dBundle,
} from './package.ts'

export const ACTOR2D_PACKAGE_PREFIX = 'pocket-actor2d.bundle:'

export { isP2aImportFile, P2A_IMPORT_EXT, P2A_IMPORT_MIME } from './identity.ts'

export function isActor2dPlayerApp(app: Pick<PocketApp, 'packageKey'>): boolean {
  return Boolean(app.packageKey?.startsWith(ACTOR2D_PACKAGE_PREFIX))
}

export function actor2dContentHash(bundle: Actor2dBundle): string {
  const json = serializeActor2dBundle(bundle)
  let hash = 2166136261
  for (let i = 0; i < json.length; i += 1) {
    hash ^= json.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export function actor2dPackageKey(name: string, contentHash: string): string {
  const slug = (name.trim() || 'actor')
    .replace(/[^a-zA-Z0-9_\-\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'actor'
  return `${ACTOR2D_PACKAGE_PREFIX}${slug}:${contentHash}`
}

export function findExistingActor2dPlayer(
  apps: PocketApp[],
  packageKey: string,
): PocketApp | undefined {
  return apps.find((app) => app.packageKey === packageKey)
}

export function actor2dPlayerAppFromBundle(
  bundle: Actor2dBundle,
  existing?: PocketApp,
): PocketApp {
  const valid = validateActor2dBundle(bundle)
  const json = serializeActor2dBundle(valid)
  const packageKey = actor2dPackageKey(valid.manifest.name, actor2dContentHash(valid))
  const now = Date.now()
  return {
    id: existing?.id ?? newId('app'),
    name: valid.manifest.name,
    description: '2D 角色',
    files: {
      ...getActor2dPlayerRuntimeFiles(),
      'assets/actor.bundle.json': json,
    },
    entry: 'index.html',
    messages: existing?.messages ?? [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    role: 'app',
    packageKey,
    packageVersion: '1.0.0',
    category: existing?.category || '工具',
    icon: existing?.icon ?? {
      kind: 'catalog',
      id: 'star',
      color: '#1a2233',
      background: '#dbeafe',
    },
    themeColor: '#f4f6fa',
    colorScheme: 'light',
    preferredOrientation: 'portrait',
  }
}

export function actor2dBundleFromPlayerApp(app: PocketApp): Actor2dBundle {
  if (!isActor2dPlayerApp(app)) {
    throw new Error('不是 2D 角色应用')
  }
  const raw = app.files['assets/actor.bundle.json']
  if (!raw) {
    throw new Error('缺少 actor.bundle.json')
  }
  return parseActor2dBundle(raw)
}

export function actor2dExportFilename(name: string): string {
  const safe = (name.trim() || 'actor')
    .replace(/[/\\]/g, '_')
    .replace(/\s+/g, '-')
  return `${safe}.p2a.json`
}

export async function installActor2dAsset(bundle: Actor2dBundle): Promise<{
  app: PocketApp
  updated: boolean
}> {
  const valid = validateActor2dBundle(bundle)
  const packageKey = actor2dPackageKey(valid.manifest.name, actor2dContentHash(valid))
  const apps = await listBusinessApps()
  const existing = findExistingActor2dPlayer(apps, packageKey)
  const app = actor2dPlayerAppFromBundle(valid, existing)
  return {
    app: withStoredName(app, await putApp(app)),
    updated: Boolean(existing),
  }
}
