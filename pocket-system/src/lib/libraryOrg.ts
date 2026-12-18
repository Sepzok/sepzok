/**
 * Library organization: categories, soft-archive (recycle bin), open usage.
 * listBusinessApps stays "all business apps including archived".
 */
import type { Dispatch, SetStateAction } from 'react'
import type {
  AcceptScan,
  AcceptShare,
  AppIcon,
  CapabilityRequest,
  PocketApp,
  PreferredOrientation,
} from '../types'
import { isPlaceholderAppName } from './appDisplayName.ts'
import { deleteApp, getApp, putApp, touchAppOpen } from './db'
import { writeHomeSnapshot } from './homeSnapshot.ts'
import { isHomeApp, listBusinessApps } from './homes'
import { isTrialApp } from './officialTemplates/trial.ts'
import { collatorLocale, t } from './i18n/runtime.ts'
import { removeRecentAppId } from './recentApps'
import { normalizeThemeColor } from './statusBarTheme.ts'
import { hostStorageGet, hostStorageSet } from './hostStorage.ts'
import { APP_CATEGORIES_KEY } from './storageKeys.ts'

/** Partial package meta patch (library assistant / host organize). */
export type AppMetaPatch = {
  name?: string
  description?: string | null
  preferredOrientation?: PreferredOrientation | null
  themeColor?: string | null
  colorScheme?: 'light' | 'dark' | null
  acceptShare?: AcceptShare | null
  acceptScan?: AcceptScan | null
  acceptKeyboard?: true | null
  requestedCapabilities?: CapabilityRequest[] | null
}

export { APP_CATEGORIES_KEY }

/** Localized label for apps with no category (resolved at call time). */
export function uncategorizedLabel(): string {
  return t('library.category.uncategorized')
}

/**
 * @deprecated Prefer uncategorizedLabel().
 * Kept as a zero-arg alias so call sites / tests can use UNCATEGORIZED_LABEL().
 */
export const UNCATEGORIZED_LABEL = uncategorizedLabel

export function isArchived(app: Pick<PocketApp, 'archivedAt'>): boolean {
  return typeof app.archivedAt === 'number' && app.archivedAt > 0
}

export function normalizeCategoryName(raw: string | undefined | null): string {
  return (raw ?? '').trim().replace(/\s+/g, ' ')
}

