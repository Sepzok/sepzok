import type { ReplicaPeer } from '../../../../src/lib/replicaBridge.ts'

/**
 * Pick which bonded peer to engage when the user opens Home → Linked.
 * Home scope switch itself is the connect action for already-paired devices
 * (including autoConnect off). Nearby auto-align when approaching still
 * respects the auto-connect toggle on the device sheet.
 */
export function pickAutoLinkedPeer(
  peers: readonly ReplicaPeer[],
  deviceFilter?: string,
): ReplicaPeer | null {
  const paired = peers.filter((p) => p.paired)
  if (paired.length === 0) return null

  const filter = String(deviceFilter || '')
    .trim()
    .replace(/\/+$/, '')
  if (filter) {
    const hit = paired.find(
      (p) => p.origin.trim().replace(/\/+$/, '') === filter,
    )
    if (hit) return hit
  }

  const frequent = paired.find((p) => p.affinity === 'frequent')
  if (frequent) return frequent

  const auto = paired.find((p) => p.autoConnect)
  if (auto) return auto

  return paired[0] ?? null
}
