import { compareVersion } from '../assetKits/parse.ts'
import type { ExtVersionRelation } from './types.ts'

export type IncomingPackApply = 'apply' | 'version_stale' | 'version_incomparable'

/**
 * incoming relative to existing.
 * Both missing / blank → incomparable (must not treat as equal).
 */
export function compareExtPackVersion(
  existing: string | undefined,
  incoming: string | undefined,
): ExtVersionRelation {
  const have = existing?.trim() ?? ''
  const next = incoming?.trim() ?? ''
  if (!have || !next) return 'incomparable'
  const n = compareVersion(next, have)
  if (n > 0) return 'newer'
  if (n < 0) return 'stale'
  return 'equal'
}

/**
 * Same identity: newer/equal apply; older skip.
 * Incoming has a version and existing does not → apply.
 * Otherwise incomparable (including both blank) → do not overwrite.
 */
export function decideIncomingPackApply(
  existingVersion: string | undefined,
  incomingVersion: string | undefined,
): IncomingPackApply {
  const rel = compareExtPackVersion(existingVersion, incomingVersion)
  if (rel === 'newer' || rel === 'equal') return 'apply'
  if (rel === 'stale') return 'version_stale'
  const have = existingVersion?.trim() ?? ''
  const next = incomingVersion?.trim() ?? ''
  if (next && !have) return 'apply'
  return 'version_incomparable'
}