function readCategoryDirectory(): string[] {
  try {
    const raw = hostStorageGet(APP_CATEGORIES_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((x): x is string => typeof x === 'string')
      .map(normalizeCategoryName)
      .filter(Boolean)
  } catch {
    return []
  }
}

function writeCategoryDirectory(names: string[]): void {
  const cleaned = [
    ...new Set(names.map(normalizeCategoryName).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, collatorLocale()))
  hostStorageSet(APP_CATEGORIES_KEY, JSON.stringify(cleaned))
  void import('./durableStore/libraryChrome.ts').then((m) =>
    m.schedulePersistLibraryChrome(),
  )
}

/** Ensure category is in the local directory (no-op for empty). */
export function rememberCategory(name: string): void {
  const n = normalizeCategoryName(name)
  if (!n) return
  try {
    const dir = readCategoryDirectory()
    if (dir.includes(n)) return
    writeCategoryDirectory([...dir, n])
  } catch {
    // localStorage unavailable (Node unit tests / restricted contexts)
  }
}

export function removeCategoryFromDirectory(name: string): void {
  const n = normalizeCategoryName(name)
  if (!n) return
  writeCategoryDirectory(readCategoryDirectory().filter((x) => x !== n))
}

/**
 * Chip list = directory ∪ categories present on apps (active or archived).
 */
export function listCategoryNames(apps: PocketApp[]): string[] {
  const fromApps = apps
    .map((a) => normalizeCategoryName(a.category))
    .filter(Boolean)
  return [
    ...new Set([...readCategoryDirectory(), ...fromApps]),
  ].sort((a, b) => a.localeCompare(b, collatorLocale()))
}

export async function listActiveBusinessApps(): Promise<PocketApp[]> {
  const apps = await listBusinessApps()
  return apps.filter((a) => !isArchived(a))
}

export async function listArchivedBusinessApps(): Promise<PocketApp[]> {
  const apps = await listBusinessApps()
  return apps.filter((a) => isArchived(a))
}

export function groupAppsByCategory(
  apps: PocketApp[],
): { category: string; apps: PocketApp[] }[] {
  const uncategorized = uncategorizedLabel()
  const map = new Map<string, PocketApp[]>()
  for (const app of apps) {
    const key = normalizeCategoryName(app.category) || uncategorized
    const list = map.get(key)
    if (list) list.push(app)
    else map.set(key, [app])
  }
  const keys = [...map.keys()].sort((a, b) => {
    if (a === uncategorized) return 1
    if (b === uncategorized) return -1
    return a.localeCompare(b, collatorLocale())
  })
  return keys.map((category) => ({
    category,
    apps: (map.get(category) || []).slice().sort((a, b) => b.updatedAt - a.updatedAt),
  }))
}

export async function setAppCategory(
  ids: string[],
  category: string | undefined,
): Promise<number> {
  const next = normalizeCategoryName(category)
  if (next) rememberCategory(next)
  let count = 0
  for (const id of ids) {
    const app = await getApp(id)
    if (!app || isHomeApp(app)) continue
    const prev = normalizeCategoryName(app.category)
    if (prev === next) continue
    await putApp({
      ...app,
      category: next || undefined,
      updatedAt: Date.now(),
    })
    count += 1
  }
  return count
}

export async function renameCategory(
  from: string,
  to: string,
): Promise<number> {
  const src = normalizeCategoryName(from)
  const dest = normalizeCategoryName(to)
  if (!src) throw new Error(t('library.org.error.missingFromCategory'))
  if (!dest) throw new Error(t('library.org.error.missingToCategory'))
  if (src === dest) return 0
  rememberCategory(dest)
  const apps = await listBusinessApps()
  let count = 0
  for (const listed of apps) {
    if (normalizeCategoryName(listed.category) !== src) continue
    const app = await getApp(listed.id)
    if (!app) continue
    await putApp({
      ...app,
      category: dest,
      updatedAt: Date.now(),
    })
    count += 1
  }
  removeCategoryFromDirectory(src)
  return count
}

export async function archiveApps(ids: string[]): Promise<number> {
  const now = Date.now()
  let count = 0
  for (const id of ids) {
    const app = await getApp(id)
    if (!app || isHomeApp(app) || isArchived(app)) continue
    await putApp({
      ...app,
      archivedAt: now,
      updatedAt: now,
    })
    removeRecentAppId(id)
    count += 1
  }
  return count
}

export async function restoreApps(ids: string[]): Promise<number> {
  let count = 0
  for (const id of ids) {
    const app = await getApp(id)
    if (!app || isHomeApp(app) || !isArchived(app)) continue
    const next: PocketApp = { ...app, updatedAt: Date.now() }
    delete next.archivedAt
    await putApp(next)
    count += 1
  }
  return count
}

/**
 * Hard-delete only apps that are already soft-archived.
 * Throws if any id is missing, is home, or is not archived.
 */
export async function purgeArchivedApps(ids: string[]): Promise<number> {
  if (!ids.length) return 0
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))]
  for (const id of unique) {
    const app = await getApp(id)
    if (!app) throw new Error(t('library.org.error.appNotFound', { id }))
    if (isHomeApp(app)) throw new Error(t('library.org.error.cannotDeleteHome'))
    if (!isArchived(app)) {
      throw new Error(
        t('library.org.error.purgeNotArchived', { name: app.name }),
      )
    }
  }
  for (const id of unique) {
    await deleteApp(id)
    removeRecentAppId(id)
  }
  return unique.length
}

/**
 * Record open usage without bumping updatedAt (library sort stays stable).
 */
export function withRecordedOpen(app: PocketApp, at = Date.now()): PocketApp {
  const next: PocketApp = {
    ...app,
    lastOpenedAt: at,
    openCount: (app.openCount ?? 0) + 1,
    // intentionally keep updatedAt
  }
  if (next.createPending || next.createDraft) {
    delete next.createPending
    delete next.createDraft
  }
  return next
}

/** Pure catalog bump so the launcher “new” mark clears without waiting on refreshApps. */
export function bumpAppOpenInCatalog(
  list: readonly PocketApp[],
  appId: string,
  at = Date.now(),
): PocketApp[] {
  const id = appId.trim()
  if (!id) return list as PocketApp[]
  const i = list.findIndex((app) => app.id === id)
  if (i < 0) return list as PocketApp[]
  const app = list[i]!
  if (isHomeApp(app)) return list as PocketApp[]
  const nextApp = withRecordedOpen(app, at)
  if (nextApp === app) return list as PocketApp[]
  const next = list.slice()
  next[i] = nextApp
  return next
}

/**
 * Sync React catalog + home snapshot after an open is recorded on disk.
 * Callers must setApps; writeHomeSnapshot alone does not emit.
 */
export function applyCatalogAppOpen(
  setApps: Dispatch<SetStateAction<PocketApp[]>>,
  appId: string,
  at = Date.now(),
): void {
  setApps((prev) => {
    const next = bumpAppOpenInCatalog(prev, appId, at)
    if (next !== prev) writeHomeSnapshot(next)
    return next
  })
}

