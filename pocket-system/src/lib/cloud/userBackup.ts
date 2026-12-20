import type {
  AppRestorePoint,
  PocketApp,
  PocketPackage,
  UserSkinRecord,
} from '../../types'
import { isAppRestorePoint } from '../appRestorePoint.ts'
import { toPackage } from '../exportImport.ts'
import {
  getApp,
  getAppStorageSnapshot,
  getPlayPackage,
  getVoxelPackage,
  listAllAlerts,
  listAllReminders,
  putAlert,
  putApp,
  putPlayPackage,
  putVoxelPackage,
  putReminder,
  replaceAppStorage,
  type StoredAlert,
  type StoredReminder,
} from '../db.ts'
import type { AppAccessGrant } from '../appAccess/types.ts'
import { hostSecretGet, hostSecretSet } from '../durableStore/secureKv.ts'
import {
  CONNECTIONS_SECRET_KEY,
  SETTINGS_SECRET_KEY,
} from '../workspace/secrets.ts'
import type { HarnessChatSession, HarnessRule } from '../harness/types.ts'
import type { PocketScene } from '../scene/types.ts'
import type { LibraryChrome } from '../durableStore/types.ts'
import { saveHomePluginId } from '../hostHome.ts'
import { changeLocale } from '../i18n/changeLocale.ts'
import { backupJson, compressBackupText, decompressBackupText } from './backupCodec.ts'
import { isLocale, LOCALE_STORAGE_KEY, readStoredLocale } from '../i18n/storage.ts'
import { loadLayoutId, setLayoutId, tryGetLayoutMeta } from '../layout.ts'
import { loadSpeechIoPrefs, saveSpeechIoPrefs, type SpeechIoPrefs } from '../speech/ioPrefs.ts'
import {
  loadSpeechOnDevicePrefs,
  saveSpeechOnDevicePrefs,
} from '../speech/speechBridge.generated.ts'
import { isSkinId, loadSkinId, setSkinId } from '../skin.ts'
import { t } from '../i18n/runtime.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import {
  rewriteLightAppStorageMap,
  rewriteOfficialAppId,
} from '../officialAppIds.ts'
import {
  containsCloudSessionStorageKey,
  redactCloudSessionStorageKeys,
} from '../diagnostics/redact.ts'
import { filterBackupDoc } from './backupCatalog.ts'

export const USER_BACKUP_FORMAT = 'sepzok-user-backup' as const

export type UserBackupFormat = typeof USER_BACKUP_FORMAT

function isUserBackupFormat(format: unknown): format is UserBackupFormat {
  return format === USER_BACKUP_FORMAT
}

function readHostSecretForBackup(key: string): string | null {
  try {
    return hostSecretGet(key)
  } catch {
    return null
  }
}
/** Must stay aligned with cloud/shared/user-app-backup-store.mjs */
export const USER_BACKUP_MAX_BYTES = 64 * 1024 * 1024

export type UserBackupAppDb = {
  digest?:string
  schemaVersion: number
  collections: Record<string, unknown[]>
  blobs?: Record<string, { mime: string; dataBase64: string }>
}

export type UserBackupAppEntry = {
  package: PocketPackage
  appStorage?: Record<string, string>
  /** Object store (db/ + blobs/) when db-schema.json exists; not a substitute for bag storage alone. */
  appDb?: UserBackupAppDb
  recordData?: 'included' | 'excluded'
  localAppId?: string
  packageKey?: string
  archivedAt?: number | null
  restorePoint?: AppRestorePoint
}

export type UserBackupSpeechChrome = {
  speechAsrPluginId?: string
  speechTtsPluginId?: string
  speechTtsSpeakerByPlugin?: Record<string, string>
  speechTtsEmotionByPlugin?: Record<string, string>
  speechTtsSpeedByPlugin?: Record<string, number>
}

export type UserBackupHostChrome = {
  locale?: string
  skinId?: string
  layoutId?: string
  speechIo?: SpeechIoPrefs
  speech?: UserBackupSpeechChrome
}

export type UserBackupHostSettings = {
  settings?: string
  connections?: string
}

export type UserBackupPlayEntry = {
  appId: string
  b64: string
}

export type UserBackupVoxelEntry = {
  appId: string
  b64: string
  /** Optional integrity metadata; old backups may omit it. */
  contentHash?: string
}

