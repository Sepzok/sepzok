import { PERSONAL_WEB } from './personalWeb.ts'
import { withStoredName } from './appNames'
import type { PocketApp, PocketPackage } from '../types'
import { writeInPlaceAppUpdate } from './appRestorePoint'
import { normalizeAppIcon } from './appIcons/catalog'
import { deleteApp, getApp, listApps, putApp } from './db'
import {
  derivedUserPackageKey,
  normalizeColorScheme,
  normalizePreferredOrientation,
  normalizeThemeColor,
  packageToApp,
} from './exportImport'
import { declareDetectedHostCapabilityUse } from './hostCapabilityDeclaration'
import { decideIncomingPackApply } from './extensibility/compare.ts'
import type { IncomingPackApply } from './extensibility/compare.ts'
import { normalizePorts } from './scene/payloads'
import { hostStorageGet, hostStorageSet } from './hostStorage.ts'
import { readAppliedWorkspaceId, workspaceScopedFlagKey } from './workspace/id.ts'

export type InstallFromPackageOpts = {
  preferredId?: string
  /** Backup / repair: write even if incoming is older or incomparable. */
  replaceExisting?: boolean
}

export type InstallFromPackageResult = {
  app: PocketApp
  updated: boolean
  skipped?: Exclude<IncomingPackApply, 'apply'>
}

/** Identity key for merge/dedupe: packageKey preferred, else presetId. */
export function appIdentityKey(app: {
  packageKey?: string
  presetId?: string
}): string | null {
  const pk = app.packageKey?.trim()
  if (pk) return `pk:${pk}`
  const preset = app.presetId?.trim()
  if (preset) return `preset:${preset}`
  return null
}

/** Ids to delete when collapsing identity duplicates (keep newest updatedAt). */
export function planDedupeRemovals(apps: PocketApp[]): string[] {
  const groups = new Map<string, PocketApp[]>()
  for (const app of apps) {
    const key = appIdentityKey(app)
    if (!key) continue
    const list = groups.get(key) || []
    list.push(app)
    groups.set(key, list)
  }
  const removedIds: string[] = []
  for (const group of groups.values()) {
    if (group.length < 2) continue
    group.sort((a, b) => b.updatedAt - a.updatedAt || b.createdAt - a.createdAt)
    for (const dupe of group.slice(1)) {
      removedIds.push(dupe.id)
    }
  }
  return removedIds
}

export function findExistingByIdentity(
  apps: PocketApp[],
  identity: { packageKey?: string; presetId?: string },
): PocketApp | undefined {
  const incomingPk = identity.packageKey?.trim()
  if (incomingPk) {
    const byDerivedId = apps.find(
      (a) =>
        !a.packageKey?.trim() && derivedUserPackageKey(a.id) === incomingPk,
    )
    if (byDerivedId) return byDerivedId
  }
  const key = appIdentityKey(identity)
  if (!key) return undefined
  return apps.find((a) => appIdentityKey(a) === key)
}

