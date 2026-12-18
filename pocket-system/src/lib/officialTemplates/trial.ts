import type { PocketApp } from '../../types.ts'
import { clearAppStorage, deleteApp, getApp, listApps, putApp } from '../db.ts'
import { resolveOfficialTemplateFiles } from './resolve.ts'
import type { AppOrigin, OfficialTemplateMeta } from './types.ts'
import { getOfficialTemplate } from './catalog.ts'
import { TRIAL_APP_ID_PREFIX } from '../appNames.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'

export const TRIAL_TTL_MS = 7 * 24 * 60 * 60 * 1000
export const TRIAL_WARN_MS = 24 * 60 * 60 * 1000

/** localStorage: skip the trial-open confirm modal when set to `1`. */
export const TRIAL_SKIP_OPEN_CONFIRM_KEY = 'sepzok.trial.skipOpenConfirm'

export function loadSkipOpenTrialConfirm(): boolean {
  try {
    return hostStorageGet(TRIAL_SKIP_OPEN_CONFIRM_KEY) === '1'
  } catch {
    return false
  }
}

/** @returns false when storage write failed (quota / private mode). */
export function saveSkipOpenTrialConfirm(on: boolean): boolean {
  try {
    if (on) {
      hostStorageSet(TRIAL_SKIP_OPEN_CONFIRM_KEY, '1')
    } else {
      hostStorageRemove(TRIAL_SKIP_OPEN_CONFIRM_KEY)
    }
    return loadSkipOpenTrialConfirm() === on
  } catch {
    return false
  }
}

export const OFFICIAL_TRIAL_NEEDS_DOWNLOAD = 'official_trial_needs_download'

export function officialTrialNeedsDownloadError(templateId: string): Error {
  return new Error(`${OFFICIAL_TRIAL_NEEDS_DOWNLOAD}:${templateId}`)
}

export function isOfficialTrialNeedsDownloadError(err: unknown): boolean {
  return (
    err instanceof Error &&
    err.message.startsWith(`${OFFICIAL_TRIAL_NEEDS_DOWNLOAD}:`)
  )
}

/** Cloud-shelf trials must re-download when missing or templateVersion drifted. */
export function trialNeedsCloudRefresh(
  app: PocketApp | null | undefined,
  meta: Pick<OfficialTemplateMeta, 'source' | 'version'> | null | undefined,
): boolean {
  if (!meta || meta.source !== 'cloud') return false
  if (!app || !isTrialApp(app)) return true
  const origin = app.origin
  if (origin?.type !== 'official-trial') return true
  return origin.templateVersion !== meta.version
}

export function trialAppId(templateId: string): string {
  return `${TRIAL_APP_ID_PREFIX}${templateId}`
}

export function isTrialApp(
  app: Pick<PocketApp, 'id' | 'origin'> | null | undefined,
): boolean {
  if (!app) return false
  if (app.origin?.type === 'official-trial') return true
  return app.id.startsWith(TRIAL_APP_ID_PREFIX)
}

export function isTrialExpired(
  origin: Extract<AppOrigin, { type: 'official-trial' }>,
  now = Date.now(),
): boolean {
  return now >= origin.expiresAt
}

export function isTrialNearExpiry(expiresAt: number, now = Date.now()): boolean {
  const left = expiresAt - now
  return left > 0 && left < TRIAL_WARN_MS
}

export function trialExpiryFrom(now = Date.now()): number {
  return now + TRIAL_TTL_MS
}

/** Exclude trial instances from「我的」/ business lists. */
export function excludeTrialApps<T extends Pick<PocketApp, 'id' | 'origin'>>(
  apps: T[],
): T[] {
  return apps.filter((a) => !isTrialApp(a))
}