export type UserBackupDocument = {
  format: UserBackupFormat
  version: 1 | 2 | 3 | 4
  exportedAt: string
  deviceHint?: string
  apps: UserBackupAppEntry[]
  scenes?: PocketScene[]
  skins?: UserSkinRecord[]
  playPackages?: UserBackupPlayEntry[]
  voxelPackages?: UserBackupVoxelEntry[]
  harnessSessions?: HarnessChatSession[]
  harnessRules?: HarnessRule[]
  grants?: AppAccessGrant[]
  library?: LibraryChrome
  hostSettings?: UserBackupHostSettings
  hostChrome?: UserBackupHostChrome
  reminders?: StoredReminder[]
  alerts?: StoredAlert[]
  journal?: import('../diagnostics/issueJournal.ts').IssueRecord[]
  gateway?: {
    grants: import('../gateway/types.ts').GatewayGrant[]
    connections?: import('../gateway/types.ts').GatewayConnectionInfo[]
  }
  siblingWorks?: { quoin?: unknown; draw?: unknown; play?: unknown }
}

export type UserBackupProgressPhase =
  | 'app'
  | 'works'
  | 'host'
  | 'compress'
  | 'omit_restore'
  | 'upload'
  | 'download'
  | 'decompress'
  | 'restore_app'
  | 'restore_extra'
  | 'delete'

export type UserBackupProgress = {
  phase: UserBackupProgressPhase
  current?: number
  total?: number
  name?: string
  bytes?: number
}

export type BuildUserBackupOptions = {
  writeAttachment?: (app: number, id: string, bytes: Uint8Array) => Promise<void>
  includeStorage?: boolean
  includeMessages?: boolean
  includeWorks?: boolean
  includeHostSettings?: boolean
  deviceHint?: string
  onProgress?: (ev: UserBackupProgress) => void
  selectedIds?: ReadonlySet<string> | string[] | null
}

export type GzipUserBackupOptions = {
  maxBytes?: number | null
  maxExpandedBytes?:number
  onProgress?: (ev: UserBackupProgress) => void
}

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0)
  })
}

async function reportProgress(
  onProgress: ((ev: UserBackupProgress) => void) | undefined,
  ev: UserBackupProgress,
): Promise<void> {
  onProgress?.(ev)
  await yieldToMain()
}

export function formatBackupSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024)
    return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1)} MB`
  }
  if (bytes >= 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${bytes} B`
}

export function formatUserBackupProgress(ev: UserBackupProgress): string {
  const name = ev.name?.trim() || '—'
  switch (ev.phase) {
    case 'app':
      return t('settings.cloud.backup.progress.app', {
        current: ev.current ?? 0,
        total: ev.total ?? 0,
        name,
      })
    case 'works':
      return t('settings.cloud.backup.progress.works')
    case 'host':
      return t('settings.cloud.backup.progress.host')
    case 'compress':
      return t('settings.cloud.backup.progress.compress')
    case 'omit_restore':
      return t('settings.cloud.backup.progress.omitRestore')
    case 'upload':
      return ev.bytes != null
        ? t('settings.cloud.backup.progress.upload', {
            size: formatBackupSize(ev.bytes),
          })
        : t('settings.cloud.backup.uploading')
    case 'download':
      return t('settings.cloud.backup.progress.download')
    case 'decompress':
      return t('settings.cloud.backup.progress.decompress')
    case 'restore_app':
      return t('settings.cloud.backup.progress.restoreApp', {
        current: ev.current ?? 0,
        total: ev.total ?? 0,
        name,
      })
    case 'restore_extra':
      return t('settings.cloud.backup.progress.restoreExtra')
    case 'delete':
      return t('settings.cloud.backup.progress.delete')
    default: {
      const _never: never = ev.phase
      return _never
    }
  }
}

export function collectHostChromeForBackup(): UserBackupHostChrome {
  const speech = loadSpeechOnDevicePrefs()
  const locale = readStoredLocale()
  const chrome: UserBackupHostChrome = {
    skinId: loadSkinId(),
    layoutId: loadLayoutId(),
    speechIo: loadSpeechIoPrefs(),
    speech: {
      speechAsrPluginId: speech.speechAsrPluginId,
      speechTtsPluginId: speech.speechTtsPluginId,
      speechTtsSpeakerByPlugin: speech.speechTtsSpeakerByPlugin,
      speechTtsEmotionByPlugin: speech.speechTtsEmotionByPlugin,
      speechTtsSpeedByPlugin: speech.speechTtsSpeedByPlugin,
    },
  }
  if (locale) chrome.locale = locale
  return chrome
}

