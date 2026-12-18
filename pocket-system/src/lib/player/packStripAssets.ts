import type { PocketApp } from '../../types.ts'
import { rewriteOfficialConnectionId } from '../capability/officialConnectionIds.ts'
import { declaredRequestedCapabilities } from '../hostCapabilityDeclaration.ts'
import {
  CORE_ALWAYS,
  NEVER_IN_PLAYER,
  PLAYER_FIT_CAPABILITY,
} from './capabilityFitTable.ts'
import { PLAYER_ASSET_PROFILE } from './playerAssetProfile.generated.ts'

function hasOwn(map: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(map, key)
}

/** Connection ids this player build knows about, mapped or deliberately not mapped. */
function isKnownConnectionId(id: string): boolean {
  return (
    hasOwn(PLAYER_FIT_CAPABILITY, id) ||
    hasOwn(CORE_ALWAYS, id) ||
    NEVER_IN_PLAYER.includes(id)
  )
}

/**
 * Template zip prefixes the packed player can drop: those whose plugin
 * capabilities the app does not request. If the app requests any connection
 * id this table does not know, nothing is stripped.
 */
export function playerStripAssetPrefixes(
  app: Pick<PocketApp, 'requestedCapabilities'> &
    Partial<Pick<PocketApp, 'files'>>,
): string[] {
  const requestedCapabilityIds = new Set<string>()
  for (const req of declaredRequestedCapabilities(app)) {
    const id = rewriteOfficialConnectionId(req.connectionId?.trim())
    if (!id || !isKnownConnectionId(id)) return []
    if (hasOwn(PLAYER_FIT_CAPABILITY, id)) {
      requestedCapabilityIds.add(PLAYER_FIT_CAPABILITY[id])
    }
  }
  const prefixes = new Set<string>()
  for (const row of PLAYER_ASSET_PROFILE) {
    if (row.capabilities.some((cap) => requestedCapabilityIds.has(cap))) continue
    for (const prefix of row.prefixes) prefixes.add(prefix)
  }
  return [...prefixes].sort()
}
