/**
 * Legacy id rewriters by kind. Each one reads only the table it is given.
 * Every kind in the table has a rewriter here.
 */
import { LEGACY_IDS } from '../legacyIds.generated.ts'
import { rewriteLegacyConnectionIds } from './connectionId.ts'
import { rewriteLegacyHostApiInApps } from './hostApi.ts'
import { rewriteLegacyHostPluginIds } from './hostPlugin.ts'
import type { LegacyIdRow } from './types.ts'

export { rewriteLegacyConnectionIds } from './connectionId.ts'
export { rewriteLegacyHostApiInApps } from './hostApi.ts'
export { rewriteLegacyHostApiFiles, rewriteLegacyHostApiSource, rewriteLegacyRequestedCapabilities } from './pure.ts'
export { rewriteLegacyHostPluginIds, rewriteHostPluginPrefsRaw } from './hostPlugin.ts'
export type { LegacyIdRow } from './types.ts'

/** Run every kind rewriter over the table. Each is idempotent: a second run reports dirty=false. */
export async function rewriteLegacyIdsAll(
  table: readonly LegacyIdRow[] = LEGACY_IDS,
): Promise<{ dirty: boolean }> {
  let dirty = false
  for (const run of [
    rewriteLegacyHostPluginIds,
    rewriteLegacyConnectionIds,
    rewriteLegacyHostApiInApps,
  ]) {
    if ((await run(table)).dirty) dirty = true
  }
  return { dirty }
}