export function applyHostChromeFromBackup(chrome: UserBackupHostChrome): void {
  const e2eLocale =
    typeof document !== 'undefined'
      ? document.documentElement.dataset.pocketE2eLocale
      : ''
  const localeLocked = e2eLocale === 'zh-CN' || e2eLocale === 'en'
  if (chrome.locale && isLocale(chrome.locale) && !localeLocked) {
    try {
      globalThis.localStorage?.setItem(LOCALE_STORAGE_KEY, chrome.locale)
    } catch {
      /* private mode */
    }
    try {
      changeLocale(chrome.locale)
    } catch {
      /* native sync / document */
    }
  }
  if (chrome.skinId && isSkinId(chrome.skinId)) {
    try {
      setSkinId(chrome.skinId)
    } catch {
      /* invalid / storage */
    }
  }
  const layout = tryGetLayoutMeta(chrome.layoutId)
  if (layout) {
    setLayoutId(layout.id)
    saveHomePluginId(layout.homePluginId)
  }
  if (chrome.speechIo) saveSpeechIoPrefs(chrome.speechIo)
  if (chrome.speech) {
    saveSpeechOnDevicePrefs({
      speechAsrPluginId: chrome.speech.speechAsrPluginId,
      speechTtsPluginId: chrome.speech.speechTtsPluginId,
      speechTtsSpeakerByPlugin: chrome.speech.speechTtsSpeakerByPlugin,
      speechTtsEmotionByPlugin: chrome.speech.speechTtsEmotionByPlugin,
      speechTtsSpeedByPlugin: chrome.speech.speechTtsSpeedByPlugin,
    })
  }
}

function withBackupAppFields(
  app: PocketApp,
  entry: UserBackupAppEntry,
): PocketApp {
  let next = app
  let changed = false
  if (isAppRestorePoint(entry.restorePoint)) {
    next = {
      ...next,
      restorePoint: entry.restorePoint,
      restorePointAt: entry.restorePoint.createdAt,
    }
    changed = true
  }
  if (Object.prototype.hasOwnProperty.call(entry, 'archivedAt')) {
    const archivedAt = entry.archivedAt
    if (typeof archivedAt === 'number' && archivedAt > 0) {
      if (next.archivedAt !== archivedAt) {
        next = { ...next, archivedAt }
        changed = true
      }
    } else if (next.archivedAt) {
      const { archivedAt: _drop, ...rest } = next
      next = rest
      changed = true
    }
  }
  return changed ? next : app
}

async function persistBackupAppExtras(
  app: PocketApp,
  entry: UserBackupAppEntry,
): Promise<void> {
  const next = withBackupAppFields(app, entry)
  if (next === app) return
  await putApp(next)
}

