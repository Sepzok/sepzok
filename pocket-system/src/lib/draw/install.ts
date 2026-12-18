import { withStoredName } from '../appNames.ts'
import { parseDrawDoc, serializeDoc } from 'sepzok-draw/core'
import type { DrawDoc } from 'sepzok-draw/core'
import { consumeDrawDoc, pngToDataUrl, slugAssetName } from './consume.ts'
import { newId } from '../id.ts'
import { listBusinessApps } from '../homes.ts'
import { putApp } from '../db.ts'
import type { PocketApp } from '../../types.ts'
import { drawPackageKey, isDrawDocApp } from './identity.ts'

export { DRAW_PACKAGE_PREFIX, isDrawDocApp, isP2dImportFile } from './identity.ts'

const DOC_FILE = 'draw.p2d.json'

export function drawContentHash(doc: DrawDoc): string {
  const json = serializeDoc(doc)
  let hash = 2166136261
  for (let i = 0; i < json.length; i += 1) {
    hash ^= json.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export function findExistingDrawDoc(apps: PocketApp[], packageKey: string): PocketApp | undefined {
  return apps.find((app) => app.packageKey === packageKey)
}

export function drawAppFromDoc(doc: DrawDoc, existing?: PocketApp): PocketApp {
  const parsed = parseDrawDoc(doc)
  const json = serializeDoc(parsed)
  const extras = consumeDrawDoc(parsed)
  const files: Record<string, string> = {
    [DOC_FILE]: json,
    'preview.png': pngToDataUrl(extras.pngBase64),
  }
  if (extras.sheet) {
    files['sheet.json'] = JSON.stringify({ frames: extras.sheet.frames })
  }
  if (extras.parts) {
    for (const part of extras.parts) {
      files[`parts/${slugAssetName(part.name)}.png`] = pngToDataUrl(part.pngBase64)
    }
  }
  const packageKey = drawPackageKey(parsed.name, drawContentHash(parsed))
  const now = Date.now()
  return {
    id: existing?.id ?? newId('app'),
    name: parsed.name || '画素材',
    description: '画素材',
    files,
    entry: DOC_FILE,
    messages: existing?.messages ?? [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    role: 'app',
    packageKey,
    packageVersion: '1.0.0',
    category: existing?.category || '素材',
    icon: existing?.icon ?? {
      kind: 'catalog',
      id: 'star',
      color: '#1a2233',
      background: '#e8edf4',
    },
    themeColor: '#f4f6fa',
    colorScheme: 'light',
    preferredOrientation: 'portrait',
  }
}

export function readDrawDocFromApp(app: PocketApp): DrawDoc {
  const raw = app.files[DOC_FILE]
  if (!raw) throw new Error('这个应用不是画素材文档')
  return parseDrawDoc(JSON.parse(raw) as unknown)
}

export async function installDrawDoc(doc: DrawDoc): Promise<{ app: PocketApp; updated: boolean }> {
  const packageKey = drawPackageKey(doc.name, drawContentHash(doc))
  const existing = findExistingDrawDoc(await listBusinessApps(), packageKey)
  const app = drawAppFromDoc(doc, existing)
  return {
    app: withStoredName(app, await putApp(app)),
    updated: Boolean(existing),
  }
}

export function isDrawDocAppFile(app: PocketApp): boolean {
  return isDrawDocApp(app) || Boolean(app.files[DOC_FILE])
}
