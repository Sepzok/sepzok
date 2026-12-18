/**
 * Declare, once, the host capabilities that saved apps already call. Runtime
 * reads declarations only; this is the single place old apps get them written.
 * Boot path: host-data upgrade step 2 (see hostDataUpgrades/).
 */
import type { PocketApp } from '../types.ts'
import { RESTORE_POINT_PEEL_BATCH, yieldListPeel } from './appListRow.ts'
import { getApp, listApps, putApp } from './db.ts'
import { undeclaredHostCapabilityUse, declareDetectedHostCapabilityUse } from './hostCapabilityDeclaration.ts'

export function appsNeedingHostCapBackfill(apps: PocketApp[]): PocketApp[] {
  return apps.filter(
    (app) => undeclaredHostCapabilityUse(app.files, app.requestedCapabilities).length > 0,
  )
}

/** Capability backfill body (upgrade step 2). */
export async function backfillHostCapabilityRequests(): Promise<number> {
  const apps = await listApps()
  let updated = 0
  let scanned = 0
  for (const listed of apps) {
    const app = await getApp(listed.id)
    scanned += 1
    if (scanned % RESTORE_POINT_PEEL_BATCH === 0) await yieldListPeel()
    if (!app) continue
    const declared = declareDetectedHostCapabilityUse(app.files, app.requestedCapabilities)
    if (declared === app.requestedCapabilities) continue
    await putApp({ ...app, requestedCapabilities: declared, updatedAt: Date.now() })
    updated += 1
  }
  return updated
}

/** @deprecated Prefer runHostDataUpgrades. */
export async function migrateHostCapabilityRequestsOnce(): Promise<{
  ran: boolean
  updated: number
}> {
  const { runHostDataUpgrades } = await import('./hostDataUpgrades/run.ts')
  const result = await runHostDataUpgrades()
  return { ran: result.ranSteps > 0, updated: result.dirty ? 1 : 0 }
}
