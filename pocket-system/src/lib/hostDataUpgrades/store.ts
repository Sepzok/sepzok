import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
import { readAppliedWorkspaceId } from '../workspace/id.ts'
import { HOST_DATA_UPGRADE_VERSION_KEY_PREFIX } from './version.ts'

/** Retired idle-migrate once-flags. Cleared when the version ladder takes over. */
const RETIRED_ONCE_FLAGS = [
  'sepzok.apps.migratedLegacyPresetOrigin.v1',
  'sepzok.apps.migratedHostCapRequests.v1',
  // Device-wide once-flags replaced by per-workspace keys.
  'sepzok.apps.dedupedIdentity.v1',
  'sepzok.gateway.migratedSlmAppGrants.v1',
  'sepzok.skins.migratedNavTokens.v1',
] as const

const RETIRED_USER_PACKAGE_KEYS_FLAG_PREFIX =
  'sepzok.apps.migratedUserPackageKeys.v1'

export function hostDataUpgradeVersionKey(
  workspaceId: string = readAppliedWorkspaceId(),
): string {
  return `${HOST_DATA_UPGRADE_VERSION_KEY_PREFIX}.${workspaceId}`
}

/** Raw stored value; `null` means never written under the version ladder. */
export function readStoredHostDataUpgradeVersion(
  workspaceId: string = readAppliedWorkspaceId(),
): number | null {
  try {
    const raw = hostStorageGet(hostDataUpgradeVersionKey(workspaceId))
    if (raw == null || raw === '') return null
    const n = Number(raw)
    if (!Number.isInteger(n) || n < 0) return null
    return n
  } catch {
    return null
  }
}

export function writeHostDataUpgradeVersion(
  version: number,
  workspaceId: string = readAppliedWorkspaceId(),
): void {
  hostStorageSet(hostDataUpgradeVersionKey(workspaceId), String(version))
}

/** Drop retired once-flags so only the version key remains. */
export function clearRetiredHostDataOnceFlags(
  workspaceId: string = readAppliedWorkspaceId(),
): void {
  for (const key of RETIRED_ONCE_FLAGS) {
    try {
      hostStorageRemove(key)
    } catch {
      /* ignore */
    }
  }
  try {
    hostStorageRemove(`${RETIRED_USER_PACKAGE_KEYS_FLAG_PREFIX}.${workspaceId}`)
  } catch {
    /* ignore */
  }
}

/**
 * Current ladder watermark. Missing → 0 (steps are idempotent; safe to re-scan).
 */
export function seedHostDataUpgradeVersion(
  workspaceId: string = readAppliedWorkspaceId(),
): number {
  const existing = readStoredHostDataUpgradeVersion(workspaceId)
  if (existing != null) return existing
  writeHostDataUpgradeVersion(0, workspaceId)
  clearRetiredHostDataOnceFlags(workspaceId)
  return 0
}
