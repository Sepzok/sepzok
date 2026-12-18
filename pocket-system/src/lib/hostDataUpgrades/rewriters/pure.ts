/**
 * Pure rewrites for legacy ids. No store or diagnostics imports, so package import
 * and the stored-app steps share one implementation without closing an import cycle.
 */
import { NON_TEXT_PATH } from '../../hostDataRepairs/rewriteLightAppHostGlobals.ts'
import { LEGACY_IDS } from '../legacyIds.generated.ts'
import { legacyRenameMap, type LegacyIdRow } from './types.ts'

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Pure: rewrite legacy host API namespaces in one source text.
 * Matches only whole dotted names (no identifier characters on either side), longest name first.
 */
export function rewriteLegacyHostApiSource(
  text: string,
  table: readonly LegacyIdRow[] = LEGACY_IDS,
): string {
  const renamed = legacyRenameMap(table, 'hostApi')
  if (renamed.size === 0 || !text) return text
  const names = [...renamed.keys()].sort((a, b) => b.length - a.length)
  const pattern = new RegExp(
    `(?<![A-Za-z0-9_])(?:${names.map(escapeRegExp).join('|')})(?![A-Za-z0-9_])`,
    'g',
  )
  return text.replace(pattern, (match) => renamed.get(match) ?? match)
}

/** Pure: apply the source rewrite to every text file of an app; binary/asset paths pass through. */
export function rewriteLegacyHostApiFiles(
  files: Record<string, string>,
  table: readonly LegacyIdRow[] = LEGACY_IDS,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [path, body] of Object.entries(files)) {
    out[path] = NON_TEXT_PATH.test(path)
      ? String(body)
      : rewriteLegacyHostApiSource(String(body), table)
  }
  return out
}

type RequestedCapability = { connectionId?: string }

/**
 * Pure: return the list with legacy connection ids replaced. Returns the same array
 * reference when nothing matches, so callers can detect a change by identity.
 */
export function rewriteLegacyRequestedCapabilities<T extends RequestedCapability>(
  requests: T[] | undefined,
  table: readonly LegacyIdRow[] = LEGACY_IDS,
): T[] | undefined {
  if (!Array.isArray(requests)) return requests
  const renamed = legacyRenameMap(table, 'connectionId')
  if (renamed.size === 0) return requests
  let changed = false
  const next = requests.map((req) => {
    const id = typeof req?.connectionId === 'string' ? req.connectionId.trim() : ''
    const to = id ? renamed.get(id) : undefined
    if (!to) return req
    changed = true
    return { ...req, connectionId: to }
  })
  return changed ? next : requests
}

export type { LegacyIdRow } from './types.ts'
