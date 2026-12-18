import { withStoredName } from '../appNames.ts'
import type { PocketApp } from '../../types.ts'
import { writeInPlaceAppUpdate } from '../appRestorePoint.ts'
import { getApp, getAppStorageSnapshot, putApp } from '../db.ts'
import { newId } from '../id.ts'
import {
  resolveOfficialTemplateFiles,
  type ResolvedTemplateFiles,
} from './resolve.ts'
import type { AppOrigin } from './types.ts'
import { getOfficialTemplate } from './catalog.ts'
import {
  cloudTemplateNeedsDownload,
  officialAppOpenFileError,
  overlayOfficialTemplateVersion,
} from './cloudPackage.ts'
import {
  knownOfficialCatalogVersion,
  rememberOfficialCatalogVersion,
} from './knownCatalog.ts'

export interface CopyOfficialOptions {
  /** Optional name suffix. Default is none. */
  nameSuffix?: string
}

export function officialCopyDisplayName(
  baseName: string,
  nameSuffix?: string,
): string {
  return `${baseName}${nameSuffix ?? ''}`
}

export function officialCopyTemplateId(app: PocketApp): string {
  const origin = app.origin
  if (origin?.type === 'official-copy' || origin?.type === 'legacy-preset') {
    return origin.templateId
  }
  return ''
}

/**
 * Version a copy is compared to for the update badge / follow action.
 * Prefers a live catalog version from check or overlay. Cloud stubs in the
 * install package are not a live catalog — no badge until something confirms.
 */
export function officialCopyTargetVersion(app: PocketApp): string {
  const templateId = officialCopyTemplateId(app)
  if (!templateId) return ''
  const known = knownOfficialCatalogVersion(templateId)
  if (known) return known
  const meta = getOfficialTemplate(templateId)
  if (!meta || meta.source === 'cloud') return ''
  return meta.version
}

/** Personal copy is behind the catalog (or is a versionless legacy preset). */
export function officialCopyNeedsUpdate(app: PocketApp): boolean {
  if (app.archivedAt) return false
  const templateId = officialCopyTemplateId(app)
  if (!templateId) return false
  if (app.origin?.type === 'legacy-preset') {
    return Boolean(officialCopyTargetVersion(app) || getOfficialTemplate(templateId))
  }
  if (app.origin?.type !== 'official-copy') return false
  const target = officialCopyTargetVersion(app)
  if (!target) return false
  return app.origin.templateVersion !== target
}

/** Active official copies that are behind the current catalog. */
export function listStaleOfficialCopies(apps: PocketApp[]): PocketApp[] {
  return apps.filter((app) => officialCopyNeedsUpdate(app))
}

/**
 * Catalog version the copy would follow now (`templateId@version`).
 * Empty when the catalog entry is gone.
 */
export function officialCopyCatalogVersionKey(app: PocketApp): string {
  const templateId = officialCopyTemplateId(app)
  if (!templateId) return ''
  const version = officialCopyTargetVersion(app)
  if (!version) return ''
  return `${templateId}@${version}`
}

/**
 * Stable set of catalog versions a user can follow.
 * Used so a dismissed hint comes back only when a new official version appears.
 */
export function staleOfficialCopyFingerprint(apps: PocketApp[]): string {
  const keys = listStaleOfficialCopies(apps)
    .map((app) => officialCopyCatalogVersionKey(app))
    .filter(Boolean)
  return [...new Set(keys)].sort().join('|')
}

/** Oldest stale copy of a catalog id, if any. */
export function findStaleOfficialCopy(
  apps: PocketApp[],
  templateId: string,
): PocketApp | null {
  const stale = apps.filter(
    (app) =>
      !app.archivedAt &&
      officialCopyTemplateId(app) === templateId &&
      officialCopyNeedsUpdate(app),
  )
  if (!stale.length) return null
  stale.sort((a, b) => {
    const aCopied = a.origin?.type === 'official-copy' ? a.origin.copiedAt : a.createdAt
    const bCopied = b.origin?.type === 'official-copy' ? b.origin.copiedAt : b.createdAt
    return aCopied - bCopied
  })
  return stale[0] ?? null
}

export function applyOfficialTemplatePayload(
  app: PocketApp,
  payload: ResolvedTemplateFiles,
  now = Date.now(),
): PocketApp {
  const copiedAt =
    app.origin?.type === 'official-copy' ? app.origin.copiedAt : now
  const { restorePoint: _ignored, restorePointAt: _at, ...kept } = app
  return {
    ...kept,
    files: { ...payload.files },
    entry: payload.entry,
    packageKey: payload.packageKey ?? app.packageKey,
    packageVersion: payload.packageVersion ?? payload.meta.version,
    requestedCapabilities: payload.requestedCapabilities
      ? [...payload.requestedCapabilities]
      : undefined,
    acceptShare: payload.acceptShare
      ? { mimeTypes: [...payload.acceptShare.mimeTypes] }
      : undefined,
    acceptScan: payload.acceptScan
      ? { prefixes: [...payload.acceptScan.prefixes] }
      : undefined,
    acceptKeyboard: payload.acceptKeyboard === true ? true : undefined,
    quickActions: payload.quickActions
      ? payload.quickActions.map((row) => ({ ...row }))
      : undefined,
    homeWidget: payload.homeWidget
      ? { ...payload.homeWidget }
      : undefined,
    preferredOrientation: payload.preferredOrientation,
    themeColor: payload.themeColor,
    colorScheme: payload.colorScheme,
    ports: payload.ports ? [...payload.ports] : undefined,
    updatedAt: now,
    origin: {
      type: 'official-copy',
      templateId: payload.meta.id,
      templateVersion: payload.meta.version,
      copiedAt,
    },
  }
}