export async function buildUserBackup(
  apps: PocketApp[],
  options: BuildUserBackupOptions = {},
): Promise<UserBackupDocument> {
  const includeStorage = options.includeStorage !== false
  const includeMessages = options.includeMessages !== false
  const onProgress = options.onProgress
  const entries: UserBackupAppEntry[] = []
  for (let i = 0; i < apps.length; i += 1) {
    const app = apps[i]!
    await reportProgress(onProgress, {
      phase: 'app',
      current: i + 1,
      total: apps.length,
      name: app.name,
    })
    const fullApp = (await getApp(app.id, { restorePoint: true })) || app
    const pkg = toPackage(fullApp)
    if (!includeMessages) {
      pkg.app = { ...pkg.app, messages: [] }
    }
    /** @type {UserBackupAppEntry} */
    const entry: UserBackupAppEntry = {
      package: pkg,
      localAppId: fullApp.id,
      packageKey: fullApp.packageKey,
    }
    entry.archivedAt =
      typeof fullApp.archivedAt === 'number' && fullApp.archivedAt > 0
        ? fullApp.archivedAt
        : null
    if (includeStorage) {
      entry.appStorage = await getAppStorageSnapshot(fullApp.id)
    }
    if (Object.prototype.hasOwnProperty.call(fullApp.files,'db-schema.json')) {
      entry.recordData = includeStorage ? 'included' : 'excluded'
      if (includeStorage) {
        const { durableTreeIfReady,isTransientTree } = await import('../durableStore/runtime.ts')
        const tree = await durableTreeIfReady()
        if (!tree || isTransientTree(tree)) throw Error('应用数据暂时无法读取')
        const data = await tree.exportAppDbBackup(fullApp.id, fullApp.files,
          options.writeAttachment ? (id, bytes) => options.writeAttachment!(entries.length, id, bytes) : undefined)
        if (!data) throw Error('应用数据备份不完整')
        entry.appDb = data
      }
    }
    if (fullApp.restorePoint && isAppRestorePoint(fullApp.restorePoint)) {
      entry.restorePoint = fullApp.restorePoint
    }
    entries.push(entry)
  }
  const includeWorks = options.includeWorks !== false
  const includeHostSettings = options.includeHostSettings === true
  if (includeWorks) {
    await reportProgress(onProgress, { phase: 'works' })
  }
  const doc: UserBackupDocument = {
    format: USER_BACKUP_FORMAT,
    version: entries.some(entry=>entry.recordData) ? 4 : 3,
    exportedAt: new Date().toISOString(),
    deviceHint: options.deviceHint,
    apps: entries,
  }
  if (includeWorks) {
    const { listScenes } = await import('../scene/sceneDb.ts')
    const { listUserSkinRecords } = await import('../db.ts')
    const { listHarnessSessions, listHarnessRules } = await import('../harness/store.ts')
    const { listAppAccessGrants } = await import('../appAccess/store.ts')
    const { APP_CATEGORIES_KEY } = await import('../libraryOrg.ts')
    const { RECENT_APPS_KEY } = await import('../recentApps.ts')
    const { LAST_SESSION_KEY } = await import('../lastSession.ts')
    doc.scenes = await listScenes()
    doc.skins = await listUserSkinRecords()
    doc.harnessSessions = await listHarnessSessions()
    doc.harnessRules = await listHarnessRules()
    doc.grants = await listAppAccessGrants()
    const playPackages: UserBackupPlayEntry[] = []
    const voxelPackages: UserBackupVoxelEntry[] = []
    for (const app of apps) {
      const buf = await getPlayPackage(app.id)
      if (!buf) continue
      playPackages.push({ appId: app.id, b64: bytesToB64(new Uint8Array(buf)) })
    }
    if (playPackages.length) doc.playPackages = playPackages
    for (const app of apps) {
      const buf = await getVoxelPackage(app.id)
      if (!buf) continue
      voxelPackages.push({ appId: app.id, b64: bytesToB64(new Uint8Array(buf)) })
    }
    if (voxelPackages.length) doc.voxelPackages = voxelPackages
    const reminders = await listAllReminders()
    const alerts = await listAllAlerts()
    if (reminders.length) doc.reminders = reminders
    if (alerts.length) doc.alerts = alerts
    let categories: string[] = []
    let recentAppIds: string[] = []
    try {
      const raw = hostStorageGet(APP_CATEGORIES_KEY)
      const parsed = raw ? JSON.parse(raw) : []
      categories = Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : []
    } catch {
      categories = []
    }
    try {
      const raw = hostStorageGet(RECENT_APPS_KEY)
      const parsed = raw ? JSON.parse(raw) : []
      recentAppIds = Array.isArray(parsed)
        ? parsed.filter((x) => typeof x === 'string')
        : []
    } catch {
      recentAppIds = []
    }
    doc.library = {
      categories,
      recentAppIds,
      lastSession: hostStorageGet(LAST_SESSION_KEY),
    }
    const { loadIconOrder } = await import('../library/iconOrder.ts')
    const iconOrder = loadIconOrder()
    if (iconOrder.length) doc.library.iconOrder = iconOrder
    const { listFavoriteAppIds } = await import('../library/favoriteApps.ts')
    const favoriteAppIds = listFavoriteAppIds()
    if (favoriteAppIds.length) doc.library.favoriteAppIds = favoriteAppIds
    const { loadHomeBrowseMode } = await import('../library/homeBrowseMode.ts')
    doc.library.homeBrowseMode = loadHomeBrowseMode()
  }
  await reportProgress(onProgress, { phase: 'host' })
  if (includeHostSettings) {
    const settings = readHostSecretForBackup(SETTINGS_SECRET_KEY)
    const connections = readHostSecretForBackup(CONNECTIONS_SECRET_KEY)
    if (settings || connections) {
      doc.hostSettings = {
        ...(settings ? { settings } : {}),
        ...(connections ? { connections } : {}),
      }
    }
  }
  doc.hostChrome = collectHostChromeForBackup()
  try {
    const { listIssues } = await import('../diagnostics/issueJournal.ts')
    const journal = listIssues()
    if (journal.length) doc.journal = journal
  } catch {
    /* journal optional */
  }
  try {
    const { fetchGatewayConfig } = await import('../gateway/client.ts')
    const cfg = await fetchGatewayConfig()
    const grants = Array.isArray(cfg?.grants) ? cfg.grants : []
    const connections = Array.isArray(cfg?.connections)
      ? cfg.connections.map((c) => {
          const { credentialRef: _drop, ...rest } = c
          return rest
        })
      : []
    if (grants.length || connections.length) {
      doc.gateway = { grants, connections }
    }
  } catch {
    /* no native gateway */
  }
  const selected = options.selectedIds
    ? options.selectedIds instanceof Set
      ? options.selectedIds
      : new Set(options.selectedIds)
    : null
  const next =
    selected && selected.size
      ? (filterBackupDoc(doc, selected) as UserBackupDocument)
      : doc
  return prepareUserBackup(next)
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(bin)
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i)
  return out
}

export class UserBackupSessionTokenError extends Error {
  readonly code = 'user_backup_session_tokens'
  constructor() {
    super(t('settings.cloud.backup.sessionTokens'))
    this.name = 'UserBackupSessionTokenError'
  }
}

