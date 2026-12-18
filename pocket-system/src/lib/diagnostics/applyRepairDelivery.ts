import { PERSONAL_WEB } from '../personalWeb.ts'
import type { PocketApp, PocketPackage } from '../../types.ts'
import { writeInPlaceAppUpdate } from '../appRestorePoint.ts'
import {
  installOrUpdateFromPackage,
  mergePackageOntoApp,
} from '../appsDedupe.ts'
import { getApp, listApps, putApp } from '../db.ts'
import { packageToApp, parsePackage } from '../exportImport.ts'
import { parseInstallableLightAppPackage } from '../openApp/parse.ts'
import {
  appendRepairMessages,
  buildRepairInstalledMessages,
  buildRepairThreadMessages,
  type RepairThreadEntry,
} from './repairTranscript.ts'

export function resolveRepairInstallTarget(opts: {
  repairAppId?: string
  packageAppId?: string
}): string | undefined {
  const preferred = String(opts.repairAppId || '').trim()
  if (preferred) return preferred
  const fromPkg = String(opts.packageAppId || '').trim()
  return fromPkg || undefined
}

/** Prefer the sent app id so a stray packageKey cannot overwrite another app. */
export function pickRepairExisting(
  apps: PocketApp[],
  preferredId?: string,
): PocketApp | undefined {
  const preferred = String(preferredId || '').trim()
  if (!preferred) return undefined
  return apps.find((app) => app.id === preferred)
}

function noteInstalled(
  existing: PocketApp,
  next: PocketApp,
  pkg: PocketPackage,
  extras?: { diagnosticId?: string; thread?: RepairThreadEntry[] },
): { app: PocketApp; added: PocketApp['messages'] } {
  const { app, added } = appendRepairMessages(next, [
    ...buildRepairThreadMessages(extras?.thread),
    ...buildRepairInstalledMessages({
      previousFiles: existing.files,
      nextFiles: pkg.app.files,
      diagnosticId: extras?.diagnosticId,
    }),
  ])
  return { app, added }
}

export async function applyRepairPackage(
  pkg: PocketPackage,
  preferredId?: string,
  extras?: { diagnosticId?: string; thread?: RepairThreadEntry[] },
): Promise<{ app: PocketApp; updated: boolean }> {
  if (PERSONAL_WEB) throw new Error('External packages are unavailable')
  const preferred = String(preferredId || '').trim()
  if (preferred) {
    const apps = await listApps()
    const existing = pickRepairExisting(apps, preferred)
    if (existing) {
      const full = (await getApp(existing.id)) ?? existing
      const merged = mergePackageOntoApp(full, pkg)
      const noted = noteInstalled(full, merged, pkg, extras)
      const written = await writeInPlaceAppUpdate(full, noted.app)
      return { app: written, updated: true }
    }
    const created = packageToApp(
      { ...pkg, app: { ...pkg.app, id: preferred } },
      false,
    )
    const noted = noteInstalled(created, created, pkg, extras)
    await putApp(noted.app)
    return { app: noted.app, updated: false }
  }
  const installed = await installOrUpdateFromPackage(pkg)
  const noted = noteInstalled(
    installed.app,
    installed.app,
    pkg,
    extras,
  )
  if (noted.added.length) {
    await putApp(noted.app)
    return { app: noted.app, updated: installed.updated }
  }
  return installed
}

export function parseRepairPackageRaw(raw: unknown): PocketPackage {
  const text = typeof raw === 'string' ? raw : JSON.stringify(raw)
  return parseInstallableLightAppPackage(text, parsePackage)
}
