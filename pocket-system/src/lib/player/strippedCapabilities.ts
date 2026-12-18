import { PLAYER_FIT_CAPABILITY } from './capabilityFitTable.ts'
import { PLAYER_META_PATH } from './ids.ts'
import { PLAYER_ASSET_PROFILE } from './playerAssetProfile.generated.ts'

/** Capability ids whose template assets were all dropped at pack time. */
export function strippedCapabilityIds(
  strippedAssetPrefixes: readonly string[],
): ReadonlySet<string> {
  const out = new Set<string>()
  for (const row of PLAYER_ASSET_PROFILE) {
    if (row.prefixes.length === 0) continue
    if (!row.prefixes.every((prefix) => strippedAssetPrefixes.includes(prefix))) continue
    for (const capability of row.capabilities) out.add(capability)
  }
  return out
}

/**
 * Capability behind a connection id when that capability was stripped from
 * this packed player, otherwise null.
 */
export function strippedCapabilityForConnection(
  connectionId: string,
  stripped: ReadonlySet<string>,
): string | null {
  if (!Object.prototype.hasOwnProperty.call(PLAYER_FIT_CAPABILITY, connectionId)) return null
  const capability = PLAYER_FIT_CAPABILITY[connectionId]
  return stripped.has(capability) ? capability : null
}

let cached: Promise<ReadonlySet<string>> | null = null

/**
 * Reads export-meta.json of the packed player. A missing file or a missing
 * field means the pack predates stripping, so nothing was dropped. Any other
 * failure to read it is an error.
 */
export function loadPlayerStrippedCapabilities(
  fetchImpl: typeof fetch = fetch,
): Promise<ReadonlySet<string>> {
  if (!cached) {
    cached = readStripped(fetchImpl).catch((err) => {
      cached = null
      throw err
    })
  }
  return cached
}

export function resetPlayerStrippedCapabilitiesForTest(): void {
  cached = null
}

async function readStripped(fetchImpl: typeof fetch): Promise<ReadonlySet<string>> {
  const res = await fetchImpl(PLAYER_META_PATH)
  if (res.status === 404) return new Set()
  if (!res.ok) throw new Error(`player_meta_unreadable:${res.status}`)
  const meta = (await res.json()) as { strippedAssetPrefixes?: unknown }
  if (meta.strippedAssetPrefixes == null) return new Set()
  if (
    !Array.isArray(meta.strippedAssetPrefixes) ||
    meta.strippedAssetPrefixes.some((p) => typeof p !== 'string')
  ) {
    throw new Error('player_meta_bad_stripped_prefixes')
  }
  return strippedCapabilityIds(meta.strippedAssetPrefixes as string[])
}