function tryParseJson(text: string): unknown {
  const trimmed = text.trim()
  if (!trimmed || (trimmed[0] !== '{' && trimmed[0] !== '[')) return undefined
  try {
    return JSON.parse(trimmed)
  } catch {
    return undefined
  }
}

function isAppFileMap(path: string[], key: string): boolean {
  if (key !== 'files') return false
  return path.includes('restorePoint') || (path.includes('package') && path.includes('app'))
}

function stripCloudSessionSecretsInString(text: string): string {
  const parsed = tryParseJson(text)
  if (parsed !== undefined) {
    return JSON.stringify(sanitizeCloudSessionValue(parsed, []))
  }
  return redactCloudSessionStorageKeys(text)
}

function sanitizeCloudSessionValue(value: unknown, path: string[]): unknown {
  if (typeof value === 'string') return stripCloudSessionSecretsInString(value)
  if (Array.isArray(value)) {
    return value.map((item, index) =>
      sanitizeCloudSessionValue(item, [...path, String(index)]),
    )
  }
  if (!value || typeof value !== 'object') return value
  const out: Record<string, unknown> = {}
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (containsCloudSessionStorageKey(key)) continue
    if (isAppFileMap(path, key) || (key==='appDb' && path.length===2 && path[0]==='apps')) {
      out[key] = child
      continue
    }
    out[key] = sanitizeCloudSessionValue(child, [...path, key])
  }
  return out
}

/** Drop leaked session storage keys; leave app source files untouched. */
export function sanitizeUserBackup(doc: UserBackupDocument): UserBackupDocument {
  return sanitizeCloudSessionValue(doc, []) as UserBackupDocument
}

// Pieces only meet at JSON punctuation, never inside a key or a value.
function* checkedBackupJson(doc: UserBackupDocument) {
  for (const piece of backupJson(doc)) {
    if (containsCloudSessionStorageKey(piece)) throw new UserBackupSessionTokenError()
    yield piece
  }
}

export function assertNoSessionTokens(doc: UserBackupDocument): void {
  for (const _piece of checkedBackupJson(doc)) { /* validate without retaining the document text */ }
}

function prepareUserBackup(doc: UserBackupDocument): UserBackupDocument {
  const clean = sanitizeUserBackup(doc)
  assertNoSessionTokens(clean)
  return clean
}

export function parseUserBackup(raw: string | ArrayBuffer | Uint8Array): UserBackupDocument {
  let text: string
  if (typeof raw === 'string') {
    text = raw
  } else {
    const bytes = raw instanceof ArrayBuffer ? new Uint8Array(raw) : raw
    if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
      throw new Error('gzip backup must be decompressed before parseUserBackup')
    }
    text = new TextDecoder().decode(bytes)
  }
  const data = JSON.parse(text) as UserBackupDocument
  if (
    !isUserBackupFormat(data.format) ||
    (data.version !== 1 && data.version !== 2 && data.version !== 3 && data.version !== 4)
  ) {
    throw new Error('unrecognized user backup format')
  }
  if (!Array.isArray(data.apps)) {
    throw new Error('user backup missing apps')
  }
  return data
}

export class UserBackupTooLargeError extends Error {
  readonly code = 'user_backup_too_large'
  constructor(limitBytes = USER_BACKUP_MAX_BYTES) {
    const limitMb = Math.round(limitBytes / (1024 * 1024))
    super(t('settings.cloud.backup.tooLarge', { limit: String(limitMb) }))
    this.name = 'UserBackupTooLargeError'
  }
}

export function assertUserBackupSize(body: Uint8Array): void {
  if (body.length > USER_BACKUP_MAX_BYTES) {
    throw new UserBackupTooLargeError()
  }
}

export function omitBackupRestorePoints(doc: UserBackupDocument): {
  doc: UserBackupDocument
  omitted: number
} {
  let omitted = 0
  const apps = doc.apps.map((entry) => {
    if (!entry.restorePoint) return entry
    omitted += 1
    const { restorePoint: _point, ...rest } = entry
    return rest
  })
  return omitted ? { doc: { ...doc, apps }, omitted } : { doc, omitted: 0 }
}

