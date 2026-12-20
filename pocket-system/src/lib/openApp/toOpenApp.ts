/**
 * PocketApp → Open App Protocol pack envelope (export).
 */
import type { PocketApp } from '../../types.ts'
import {
  contentDigest,
  loadPackageEditions,
  tipEdition,
} from './edition/index.ts'
import { parseHexRgb, solidPngBase64 } from './solidPng.ts'
import { buildAigcMetadata } from '../aigcLabel.ts'

const DEFAULT_PACKAGE_VERSION = '1.0.0'

function packageIdentity(app: PocketApp): { packageKey: string; packageVersion: string } {
  return {
    packageKey: app.packageKey?.trim() || `sepzok.user.${app.id.trim()}`,
    packageVersion: app.packageVersion?.trim() || DEFAULT_PACKAGE_VERSION,
  }
}

const CONNECTION_TO_BRIDGES: Record<string, string[]> = {
  'sepzok-speech': ['speech.record', 'speech.recognize', 'speech.speak'],
  'sepzok-files': ['media.pick'],
  'sepzok-camera': ['camera.start', 'camera.stop'],
  'sepzok-media': ['media.pick'],
  'sepzok-llm': ['text.complete'],
  'sepzok-reply': ['text.complete'],
  'sepzok-web': ['web.search'],
  'sepzok-ocr': ['vision.ocr'],
  'sepzok-image': ['image.generate'],
  'sepzok-activity': ['activity.steps'],
  'sepzok-motion': ['motion.reading'],
  'sepzok-shake': ['motion.reading'],
  'sepzok-translate': ['text.translate'],
}

function actionName(id: string): string {
  const cleaned = id
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[^a-z]+/, '')
    .slice(0, 64)
  return cleaned || 'action'
}

export type OpenAppExportPack = {
  protocol: 'open-app'
  version: 1
  package_key: string
  package_version: string
  name: string
  capabilities: {
    open: boolean
    install: boolean
    handoff: boolean
    invoke: boolean
  }
  requires: string[]
  accept?: { share?: string[]; scan?: string[] }
  actions?: { name: string; title: string; summary?: string }[]
  icons: { size: 32 | 128 | 512; path: string }[]
  entry: string
  files: Record<string, string>
  annex: Record<string, Record<string, unknown>> & {
    'sepzok.app': Record<string, unknown>
  }
}

export function pocketAppToOpenAppPack(app: PocketApp): OpenAppExportPack {
  const identity = packageIdentity(app)
  const rgb = parseHexRgb(app.themeColor)
  const files: Record<string, string> = { ...app.files }
  const icons: { size: 32 | 128 | 512; path: string }[] = []
  for (const size of [32, 128, 512] as const) {
    const path = `icons/${size}.png`
    files[path] = solidPngBase64(size, rgb)
    icons.push({ size, path })
  }
  const entry = app.entry || 'index.html'
  if (!files[entry]) {
    throw new Error(`app ${app.id} has no entry file ${entry}; load the full record before packing`)
  }

  const share = app.acceptShare?.mimeTypes?.filter(Boolean).slice(0, 8)
  const scan = app.acceptScan?.prefixes?.filter(Boolean).slice(0, 8)
  const handoff = Boolean((share && share.length) || (scan && scan.length))

  const requires = new Set<string>([
    'storage.get',
    'storage.set',
    'storage.remove',
    'storage.clear',
  ])
  for (const req of app.requestedCapabilities ?? []) {
    const id = req.connectionId
    if (id && CONNECTION_TO_BRIDGES[id]) {
      for (const b of CONNECTION_TO_BRIDGES[id]!) requires.add(b)
    }
  }
  if (handoff) {
    requires.add('share.consume')
    requires.add('scan.consume')
  }
  if (app.quickActions?.length) requires.add('action.consume')

  const actions = (app.quickActions ?? []).slice(0, 8).map((q) => ({
    name: actionName(q.id),
    title: q.label,
    ...(q.description ? { summary: q.description } : {}),
  }))

  const priorSepzok = app.openAppAnnex?.['sepzok.app'] ?? {}
  const annexBag: Record<string, unknown> = {
    ...priorSepzok,
    description: app.description ?? '',
    messages: app.messages ?? [],
    AIGC: buildAigcMetadata(new Date().toISOString()),
  }
  // Drop fields that belong on the envelope, not in the product bag.
  delete annexBag.files
  delete annexBag.entry
  delete annexBag.package_key
  delete annexBag.name
  delete annexBag.acceptShare
  delete annexBag.acceptScan
  delete annexBag.quickActions

  if (app.role) annexBag.role = app.role
  if (app.presetId) annexBag.presetId = app.presetId
  if (app.ports) annexBag.ports = app.ports
  if (app.recordContractVersion) annexBag.recordContractVersion = app.recordContractVersion
  if (app.recordDeclaration) annexBag.recordDeclaration = app.recordDeclaration
  if (app.requestedCapabilities) {
    annexBag.requestedCapabilities = app.requestedCapabilities
  }
  if (app.acceptKeyboard) annexBag.acceptKeyboard = true
  if (app.homeWidget) annexBag.homeWidget = app.homeWidget
  if (app.preferredOrientation) {
    annexBag.preferredOrientation = app.preferredOrientation
  }
  if (app.themeColor) annexBag.themeColor = app.themeColor
  if (app.colorScheme) annexBag.colorScheme = app.colorScheme
  if (app.icon) annexBag.iconCatalog = app.icon
  if (app.category) annexBag.category = app.category
  if (app.createPrompt) annexBag.createPrompt = app.createPrompt
  if (app.appSpec) annexBag.appSpec = app.appSpec

  {
    const pk = identity.packageKey
    const tip = tipEdition(loadPackageEditions(pk))
    const digest = tip?.digest ?? contentDigest(files)
    annexBag.content_digest = digest
    if (tip?.parents?.length) annexBag.edition_parents = tip.parents
  }

  const annex: Record<string, Record<string, unknown>> = {
    ...(app.openAppAnnex ? { ...app.openAppAnnex } : {}),
    'sepzok.app': annexBag,
  }

  return {
    protocol: 'open-app',
    version: 1,
    package_key: identity.packageKey,
    package_version: identity.packageVersion,
    name: app.name,
    capabilities: {
      open: true,
      install: false,
      handoff,
      invoke: false,
    },
    requires: [...requires],
    ...(handoff
      ? {
          accept: {
            ...(share?.length ? { share } : {}),
            ...(scan?.length ? { scan } : {}),
          },
        }
      : {}),
    ...(actions.length ? { actions } : {}),
    icons,
    entry,
    files,
    annex: annex as OpenAppExportPack['annex'],
  }
}

export function serializeOpenAppPackage(app: PocketApp): string {
  return JSON.stringify(pocketAppToOpenAppPack(app), null, 2)
}