/**
 * Persist open usage (meta-only) then bump the in-memory catalog.
 * Disk first so a concurrent refreshApps cannot reintroduce openCount 0.
 */
export async function recordAppOpenInCatalog(
  setApps: Dispatch<SetStateAction<PocketApp[]>>,
  app: Pick<PocketApp, 'id' | 'role' | 'presetId'>,
  at = Date.now(),
): Promise<void> {
  if (!app.id || isHomeApp(app)) return
  await touchAppOpen(app.id, at)
  applyCatalogAppOpen(setApps, app.id, at)
}

export async function recordAppOpen(appId: string): Promise<void> {
  const app = await getApp(appId)
  if (!app || isHomeApp(app)) return
  // Meta-only — must not rewrite files/chat (disk is source of truth for bodies).
  await touchAppOpen(appId)
}

/**
 * Apply a meta patch onto an app document (pure). Returns null if nothing changed.
 * Callers must have already normalized acceptShare / requestedCapabilities / themeColor.
 */
export function mergeAppMetaPatch(
  app: PocketApp,
  patch: AppMetaPatch,
): PocketApp | null {
  let next: PocketApp = { ...app }
  let changed = false

  if (patch.name !== undefined) {
    const name = patch.name.trim()
    if (name && name !== next.name) {
      next = { ...next, name }
      changed = true
    }
  }
  if (patch.description !== undefined) {
    if (patch.description === null) {
      if (next.description) {
        next = { ...next, description: '' }
        changed = true
      }
    } else {
      const d = patch.description.trim()
      if (d !== next.description) {
        next = { ...next, description: d }
        changed = true
      }
    }
  }
  if (patch.preferredOrientation !== undefined) {
    if (patch.preferredOrientation === null) {
      if (next.preferredOrientation !== undefined) {
        const { preferredOrientation: _, ...rest } = next
        next = rest as PocketApp
        changed = true
      }
    } else if (next.preferredOrientation !== patch.preferredOrientation) {
      next = { ...next, preferredOrientation: patch.preferredOrientation }
      changed = true
    }
  }
  if (patch.themeColor !== undefined) {
    if (patch.themeColor === null) {
      if (next.themeColor !== undefined) {
        const { themeColor: _, ...rest } = next
        next = rest as PocketApp
        changed = true
      }
    } else {
      const tc = normalizeThemeColor(patch.themeColor)
      if (!tc) throw new Error(t('library.org.error.invalidThemeColor'))
      if (next.themeColor !== tc) {
        next = { ...next, themeColor: tc }
        changed = true
      }
    }
  }
  if (patch.colorScheme !== undefined) {
    if (patch.colorScheme === null) {
      if (next.colorScheme !== undefined) {
        const { colorScheme: _, ...rest } = next
        next = rest as PocketApp
        changed = true
      }
    } else if (next.colorScheme !== patch.colorScheme) {
      next = { ...next, colorScheme: patch.colorScheme }
      changed = true
    }
  }
  if (patch.acceptShare !== undefined) {
    if (patch.acceptShare === null) {
      if (next.acceptShare !== undefined) {
        const { acceptShare: _, ...rest } = next
        next = rest as PocketApp
        changed = true
      }
    } else {
      const prev = JSON.stringify(next.acceptShare ?? null)
      const cur = JSON.stringify(patch.acceptShare)
      if (prev !== cur) {
        next = { ...next, acceptShare: patch.acceptShare }
        changed = true
      }
    }
  }
  if (patch.acceptScan !== undefined) {
    if (patch.acceptScan === null) {
      if (next.acceptScan !== undefined) {
        const { acceptScan: _, ...rest } = next
        next = rest as PocketApp
        changed = true
      }
    } else {
      const prev = JSON.stringify(next.acceptScan ?? null)
      const cur = JSON.stringify(patch.acceptScan)
      if (prev !== cur) {
        next = { ...next, acceptScan: patch.acceptScan }
        changed = true
      }
    }
  }
  if (patch.acceptKeyboard !== undefined) {
    if (patch.acceptKeyboard === null) {
      if (next.acceptKeyboard !== undefined) {
        const { acceptKeyboard: _, ...rest } = next
        next = rest as PocketApp
        changed = true
      }
    } else if (next.acceptKeyboard !== patch.acceptKeyboard) {
      next = { ...next, acceptKeyboard: patch.acceptKeyboard }
      changed = true
    }
  }
  if (patch.requestedCapabilities !== undefined) {
    if (patch.requestedCapabilities === null) {
      if (next.requestedCapabilities !== undefined) {
        const { requestedCapabilities: _, ...rest } = next
        next = rest as PocketApp
        changed = true
      }
    } else {
      const prev = JSON.stringify(next.requestedCapabilities ?? null)
      const cur = JSON.stringify(patch.requestedCapabilities)
      if (prev !== cur) {
        next = { ...next, requestedCapabilities: patch.requestedCapabilities }
        changed = true
      }
    }
  }

  if (!changed) return null
  return { ...next, updatedAt: Date.now() }
}