async function gzipUserBackupUnchecked(
  doc: UserBackupDocument,
  opts: GzipUserBackupOptions = {},
): Promise<{
  body: Uint8Array
  sha256: string
}> {
  const clean = sanitizeUserBackup(doc)
  await reportProgress(opts.onProgress, { phase: 'compress' })
  const body = await compressBackupText(checkedBackupJson(clean), (size) => {
    if (opts.maxExpandedBytes != null && size > opts.maxExpandedBytes)
      throw new UserBackupTooLargeError(opts.maxExpandedBytes)
  })
  const digest = await crypto.subtle.digest('SHA-256', body)
  const sha256 = [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
  return { body, sha256 }
}

export async function gzipUserBackup(
  doc: UserBackupDocument,
  opts: GzipUserBackupOptions = {},
): Promise<{
  body: Uint8Array
  sha256: string
}> {
  const packed = await gzipUserBackupUnchecked(doc, opts)
  const cap = opts.maxBytes === undefined ? USER_BACKUP_MAX_BYTES : opts.maxBytes
  if (cap != null && packed.body.length > cap) {
    throw new UserBackupTooLargeError(cap)
  }
  return packed
}

/** Pack for the cloud cap: keep current apps; drop previous versions only if needed. */
export async function packUserBackup(
  doc: UserBackupDocument,
  opts: GzipUserBackupOptions = {},
): Promise<{
  body: Uint8Array
  sha256: string
  omittedRestorePointCount: number
}> {
  const cap = opts.maxBytes === undefined ? USER_BACKUP_MAX_BYTES : opts.maxBytes
  const packed = await gzipUserBackupUnchecked(doc, { onProgress: opts.onProgress })
  if (cap == null || packed.body.length <= cap) {
    return { ...packed, omittedRestorePointCount: 0 }
  }
  const { doc: slim, omitted } = omitBackupRestorePoints(doc)
  if (!omitted) throw new UserBackupTooLargeError(cap)
  await reportProgress(opts.onProgress, { phase: 'omit_restore' })
  const retry = await gzipUserBackupUnchecked(slim, { onProgress: opts.onProgress })
  if (retry.body.length <= cap) {
    return { ...retry, omittedRestorePointCount: omitted }
  }
  throw new UserBackupTooLargeError(cap)
}

export async function gunzipToText(body: ArrayBuffer | Uint8Array): Promise<string> {
  const input = body instanceof Uint8Array ? body : new Uint8Array(body)
  if (input.length < 2 || input[0] !== 0x1f || input[1] !== 0x8b) {
    return new TextDecoder().decode(input)
  }
  return decompressBackupText(input)
}

export async function restoreUserBackup(
  doc: UserBackupDocument,
  deps: {
    installOrUpdateFromPackage: (
      pkg: PocketPackage,
      opts?: { preferredId?: string; replaceExisting?: boolean },
    ) => Promise<{ app: PocketApp; updated: boolean }>
    clearAppStorage: (appId: string) => Promise<void>
    applyAppStorageMutation: (
      appId: string,
      mutation: { method: 'setItem'; key: string; value: string },
    ) => Promise<void>
    onProgress?: (ev: UserBackupProgress) => void
  },
): Promise<{ restored: number }> {
  let restored = 0
  const idMap = new Map<string, string>()
  const restoreTotal = doc.apps.filter((entry) => entry.package).length
  for (const entry of doc.apps) {
    if (!entry.package) continue
    await reportProgress(deps.onProgress, {
      phase: 'restore_app',
      current: restored + 1,
      total: restoreTotal,
      name: entry.package.app.name,
    })
    const hasDb=Object.prototype.hasOwnProperty.call(entry.package.app.files,'db-schema.json')
    if (doc.version===4 && hasDb && !['included','excluded'].includes(entry.recordData ?? '')) throw Error('缺少应用记录清单')
    if ((entry.recordData==='included' && !entry.appDb) || (entry.recordData==='excluded' && entry.appDb)) throw Error('应用记录清单不一致')
    let dbTree
    let snapshot
    if (entry.appDb) {
      const {prepareRestoreSnapshot}=await import('../durableStore/appDbTree.ts')
      const {isLegacyBackupEntry}=await import('./backupBundle.ts')
      snapshot = await prepareRestoreSnapshot(entry.package.app.files, entry.appDb, doc.version === 4 && !isLegacyBackupEntry(entry))
      const {durableTreeIfReady,isTransientTree}=await import('../durableStore/runtime.ts')
      dbTree=await durableTreeIfReady()
      if (!dbTree || isTransientTree(dbTree)) throw Error('应用数据暂时无法恢复')
    }
    let preferredId=rewriteOfficialAppId(entry.localAppId || '') || entry.localAppId
    let journal
    if (hasDb) {
      const {durableTreeIfReady,isTransientTree}=await import('../durableStore/runtime.ts')
      const tree=dbTree ?? await durableTreeIfReady()
      if(!tree || isTransientTree(tree))throw Error('应用数据暂时无法恢复')
      const {findExistingByIdentity}=await import('../appsDedupe.ts')
      const existing=findExistingByIdentity(await tree.listApps(),entry.package.app)
      preferredId=existing?.id || preferredId || crypto.randomUUID()
      if(entry.appDb) {
        const {beginRecordRestore}=await import('../durableStore/recordRestore.ts')
        journal=await beginRecordRestore(tree,preferredId)
      } else if(await tree.vfs.exists('apps/'+preferredId+'/db/meta.json')) {
        // An excluded or older backup cannot silently change the live schema.
        await tree.exportAppDbBackup(preferredId,entry.package.app.files, async () => {})
      }
    }
    try {
      const { app } = await deps.installOrUpdateFromPackage(entry.package, {
        preferredId,replaceExisting:true,
      })
      if(journal && app.id!==preferredId)throw Error('恢复目标应用不匹配')
      if (entry.localAppId) {
        idMap.set(entry.localAppId, app.id)
        idMap.set(rewriteOfficialAppId(entry.localAppId), app.id)
      }
      idMap.set(app.id, app.id)
      if (entry.appStorage && typeof entry.appStorage === 'object') {
        await replaceAppStorage(app.id,rewriteLightAppStorageMap(entry.appStorage) || entry.appStorage)
      }
      await persistBackupAppExtras(app, entry)
      if (snapshot && dbTree && journal) {
        await dbTree.importAppDbBackup(app.id, snapshot, journal)
        await journal.finish()
      }
    } catch(error) {
      if(!journal || !await journal.cancel())throw error
    }
    restored += 1
  }
  const hasExtras =
    (Array.isArray(doc.playPackages) && doc.playPackages.length > 0) ||
    (Array.isArray(doc.voxelPackages) && doc.voxelPackages.length > 0) ||
    (Array.isArray(doc.scenes) && doc.scenes.length > 0) ||
    (Array.isArray(doc.skins) && doc.skins.length > 0) ||
    (Array.isArray(doc.harnessSessions) && doc.harnessSessions.length > 0) ||
    (Array.isArray(doc.harnessRules) && doc.harnessRules.length > 0) ||
    (Array.isArray(doc.grants) && doc.grants.length > 0) ||
    Boolean(doc.library) ||
    Boolean(doc.hostSettings) ||
    Boolean(doc.hostChrome) ||
    (Array.isArray(doc.reminders) && doc.reminders.length > 0) ||
    (Array.isArray(doc.alerts) && doc.alerts.length > 0)
  if (hasExtras) {
    await reportProgress(deps.onProgress, { phase: 'restore_extra' })
  }
  if (Array.isArray(doc.playPackages)) {
    for (const row of doc.playPackages) {
      if (!row?.appId || typeof row.b64 !== 'string') continue
      const destId = idMap.get(row.appId) || row.appId
      const bytes = b64ToBytes(row.b64)
      const play = new ArrayBuffer(bytes.byteLength)
      new Uint8Array(play).set(bytes)
      await putPlayPackage(destId, play)
    }
  }
  if (Array.isArray(doc.voxelPackages)) {
    const { inspectPvox } = await import('sepzok-voxel/world')
    for (const row of doc.voxelPackages) {
      if (!row?.appId || typeof row.b64 !== 'string') continue
      const destId = idMap.get(row.appId) || row.appId
      const bytes = b64ToBytes(row.b64)
      inspectPvox(bytes)
      const voxel = new ArrayBuffer(bytes.byteLength)
      new Uint8Array(voxel).set(bytes)
      await putVoxelPackage(destId, voxel)
    }
  }
  if (Array.isArray(doc.scenes)) {
    const { putScene } = await import('../scene/sceneDb.ts')
    for (const scene of doc.scenes) {
      if (!scene?.id) continue
      const homeAppId = scene.homeAppId
        ? rewriteOfficialAppId(
            idMap.get(scene.homeAppId) || scene.homeAppId,
          )
        : scene.homeAppId
      await putScene({ ...scene, homeAppId })
    }
  }
  if (Array.isArray(doc.skins)) {
    const { putUserSkinRecord } = await import('../db.ts')
    for (const skin of doc.skins) {
      if (skin?.id) await putUserSkinRecord(skin)
    }
  }
  if (Array.isArray(doc.harnessSessions)) {
    const { putHarnessSession } = await import('../harness/store.ts')
    for (const session of doc.harnessSessions) {
      if (!session?.id) continue
      await putHarnessSession({
        ...session,
        appId: idMap.get(session.appId) || session.appId,
      })
    }
  }
  if (Array.isArray(doc.harnessRules)) {
    const { putHarnessRule } = await import('../harness/store.ts')
    for (const rule of doc.harnessRules) {
      if (!rule?.id) continue
      await putHarnessRule({
        ...rule,
        sourceAppId: rule.sourceAppId
          ? idMap.get(rule.sourceAppId) || rule.sourceAppId
          : rule.sourceAppId,
      })
    }
  }
  if (Array.isArray(doc.grants)) {
    const { upsertAppAccessGrant } = await import('../appAccess/store.ts')
    const { appAccessGrantId } = await import('../appAccess/types.ts')
    for (const grant of doc.grants) {
      if (!grant?.targetAppId) continue
      const targetAppId = idMap.get(grant.targetAppId) || grant.targetAppId
      await upsertAppAccessGrant({
        ...grant,
        targetAppId,
        id: appAccessGrantId(targetAppId),
      })
    }
  }
  if (doc.library) {
    const { APP_CATEGORIES_KEY } = await import('../libraryOrg.ts')
    const { RECENT_APPS_KEY } = await import('../recentApps.ts')
    const { LAST_SESSION_KEY } = await import('../lastSession.ts')
    if (Array.isArray(doc.library.categories)) {
      hostStorageSet(APP_CATEGORIES_KEY, JSON.stringify(doc.library.categories))
    }
    if (Array.isArray(doc.library.recentAppIds)) {
      const recent = doc.library.recentAppIds.map(
        (id) => idMap.get(id) || rewriteOfficialAppId(id) || id,
      )
      hostStorageSet(RECENT_APPS_KEY, JSON.stringify(recent))
    }
    if (typeof doc.library.lastSession === 'string') {
      hostStorageSet(LAST_SESSION_KEY, doc.library.lastSession)
    }
    if (Array.isArray(doc.library.iconOrder) && doc.library.iconOrder.length > 0) {
      const { hydrateIconOrder } = await import('../library/iconOrder.ts')
      hydrateIconOrder(
        doc.library.iconOrder.map(
          (id) => idMap.get(id) || rewriteOfficialAppId(id) || id,
        ),
      )
    }
    if (Array.isArray(doc.library.favoriteAppIds)) {
      const { hydrateFavoriteAppIds } = await import('../library/favoriteApps.ts')
      hydrateFavoriteAppIds(
        doc.library.favoriteAppIds.map(
          (id) => idMap.get(id) || rewriteOfficialAppId(id) || id,
        ),
      )
    }
    if (
      doc.library.homeBrowseMode === 'chrono' ||
      doc.library.homeBrowseMode === 'category'
    ) {
      const { saveHomeBrowseMode } = await import('../library/homeBrowseMode.ts')
      saveHomeBrowseMode(doc.library.homeBrowseMode)
    }
    const { persistLibraryChrome } = await import('../durableStore/libraryChrome.ts')
    await persistLibraryChrome()
  }
  if (doc.hostSettings?.settings) {
    try {
      hostSecretSet(SETTINGS_SECRET_KEY, doc.hostSettings.settings)
    } catch {
      /* native allowlist / private mode */
    }
  }
  if (doc.hostSettings?.connections) {
    try {
      hostSecretSet(CONNECTIONS_SECRET_KEY, doc.hostSettings.connections)
    } catch {
      /* native allowlist / private mode */
    }
  }
  if (doc.hostChrome) applyHostChromeFromBackup(doc.hostChrome)
  if (Array.isArray(doc.journal) && doc.journal.length) {
    const { restoreIssueJournal } = await import('../diagnostics/issueJournal.ts')
    restoreIssueJournal(doc.journal)
  }
  if (doc.gateway?.grants?.length) {
    try {
      const { upsertGatewayGrant } = await import('../gateway/client.ts')
      const { rewriteOfficialConnectionId } = await import(
        '../capability/officialConnectionIds.ts'
      )
      for (const grant of doc.gateway.grants) {
        if (!grant) continue
        await upsertGatewayGrant({
          ...grant,
          connectionId: rewriteOfficialConnectionId(grant.connectionId),
        })
      }
    } catch {
      /* unpaired / web preview: skip grants, do not fail the restore */
    }
  }
  if (Array.isArray(doc.reminders)) {
    const { scheduleReminder } = await import('../reminders.ts')
    for (const row of doc.reminders) {
      if (!row?.id || !row.appId) continue
      const appId = idMap.get(row.appId) || rewriteOfficialAppId(row.appId) || row.appId
      try {
        await scheduleReminder(appId, {
          id: row.id,
          at: row.fireAt,
          title: row.title,
          body: row.body,
          tag: row.tag,
          vibrate: row.vibrate,
          mode: row.mode,
        })
      } catch {
        await putReminder({ ...row, appId })
      }
    }
  }
  if (Array.isArray(doc.alerts)) {
    const { scheduleAlert } = await import('../alerts.ts')
    for (const row of doc.alerts) {
      if (!row?.id || !row.appId) continue
      const appId = idMap.get(row.appId) || rewriteOfficialAppId(row.appId) || row.appId
      try {
        await scheduleAlert(appId, {
          id: row.id,
          at: row.fireAt,
          title: row.title,
          body: row.body,
          tag: row.tag,
          vibrate: row.vibrate,
          sound: row.sound,
        })
      } catch {
        await putAlert({ ...row, appId })
      }
    }
  }
  return { restored }
}
