/**
 * Connection ids declared by an app in `requestedCapabilities[].connectionId`.
 * Used by stored apps (step) and by package import (packageToApp).
 * Light-app grants hold only pkg:/light: ids, so they never carry an official connection id.
 */
import { getApp, listApps, putApp } from '../../db.ts'
import { reportProcessError } from '../../diagnostics/reportProcessError.ts'
import { LEGACY_IDS } from '../legacyIds.generated.ts'
import { rewriteLegacyRequestedCapabilities } from './pure.ts'
import { legacyRenameMap, type LegacyIdRow } from './types.ts'

/** Step body: rewrite connection ids in stored apps once. */
export async function rewriteLegacyConnectionIds(
  table: readonly LegacyIdRow[] = LEGACY_IDS,
): Promise<{ dirty: boolean }> {
  if (legacyRenameMap(table, 'connectionId').size === 0) return { dirty: false }
  try {
    let wrote = 0
    for (const row of await listApps()) {
      // listApps returns stubs without file bodies; read each app in full before writing it back.
      const app = await getApp(row.id)
      if (!app) continue
      const next = rewriteLegacyRequestedCapabilities(app.requestedCapabilities, table)
      if (next === app.requestedCapabilities) continue
      await putApp({ ...app, requestedCapabilities: next, updatedAt: Date.now() })
      wrote += 1
    }
    return { dirty: wrote > 0 }
  } catch (error) {
    reportProcessError(error, {
      kind: 'host',
      tags: ['host-data-upgrade', 'legacy-connection-ids'],
    })
    throw error
  }
}