export async function patchAppMeta(
  id: string,
  patch: AppMetaPatch,
): Promise<boolean> {
  const app = await getApp(id)
  if (!app || isHomeApp(app)) return false
  const next = mergeAppMetaPatch(app, patch)
  if (!next) return false
  await putApp(next)
  return true
}

export async function setAppIcon(
  id: string,
  icon: AppIcon | undefined,
): Promise<boolean> {
  const app = await getApp(id)
  if (!app || isHomeApp(app)) return false
  const prev = JSON.stringify(app.icon ?? null)
  const cur = JSON.stringify(icon ?? null)
  if (prev === cur) return false
  const next: PocketApp = { ...app, updatedAt: Date.now() }
  if (icon) next.icon = icon
  else delete next.icon
  await putApp(next)
  return true
}

/** Pure helpers for tests / summaries (no I/O). */
export function filterActiveApps(apps: PocketApp[]): PocketApp[] {
  return apps.filter((a) => !isHomeApp(a) && !isTrialApp(a) && !isArchived(a))
}

/** Home / library apps grid: hide unfinished create discussions. */
export function shouldHideFromLauncher(
  app: Pick<PocketApp, 'createPending' | 'name' | 'lastOpenedAt'>,
): boolean {
  if (app.createPending === true) return true
  if (typeof app.lastOpenedAt === 'number' && app.lastOpenedAt > 0) return false
  return isPlaceholderAppName(app.name)
}

/**
 * Pin / pack / install makes the app a launcher icon.
 * Does not bump openCount — that is only for actually opening the app.
 */
export function withRevealedOnLauncher<T extends PocketApp>(
  app: T,
  at = Date.now(),
): T {
  const needsClear = app.createPending === true || app.createDraft != null
  if (!needsClear && !shouldHideFromLauncher(app)) return app
  const next: T = { ...app }
  if (next.createPending) delete next.createPending
  if (next.createDraft) delete next.createDraft
  if (shouldHideFromLauncher(next)) {
    next.lastOpenedAt = at
  }
  return next
}

/** Pin / pack success reveals; failure leaves the create hidden. */
export function revealOnLauncherIfDelivered<T extends PocketApp>(
  app: T,
  delivered: boolean,
  at = Date.now(),
): T {
  if (!delivered) return app
  return withRevealedOnLauncher(app, at)
}

export async function revealAppOnLauncher(
  appId: string,
  at = Date.now(),
): Promise<PocketApp | null> {
  const id = appId.trim()
  if (!id) return null
  const app = await getApp(id)
  if (!app || isHomeApp(app)) return app
  const next = withRevealedOnLauncher(app, at)
  if (next === app) return app
  await putApp(next)
  return next
}

/** Home / library apps grid: hide unfinished create discussions. */
export function filterLauncherApps(apps: PocketApp[]): PocketApp[] {
  return apps.filter((a) => !shouldHideFromLauncher(a))
}

/**
 * Apps a user sees as launcher icons (not home pages, trials, archived, or
 * unfinished create discussions). Single source for the host assistant's
 * `list_apps` and the home chat's count-based guidance.
 */
export function filterVisibleLauncherApps<T extends PocketApp>(apps: T[]): T[] {
  return filterLauncherApps(filterActiveApps(apps)) as T[]
}

/**
 * While persistLauncherReveal's putApp is still in flight, listApps may still
 * return createPending. Keep the in-memory revealed row so the home icon does
 * not vanish until disk catches up. Never un-hide an archived disk row.
 */
export function preferLauncherRevealInCatalog<T extends PocketApp>(
  prev: readonly T[],
  next: readonly T[],
): T[] {
  if (prev.length === 0) return next as T[]
  const prevById = new Map(prev.map((app) => [app.id, app] as const))
  let changed = false
  const out = next.map((row) => {
    const was = prevById.get(row.id)
    if (!was) return row
    if (isArchived(row)) return row
    if (shouldHideFromLauncher(row) && !shouldHideFromLauncher(was)) {
      changed = true
      const merged: T = { ...row, name: was.name || row.name }
      delete merged.createPending
      delete merged.createDraft
      if (typeof was.lastOpenedAt === 'number') {
        merged.lastOpenedAt = was.lastOpenedAt
      }
      return merged
    }
    return row
  })
  return changed ? out : (next as T[])
}

export function filterArchivedApps(apps: PocketApp[]): PocketApp[] {
  return apps.filter((a) => !isHomeApp(a) && !isTrialApp(a) && isArchived(a))
}