async function loadOfficialTemplatePayload(
  templateId: string,
): Promise<ResolvedTemplateFiles> {
  const bundled = getOfficialTemplate(templateId)
  if (!bundled) throw new Error(`unknown_official_template:${templateId}`)
  const meta = await overlayOfficialTemplateVersion(bundled)

  if (cloudTemplateNeedsDownload(meta)) {
    throw officialAppOpenFileError()
  }

  return resolveOfficialTemplateFiles(templateId)
}

async function copyFromResolved(
  resolved: ResolvedTemplateFiles,
  opts?: CopyOfficialOptions,
): Promise<PocketApp> {
  const now = Date.now()
  const origin: AppOrigin = {
    type: 'official-copy',
    templateId: resolved.meta.id,
    templateVersion: resolved.meta.version,
    copiedAt: now,
  }

  const app: PocketApp = {
    id: newId('app'),
    name: officialCopyDisplayName(resolved.name, opts?.nameSuffix),
    description: resolved.description,
    files: { ...resolved.files },
    entry: resolved.entry,
    messages: [],
    createdAt: now,
    updatedAt: now,
    role: resolved.role === 'home' ? 'home' : 'app',
    packageKey: resolved.packageKey,
    packageVersion: resolved.packageVersion ?? resolved.meta.version,
    requestedCapabilities: resolved.requestedCapabilities
      ? [...resolved.requestedCapabilities]
      : undefined,
    acceptShare: resolved.acceptShare
      ? {
          mimeTypes: [...resolved.acceptShare.mimeTypes],
        }
      : undefined,
    acceptScan: resolved.acceptScan
      ? { prefixes: [...resolved.acceptScan.prefixes] }
      : undefined,
    acceptKeyboard: resolved.acceptKeyboard === true ? true : undefined,
    quickActions: resolved.quickActions
      ? resolved.quickActions.map((row) => ({ ...row }))
      : undefined,
    homeWidget: resolved.homeWidget
      ? { ...resolved.homeWidget }
      : undefined,
    preferredOrientation: resolved.preferredOrientation,
    themeColor: resolved.themeColor,
    colorScheme: resolved.colorScheme,
    ports: resolved.ports ? [...resolved.ports] : undefined,
    origin,
  }

  return withStoredName(app, await putApp(app))
}

/**
 * Copy an official template into the user library as a new personal app.
 * Non-bundled samples are not downloaded; open a local `.sepzok.json`.
 */
export async function copyOfficialTemplate(
  templateId: string,
  opts?: CopyOfficialOptions,
): Promise<PocketApp> {
  return copyFromResolved(await loadOfficialTemplatePayload(templateId), opts)
}

export type SyncOfficialCopyIo = {
  get: (id: string) => Promise<PocketApp | undefined>
  put: (app: PocketApp) => Promise<unknown>
  snapshotStorage: (appId: string) => Promise<Record<string, string>>
}

const defaultSyncIo: SyncOfficialCopyIo = {
  get: getApp,
  put: putApp,
  snapshotStorage: getAppStorageSnapshot,
}

/**
 * Replace files of a personal official copy with the current catalog
 * version. Reloads the stored app first so a stale caller snapshot
 * cannot overwrite name, chat, or category. Keeps copiedAt.
 */
export async function syncOfficialCopyFromTemplate(
  app: PocketApp,
  io: SyncOfficialCopyIo = defaultSyncIo,
): Promise<PocketApp> {
  const templateId = officialCopyTemplateId(app)
  if (!templateId) throw new Error('not_official_copy')
  const payload = await loadOfficialTemplatePayload(templateId)
  const latest = await io.get(app.id)
  if (!latest) throw new Error('official_copy_missing')
  if (officialCopyTemplateId(latest) !== templateId) {
    throw new Error('not_official_copy')
  }
  if (latest.archivedAt) throw new Error('official_copy_archived')
  rememberOfficialCatalogVersion(payload.meta.id, payload.meta.version)
  const next = applyOfficialTemplatePayload(latest, payload)
  return writeInPlaceAppUpdate(latest, next, {
    put: io.put,
    snapshotStorage: io.snapshotStorage,
  })
}

/** Mark legacy pre-installed preset apps so they remain usable. */
export function legacyPresetOrigin(templateId: string): AppOrigin {
  return { type: 'legacy-preset', templateId }
}
