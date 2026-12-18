/**
 * Per-device capability snapshot. Lists and routing read this.
 * Live peer RPC happens in refreshMineDeviceSnapshot, which the single
 * peer-link scheduler calls after lists_ready.
 */
import { listEnvironmentCatalog } from '../catalog.ts'
import { listMinePeerOrigins } from '../mineCapabilities.ts'
import type { MeshAdvert } from './meshState.ts'
import { transportFetchPeerSlots } from './transport.ts'

export type SnapshotAction = {
  packageKey: string
  name: string
  actions: string[]
  ports: string[]
}

export type MineDeviceSnapshotRow = {
  origin: string
  name: string
  online: boolean
  slots: MeshAdvert[]
  actions: SnapshotAction[]
}

let rows: MineDeviceSnapshotRow[] = []
let probeCount = 0

export function readMineDeviceSnapshot(): readonly MineDeviceSnapshotRow[] {
  return rows
}

export function seedMineDeviceSnapshot(next: readonly MineDeviceSnapshotRow[]): void {
  rows = next.map((row) => ({
    ...row,
    slots: row.slots.map((slot) => ({ ...slot })),
    actions: row.actions.map((action) => ({
      ...action,
      actions: [...action.actions],
      ports: [...action.ports],
    })),
  }))
}

export function resetMineDeviceSnapshot(): void {
  rows = []
  probeCount = 0
}

export function peerProbeCount(): number {
  return probeCount
}

export async function refreshMineDeviceSnapshot(): Promise<void> {
  const peers = listMinePeerOrigins()
  const next: MineDeviceSnapshotRow[] = []
  for (const peer of peers) {
    probeCount += 1
    try {
      const slots = await transportFetchPeerSlots(peer.origin)
      const catalog = await listEnvironmentCatalog(peer.envId)
      next.push({
        origin: peer.origin,
        name: peer.name,
        online: true,
        slots,
        actions: catalog.map((row) => ({
          packageKey: row.packageKey,
          name: row.name,
          actions: row.actions ?? [],
          ports: row.ports ?? [],
        })),
      })
    } catch {
      next.push({
        origin: peer.origin,
        name: peer.name,
        online: false,
        slots: [],
        actions: [],
      })
    }
  }
  rows = next
}
