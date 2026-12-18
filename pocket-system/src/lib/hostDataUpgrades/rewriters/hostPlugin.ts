/**
 * Host plugin ids stored in host-plugin preferences (`enabled` keyed by plugin id).
 * Only this record persists plugin ids; connection state and plugin routes are derived at runtime.
 */
import { STORAGE_KEY as HOST_PLUGIN_PREFS_KEY } from '../../capability/hostPluginPrefs.ts'
import { hostStorageGet, hostStorageSet } from '../../hostStorage.ts'
import { LEGACY_IDS } from '../legacyIds.generated.ts'
import { legacyRenameMap, type LegacyIdRow } from './types.ts'

/**
 * Pure: rewrite the `enabled` keys of one stored prefs JSON string.
 * Returns the new JSON, or null when nothing changes (not JSON, no `enabled`, or no legacy key).
 * When the new id is already present, its value wins and the legacy key is dropped.
 */
export function rewriteHostPluginPrefsRaw(
  raw: string,
  renamed: ReadonlyMap<string, string>,
): string | null {
  if (renamed.size === 0) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object') return null
  const enabled = (parsed as { enabled?: unknown }).enabled
  if (!enabled || typeof enabled !== 'object' || Array.isArray(enabled)) return null
  const rec = enabled as Record<string, unknown>
  if (!Object.keys(rec).some((key) => renamed.has(key))) return null

  const next: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(rec)) {
    if (!renamed.has(key)) next[key] = value
  }
  for (const [key, value] of Object.entries(rec)) {
    const to = renamed.get(key)
    if (to && !Object.prototype.hasOwnProperty.call(next, to)) next[to] = value
  }
  return JSON.stringify({ ...(parsed as object), enabled: next })
}

/** Step body: rewrite the stored host-plugin prefs once. */
export async function rewriteLegacyHostPluginIds(
  table: readonly LegacyIdRow[] = LEGACY_IDS,
): Promise<{ dirty: boolean }> {
  const renamed = legacyRenameMap(table, 'hostPlugin')
  if (renamed.size === 0) return { dirty: false }
  const raw = hostStorageGet(HOST_PLUGIN_PREFS_KEY)
  if (!raw) return { dirty: false }
  const rewritten = rewriteHostPluginPrefsRaw(raw, renamed)
  if (rewritten == null) return { dirty: false }
  hostStorageSet(HOST_PLUGIN_PREFS_KEY, rewritten)
  return { dirty: true }
}
