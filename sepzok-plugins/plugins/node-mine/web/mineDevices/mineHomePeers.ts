import {
  listMineCircleDevices,
  loadMineDevicesStore,
  removeMineDevice,
  upsertMineDevice,
} from './store.ts'
import type { MineDevice } from './types.ts'

function normalizeOrigin(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\/+$/, '')
}

/** Upsert one cloud-cap node into the mine circle. */
export function upsertCloudCapMineDevice(input: {
  providerId: string
  name: string
}): MineDevice {
  const providerId = input.providerId.trim()
  if (!providerId) {
    throw new Error('providerId required')
  }
  const deviceId = `cloud:${providerId}`
  const prev = listMineCircleDevices().find((d) => d.deviceId === deviceId)
  const device: MineDevice = {
    deviceId,
    name: (input.name.trim() || providerId).slice(0, 64),
    circle: 'mine',
    transport: 'cloud-cap',
    providerId,
    joinedAt: prev?.joinedAt ?? Date.now(),
  }
  upsertMineDevice(device)
  return device
}

/**
 * Align mine-circle cloud-cap rows with currently available providers.
 * Missing providers (logged out) are removed from the mine list.
 */
export function syncCloudCapMineDevices(
  providers: Array<{ id: string; name: string }>,
): void {
  const want = new Set(
    providers.map((p) => p.id.trim()).filter(Boolean),
  )
  for (const p of providers) {
    const id = p.id.trim()
    if (!id) continue
    upsertCloudCapMineDevice({ providerId: id, name: p.name })
  }
  for (const d of listMineCircleDevices()) {
    if (d.transport !== 'cloud-cap' || !d.providerId) continue
    if (!want.has(d.providerId)) {
      removeMineDevice(d.deviceId)
    }
  }
}

/**
 * Other mine-circle Sepzok nodes for vertical mine pages + device menu.
 * OAP peers with origin only — official cloud-cap live library is retired and
 * must not occupy a swipe slot (purge via syncCloudCapMineDevices([])).
 */
export function listMineHomePeerDevices(): MineDevice[] {
  const localDeviceId = loadMineDevicesStore().localDeviceId
  return listMineCircleDevices().filter((d) => {
    if (d.deviceId === localDeviceId) return false
    if (d.transport === 'cloud-cap') return false
    return Boolean(normalizeOrigin(d.origin || ''))
  })
}

export function mineHomePeerOrigin(device: MineDevice): string {
  if (device.transport === 'cloud-cap' && device.providerId) {
    return `cloud:${device.providerId}`
  }
  return normalizeOrigin(device.origin || '')
}

export function isCloudCapMineDevice(device: MineDevice): boolean {
  return device.transport === 'cloud-cap' && Boolean(device.providerId)
}
