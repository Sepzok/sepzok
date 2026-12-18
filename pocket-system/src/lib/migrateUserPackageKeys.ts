/**
 * Backfill derived packageKey on apps missing meta identity.
 * Invoked as host-data upgrade step 3 (see hostDataUpgrades/).
 */
import type { PocketApp } from '../types.ts'
import { RESTORE_POINT_PEEL_BATCH, yieldListPeel } from './appListRow.ts'
import { getApp, listApps, putApp } from './db.ts'
import {
  DEFAULT_PACKAGE_VERSION,
  derivedUserPackageKey,
} from './exportImport.ts'

export function withDerivedPackageIdentity(app: PocketApp): PocketApp {
  const pk = app.packageKey?.trim()
  if (pk) return app
  return {
    ...app,
    packageKey: derivedUserPackageKey(app.id),
    packageVersion: app.packageVersion?.trim() || DEFAULT_PACKAGE_VERSION,
    updatedAt: Date.now(),
  }
}

/** Apply packageKey backfill; version ladder records completion. */
export async function backfillUserPackageKeys(): Promise<number> {
  const apps = await listApps()
  let updated = 0
  let scanned = 0
  for (const listed of apps) {
    const app = await getApp(listed.id)
    scanned += 1
    if (scanned % RESTORE_POINT_PEEL_BATCH === 0) await yieldListPeel()
    if (!app) continue
    const next = withDerivedPackageIdentity(app)
    if (next === app) continue
    await putApp(next)
    updated += 1
  }
  return updated
}

/** @deprecated Prefer runHostDataUpgrades — kept for Studio/Run call sites. */
export async function migrateUserPackageKeysOnce(): Promise<{
  ran: boolean
  updated: number
}> {
  const { runHostDataUpgrades } = await import('./hostDataUpgrades/run.ts')
  const result = await runHostDataUpgrades()
  return { ran: result.ranSteps > 0, updated: result.dirty ? 1 : 0 }
}
