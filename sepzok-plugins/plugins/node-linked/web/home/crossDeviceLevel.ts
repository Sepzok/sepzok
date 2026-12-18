/**
 * Cross-device open levels (B layer): sync vs remote_use.
 * Sync membership follows mine share scope for the opened mine peer.
 */

import { mayExportAppToMinePeer, mayExportAppRecords } from '../../../../src/lib/mineBridge.ts'

export type CrossDeviceLevel = 'sync' | 'remote_use'

/**
 * Resolve open level for a package on a selected mine peer.
 * When peerDeviceId is set, only packages shared with that peer are `sync`.
 * Without peer id, any non-none share scope is `sync`.
 */
export function resolveCrossDeviceLevel(
  packageKeyOrAppId: string,
  peerDeviceId?: string,
): CrossDeviceLevel {
  const peer = peerDeviceId?.trim()
  if (peer) {
    return mayExportAppToMinePeer(packageKeyOrAppId, peer)
      ? 'sync'
      : 'remote_use'
  }
  return mayExportAppRecords(packageKeyOrAppId) ? 'sync' : 'remote_use'
}

/**
 * Default open mode for peer/cloud apps: always remote_use (peer_data).
 * 「拷到这台」is a separate promote action — not a dual open-tier pick.
 */
export function defaultRemoteUseOpenMode(): 'peer_data' {
  return 'peer_data'
}