export function mergePackageOntoApp(
  existing: PocketApp,
  pkg: PocketPackage,
): PocketApp {
  const fromPkg = packageToApp(pkg, false)
  return {
    ...existing,
    name: pkg.app.name,
    description: pkg.app.description || '',
    files: pkg.app.files,
    entry: pkg.app.entry || existing.entry || 'index.html',
    role: pkg.app.role === 'home' ? 'home' : existing.role === 'home' ? 'home' : 'app',
    presetId: pkg.app.presetId ?? existing.presetId,
    packageKey:
      typeof pkg.app.packageKey === 'string' && pkg.app.packageKey.trim()
        ? pkg.app.packageKey.trim()
        : existing.packageKey,
    packageVersion:
      typeof pkg.app.packageVersion === 'string' &&
      pkg.app.packageVersion.trim()
        ? pkg.app.packageVersion.trim()
        : existing.packageVersion,
    ports: normalizePorts(pkg.app.ports) ?? existing.ports,
    recordContractVersion:fromPkg.recordContractVersion,
    recordDeclaration:fromPkg.recordDeclaration,
    requestedCapabilities: (() => {
      if(fromPkg.recordDeclaration==='cleared') return []
      const declared =
        pkg.app.requestedCapabilities ?? existing.requestedCapabilities
      return declareDetectedHostCapabilityUse(pkg.app.files, declared)
    })(),
    acceptShare: fromPkg.acceptShare ?? existing.acceptShare,
    acceptScan: fromPkg.acceptScan ?? existing.acceptScan,
    acceptKeyboard: fromPkg.acceptKeyboard ?? existing.acceptKeyboard,
    quickActions: fromPkg.quickActions ?? existing.quickActions,
    homeWidget: fromPkg.homeWidget ?? existing.homeWidget,
    preferredOrientation:
      normalizePreferredOrientation(pkg.app.preferredOrientation) ??
      existing.preferredOrientation,
    themeColor:
      normalizeThemeColor(pkg.app.themeColor) ?? existing.themeColor,
    colorScheme:
      normalizeColorScheme(pkg.app.colorScheme) ?? existing.colorScheme,
    icon: normalizeAppIcon(pkg.app.icon) ?? existing.icon,
    category:
      typeof pkg.app.category === 'string' && pkg.app.category.trim()
        ? pkg.app.category.trim()
        : existing.category,
    createPrompt: fromPkg.createPrompt ?? existing.createPrompt,
    appSpec: fromPkg.appSpec ?? existing.appSpec,
    // OAP annex: replace from package; omit clears prior bags (no sticky config).
    openAppAnnex: fromPkg.openAppAnnex,
    updatedAt: Date.now(),
    restorePoint: undefined,
  }
}

/**
 * Install a package, updating an existing app with the same packageKey/presetId
 * instead of creating a duplicate.
 */
export async function installOrUpdateFromPackage(
  pkg: PocketPackage,
  opts?: InstallFromPackageOpts,
): Promise<InstallFromPackageResult> {
  if (PERSONAL_WEB) throw new Error('External packages are unavailable')
  const apps = await listApps()
  const existing = findExistingByIdentity(apps, pkg.app)
  if (existing) {
    return writeOrSkipExisting(existing, pkg, opts)
  }
  const preferredId = opts?.preferredId?.trim()
  if (preferredId) {
    const byId = apps.find((a) => a.id === preferredId)
    if (byId) {
      return writeOrSkipExisting(byId, pkg, opts)
    }
    const app = packageToApp(
      { ...pkg, app: { ...pkg.app, id: preferredId } },
      false,
    )
    return { app: withStoredName(app, await putApp(app)), updated: false }
  }
  const app = packageToApp(pkg, true)
  return { app: withStoredName(app, await putApp(app)), updated: false }
}

async function writeOrSkipExisting(
  existing: PocketApp,
  pkg: PocketPackage,
  opts?: InstallFromPackageOpts,
): Promise<InstallFromPackageResult> {
  const full = (await getApp(existing.id)) ?? existing
  if (!opts?.replaceExisting) {
    const decision = decideIncomingPackApply(
      full.packageVersion,
      pkg.app.packageVersion,
    )
    if (decision !== 'apply') {
      return { app: full, updated: false, skipped: decision }
    }
  }
  const next = await writeInPlaceAppUpdate(
    full,
    mergePackageOntoApp(full, pkg),
  )
  return { app: next, updated: true }
}

export const APP_IDENTITY_DEDUPE_KEY = 'sepzok.apps.dedupedIdentity.v1'

/** Once per workspace: each workspace has its own app catalog. */
export function appIdentityDedupeKey(
  workspaceId: string = readAppliedWorkspaceId(),
): string {
  return workspaceScopedFlagKey(APP_IDENTITY_DEDUPE_KEY, workspaceId)
}

function appIdentityDedupeDone(flagKey: string): boolean {
  try {
    return hostStorageGet(flagKey) === '1'
  } catch {
    return true
  }
}

/**
 * Collapse leftover identity duplicates once per workspace. Install path
 * already updates in place; do not keep scanning on every scene ensure.
 */
export async function dedupeAppsByIdentity(): Promise<{ removedIds: string[] }> {
  const flagKey = appIdentityDedupeKey()
  if (appIdentityDedupeDone(flagKey)) return { removedIds: [] }
  const apps = await listApps()
  const removedIds = planDedupeRemovals(apps)
  for (const id of removedIds) {
    await deleteApp(id)
  }
  try {
    hostStorageSet(flagKey, '1')
  } catch {
    /* private mode */
  }
  return { removedIds }
}
