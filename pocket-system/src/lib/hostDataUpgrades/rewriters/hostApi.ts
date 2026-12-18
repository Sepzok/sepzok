/**
 * Host API namespaces (`window.<ns>.<api>` / `<ns>.<api>(`) inside stored or imported light-app source.
 * One pure function serves both the stored-app step and the package import path, so they cannot drift.
 * Connection ids in strings (`'<id>'`) are not host API names; connectionId rows handle those.
 */
import { getApp, listApps, putApp } from '../../db.ts'
import { reportProcessError } from '../../diagnostics/reportProcessError.ts'
import { LEGACY_IDS } from '../legacyIds.generated.ts'
import { rewriteLegacyHostApiFiles } from './pure.ts'
import { legacyRenameMap, type LegacyIdRow } from './types.ts'

/** Step body: rewrite host API names in stored apps once. */
export async function rewriteLegacyHostApiInApps(
  table: readonly LegacyIdRow[] = LEGACY_IDS,
): Promise<{ dirty: boolean }> {
  if (legacyRenameMap(table, 'hostApi').size === 0) return { dirty: false }
  try {
    let wrote = 0
    for (const row of await listApps()) {
      // listApps returns stubs without file bodies; read each app in full before rewriting.
      const app = await getApp(row.id)
      if (!app?.files) continue
      const files = rewriteLegacyHostApiFiles(app.files, table)
      const changed = Object.keys(files).some((path) => files[path] !== app.files[path])
      if (!changed) continue
      await putApp({ ...app, files, updatedAt: Date.now() })
      wrote += 1
    }
    return { dirty: wrote > 0 }
  } catch (error) {
    reportProcessError(error, {
      kind: 'host',
      tags: ['host-data-upgrade', 'legacy-host-api'],
    })
    throw error
  }
}