export function formatTrialExpiry(expiresAt: number): string {
  return new Date(expiresAt).toLocaleString(undefined, {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** i18n body key for the trial-open confirm modal. */
export function trialOpenConfirmBodyKey(
  expiresAt: number,
  now = Date.now(),
): 'library.trial.confirmOpenSoon' | 'library.trial.confirmOpen' {
  return isTrialNearExpiry(expiresAt, now)
    ? 'library.trial.confirmOpenSoon'
    : 'library.trial.confirmOpen'
}

/**
 * True when open-confirm UI can be skipped (non-trial, or user chose
 * “don't ask again”). Reset confirm never uses this.
 */
export function shouldSkipTrialOpenConfirm(app: PocketApp): boolean {
  const origin = app.origin
  if (origin?.type !== 'official-trial') return true
  return loadSkipOpenTrialConfirm()
}

function buildTrialOrigin(
  meta: Pick<OfficialTemplateMeta, 'id' | 'version' | 'source'>,
  now: number,
  createdAt?: number,
): Extract<AppOrigin, { type: 'official-trial' }> {
  return {
    type: 'official-trial',
    templateId: meta.id,
    templateVersion: meta.version,
    source: meta.source,
    createdAt: createdAt ?? now,
    expiresAt: trialExpiryFrom(now),
  }
}

export function renewTrialApp(app: PocketApp, now = Date.now()): PocketApp {
  const origin = app.origin
  if (origin?.type !== 'official-trial') return app
  return {
    ...app,
    updatedAt: now,
    origin: {
      ...origin,
      expiresAt: trialExpiryFrom(now),
    },
  }
}

export function buildTrialAppFromResolved(
  resolved: {
    meta: OfficialTemplateMeta
    files: PocketApp['files']
    entry: string
    name: string
    description: string
    packageKey?: string
    packageVersion?: string
    requestedCapabilities?: PocketApp['requestedCapabilities']
    acceptShare?: PocketApp['acceptShare']
    acceptScan?: PocketApp['acceptScan']
    acceptKeyboard?: true
    quickActions?: PocketApp['quickActions']
    homeWidget?: PocketApp['homeWidget']
    preferredOrientation?: PocketApp['preferredOrientation']
    themeColor?: string
    colorScheme?: PocketApp['colorScheme']
    ports?: PocketApp['ports']
  },
  now = Date.now(),
): PocketApp {
  const id = trialAppId(resolved.meta.id)
  return {
    id,
    name: resolved.name,
    description: resolved.description,
    files: { ...resolved.files },
    entry: resolved.entry,
    messages: [],
    createdAt: now,
    updatedAt: now,
    role: 'app',
    packageKey: resolved.packageKey,
    packageVersion: resolved.packageVersion ?? resolved.meta.version,
    requestedCapabilities: resolved.requestedCapabilities
      ? [...resolved.requestedCapabilities]
      : undefined,
    acceptShare: resolved.acceptShare
      ? { mimeTypes: [...resolved.acceptShare.mimeTypes] }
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
    origin: buildTrialOrigin(resolved.meta, now),
  }
}

/** In-memory builtin trial draft (no IDB write). */
export function draftTrialFromBuiltin(
  templateId: string,
  now = Date.now(),
): PocketApp {
  const resolved = resolveOfficialTemplateFiles(templateId)
  return buildTrialAppFromResolved(resolved, now)
}

/** In-memory cloud trial draft from package bytes (no IDB write). */
export async function draftTrialFromPackage(
  meta: OfficialTemplateMeta,
  raw: string,
  now = Date.now(),
  existing?: PocketApp,
): Promise<PocketApp> {
  const { parsePackage, packageToApp } = await import('../exportImport.ts')
  const { parseInstallableLightAppPackage } = await import('../openApp/parse.ts')
  const pkg = parseInstallableLightAppPackage(raw, parsePackage)
  const base = packageToApp(pkg, true)
  const createdAt =
    existing?.origin?.type === 'official-trial'
      ? existing.origin.createdAt
      : existing?.createdAt ?? now
  return {
    ...base,
    id: trialAppId(meta.id),
    messages: [],
    createdAt,
    updatedAt: now,
    role: 'app',
    origin: buildTrialOrigin(
      { id: meta.id, version: meta.version, source: 'cloud' },
      now,
      createdAt,
    ),
  }
}

/**
 * Load a non-expired trial if present (purges expired first). Does not renew.
 */
export async function loadTrialIfPresent(
  templateId: string,
): Promise<PocketApp | null> {
  await purgeExpiredTrials()
  const existing = await getApp(trialAppId(templateId))
  if (existing && isTrialApp(existing)) return existing
  return null
}

function preserveCreatedAt(from: PocketApp, into: PocketApp): PocketApp {
  if (
    from.origin?.type === 'official-trial' &&
    into.origin?.type === 'official-trial'
  ) {
    return {
      ...into,
      createdAt: from.createdAt,
      origin: {
        ...into.origin,
        createdAt: from.origin.createdAt,
      },
    }
  }
  return into
}

function patchTrialMeta(
  app: PocketApp,
  meta: Pick<OfficialTemplateMeta, 'version' | 'source'>,
): PocketApp {
  if (app.origin?.type !== 'official-trial') return app
  return {
    ...app,
    origin: {
      ...app.origin,
      templateVersion: meta.version,
      source: meta.source,
    },
  }
}

export async function listTrialApps(): Promise<PocketApp[]> {
  const all = await listApps()
  return all.filter(isTrialApp)
}

/**
 * Ensure a stable trial instance for the template.
 * Existing IDB trials are reused even when the template is not in the local
 * catalog (offline reopen of cloud-only packs). Files refresh when
 * templateVersion changes and resolve/package content is available.
 */
export async function ensureTrialApp(templateId: string): Promise<PocketApp> {
  await purgeExpiredTrials()
  const id = trialAppId(templateId)
  const now = Date.now()
  const existing = await getApp(id)
  const meta = getOfficialTemplate(templateId)

  if (existing && isTrialApp(existing)) {
    const origin = existing.origin
    const versionMismatch =
      Boolean(meta) &&
      origin?.type === 'official-trial' &&
      origin.templateVersion !== meta!.version

    if (meta?.source === 'cloud' && trialNeedsCloudRefresh(existing, meta)) {
      throw officialTrialNeedsDownloadError(templateId)
    }

    if (versionMismatch && meta && meta.source !== 'cloud') {
      let rebuilt = draftTrialFromBuiltin(templateId, now)
      rebuilt = preserveCreatedAt(existing, rebuilt)
      rebuilt = renewTrialApp(rebuilt, now)
      await putApp(rebuilt)
      return rebuilt
    }

    let next = renewTrialApp(existing, now)
    if (meta) {
      next = patchTrialMeta(next, {
        version: meta.version,
        source: meta.source,
      })
    }
    await putApp(next)
    return next
  }

  if (!meta) throw new Error(`unknown_official_template:${templateId}`)
  if (meta.source === 'cloud') {
    throw officialTrialNeedsDownloadError(templateId)
  }
  const app = draftTrialFromBuiltin(templateId, now)
  await putApp(app)
  return app
}

/**
 * Install/reuse trial from already-downloaded package bytes (cloud-only packs).
 * Reuses existing trial offline-friendly; refreshes files when version changes.
 */
export async function ensureTrialAppFromPackage(
  meta: OfficialTemplateMeta,
  raw: string,
): Promise<PocketApp> {
  await purgeExpiredTrials()
  const id = trialAppId(meta.id)
  const now = Date.now()
  const existing = await getApp(id)

  if (existing && isTrialApp(existing)) {
    const origin = existing.origin
    const versionMismatch =
      origin?.type === 'official-trial' &&
      origin.templateVersion !== meta.version

    if (versionMismatch) {
      let rebuilt = await draftTrialFromPackage(meta, raw, now, existing)
      rebuilt = renewTrialApp(rebuilt, now)
      await putApp(rebuilt)
      return rebuilt
    }

    const next = patchTrialMeta(renewTrialApp(existing, now), {
      version: meta.version,
      source: 'cloud',
    })
    await putApp(next)
    return next
  }

  const app = await draftTrialFromPackage(meta, raw, now)
  await putApp(app)
  return app
}

/** Delete expired trial apps and clear their storage. Returns purged count. */
export async function purgeExpiredTrials(now = Date.now()): Promise<number> {
  const all = await listApps()
  let count = 0
  for (const app of all) {
    if (!isTrialApp(app)) continue
    const origin = app.origin
    const expired =
      origin?.type === 'official-trial'
        ? isTrialExpired(origin, now)
        : true /* orphan trial__* without origin */
    if (!expired) continue
    await deleteApp(app.id)
    count += 1
  }
  return count
}

/** Template id for a trial row (origin first, else trial__ prefix). */
export function trialTemplateIdFromApp(
  app: Pick<PocketApp, 'id' | 'origin'>,
): string {
  if (app.origin?.type === 'official-trial' && app.origin.templateId.trim()) {
    return app.origin.templateId.trim()
  }
  if (app.id.startsWith(TRIAL_APP_ID_PREFIX)) {
    return app.id.slice(TRIAL_APP_ID_PREFIX.length)
  }
  return ''
}

export interface ResetTrialsResult {
  reset: number
  removed: number
  skipped: number
}

export type ResetOneTrialResult = 'reset' | 'removed' | 'skipped' | 'none'

export interface ResetTrialsIo {
  list: () => Promise<PocketApp[]>
  put: (app: PocketApp) => Promise<unknown>
  remove: (id: string) => Promise<void>
  downloadCloud?: (templateId: string) => Promise<string>
  clearStorage?: (id: string) => Promise<void>
}

async function defaultDownloadCloud(_templateId: string): Promise<string> {
  const { officialAppOpenFileError } = await import('./cloudPackage.ts')
  throw officialAppOpenFileError()
}

const defaultResetIo: ResetTrialsIo = {
  list: listTrialApps,
  put: putApp,
  remove: deleteApp,
  downloadCloud: defaultDownloadCloud,
  clearStorage: clearAppStorage,
}

async function dropTrial(
  appId: string,
  io: ResetTrialsIo,
): Promise<'removed'> {
  await io.remove(appId)
  if (io.clearStorage) await io.clearStorage(appId)
  return 'removed'
}

async function rebuildOneTrial(
  app: PocketApp,
  now: number,
  io: ResetTrialsIo,
): Promise<Exclude<ResetOneTrialResult, 'none'>> {
  const downloadCloud = io.downloadCloud ?? defaultDownloadCloud
  const templateId = trialTemplateIdFromApp(app)
  if (!templateId) return dropTrial(app.id, io)
  const meta = getOfficialTemplate(templateId)
  if (!meta) return dropTrial(app.id, io)
  try {
    let rebuilt: PocketApp
    if (meta.source === 'cloud') {
      const raw = await downloadCloud(templateId)
      rebuilt = await draftTrialFromPackage(meta, raw, now, app)
    } else {
      rebuilt = draftTrialFromBuiltin(templateId, now)
      rebuilt = preserveCreatedAt(app, rebuilt)
    }
    rebuilt = renewTrialApp(rebuilt, now)
    if (io.clearStorage) await io.clearStorage(app.id)
    await io.put(rebuilt)
    return 'reset'
  } catch {
    if (meta.source === 'cloud') return 'skipped'
    return dropTrial(app.id, io)
  }
}

/** Rebuild one trial from current official bytes. Missing → `none`. */
export async function resetTrialToCodeVersion(
  templateId: string,
  now = Date.now(),
  io: ResetTrialsIo = defaultResetIo,
): Promise<ResetOneTrialResult> {
  const id = templateId.trim()
  if (!id) return 'none'
  const trials = await io.list()
  const app = trials.find(
    (row) => isTrialApp(row) && trialTemplateIdFromApp(row) === id,
  )
  if (!app) return 'none'
  return rebuildOneTrial(app, now, io)
}

/**
 * Rebuild trials from current official bytes. Builtin uses the install
 * package; cloud-shelf re-downloads. Unknown ids are removed. Cloud
 * download failures keep the existing trial (skipped). Does not touch
 * official-copy / legacy-preset apps in「我的」; those follow via
 * syncOfficialCopyFromTemplate when the user confirms.
 */
export async function resetTrialsToCodeVersion(
  now = Date.now(),
  io: ResetTrialsIo = defaultResetIo,
): Promise<ResetTrialsResult> {
  const trials = await io.list()
  let reset = 0
  let removed = 0
  let skipped = 0
  for (const app of trials) {
    if (!isTrialApp(app)) continue
    const outcome = await rebuildOneTrial(app, now, io)
    if (outcome === 'reset') reset += 1
    else if (outcome === 'removed') removed += 1
    else skipped += 1
  }
  return { reset, removed, skipped }
}
