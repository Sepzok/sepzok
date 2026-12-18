/**
 * Remove a non-local device from the home device menu.
 * Mine: leave circle + clear mine peer flag + forget pairing.
 * Other: forget pairing only.
 */

import type { HomeDeviceRow } from '../../../../src/lib/home/homeDeviceRow.ts'
import { getMineDevice, removeMineDevice } from '../../../../src/lib/mineBridge.ts'
import {
  forgetReplicaPeer,
  isOpenAppReplicaAvailable,
  setMinePeerOrigin,
} from '../../../../src/lib/replicaBridge.ts'

export type RemoveHomeDeviceResult = {
  /** True when the row was actionable and work ran. */
  ok: boolean
  /** Peer origin to drop from optimistic paired list. */
  origin?: string
  deviceId?: string
}

export type RemoveHomeDeviceDeps = {
  forgetPeer?: (origin: string) => void
  setMinePeer?: (origin: string, mine: boolean) => void
  replicaAvailable?: () => boolean
  getDevice?: (deviceId: string) => { origin?: string; deviceId: string } | null
  removeDevice?: (deviceId: string) => void
}

function normalizeOrigin(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\/+$/, '')
}

export function removeHomeDevice(
  row: HomeDeviceRow,
  deps: RemoveHomeDeviceDeps = {},
): RemoveHomeDeviceResult {
  if (row.kind === 'local') return { ok: false }

  const forgetPeer = deps.forgetPeer ?? forgetReplicaPeer
  const setMinePeer = deps.setMinePeer ?? setMinePeerOrigin
  const replicaAvailable = deps.replicaAvailable ?? isOpenAppReplicaAvailable
  const getDevice = deps.getDevice ?? getMineDevice
  const removeDevice = deps.removeDevice ?? removeMineDevice

  if (row.kind === 'mine') {
    const deviceId = String(row.deviceId || '').trim()
    if (!deviceId) return { ok: false }
    const existing = getDevice(deviceId)
    const origin = normalizeOrigin(existing?.origin || row.origin || '')
    removeDevice(deviceId)
    if (origin && replicaAvailable()) {
      try {
        setMinePeer(origin, false)
      } catch {
        /* replica stopped */
      }
      try {
        forgetPeer(origin)
      } catch {
        /* replica stopped */
      }
    }
    return {
      ok: true,
      origin: origin || undefined,
      deviceId,
    }
  }

  // other
  const origin = normalizeOrigin(row.origin || '')
  if (!origin) return { ok: false }
  if (replicaAvailable()) {
    try {
      forgetPeer(origin)
    } catch {
      /* replica stopped */
    }
  }
  return {
    ok: true,
    origin,
    deviceId: row.deviceId,
  }
}
