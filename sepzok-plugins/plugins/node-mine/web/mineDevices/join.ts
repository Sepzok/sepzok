import {
  ensureLocalMineDevice,
  getMineDevice,
  loadMineDevicesStore,
  upsertMineDevice,
} from './store.ts'
import { parseMineDevicePairPayload } from './pairPayload.ts'
import { pickFriendlyDeviceName } from '../../../../src/lib/replicaBridge.ts'
import type { MineDevice } from './types.ts'

/**
 * E3: mark a discovered peer as waiting for 「加入我的设备」.
 * Does not use the other-person pair-code flow.
 */
export function proposeMineJoin(input: {
  deviceId: string
  suggestedName: string
  origin?: string
  anonymousId?: string
  ownerBind?: boolean
}): MineDevice {
  ensureLocalMineDevice()
  const id = input.deviceId.trim()
  if (!id) throw new Error('deviceId required')
  const localId = loadMineDevicesStore().localDeviceId
  if (id === localId) {
    throw new Error('local device is already mine')
  }
  const existing = getMineDevice(id)
  if (existing?.circle === 'mine' && !existing.pendingMineJoin) {
    return existing
  }
  const origin = input.origin
    ? input.origin.trim().replace(/\/+$/, '')
    : undefined
  const anonymousId = input.anonymousId?.trim() || undefined
  const label =
    pickFriendlyDeviceName({
      candidates: [input.suggestedName],
      rejectIds: [id, anonymousId, origin],
      skipShortCode: true,
      fallback: '设备',
    }) || '设备'
  const device: MineDevice = {
    deviceId: id,
    name: label,
    circle: 'other',
    pendingMineJoin: true,
    ...(origin ? { origin } : {}),
    ...(anonymousId ? { anonymousId } : {}),
    ...(input.ownerBind === true || input.ownerBind === false
      ? { ownerBind: input.ownerBind }
      : existing?.ownerBind === true || existing?.ownerBind === false
        ? { ownerBind: existing.ownerBind }
        : {}),
    joinedAt: existing?.joinedAt ?? Date.now(),
  }
  upsertMineDevice(device)
  return device
}

/** Confirm second device into the mine circle with a chosen name. */
export function confirmMineJoin(
  deviceId: string,
  name: string,
): MineDevice {
  const id = deviceId.trim()
  if (!id) throw new Error('deviceId required')
  const existing = getMineDevice(id)
  if (!existing) {
    throw new Error('device not proposed for mine join')
  }
  if (existing.circle === 'mine' && !existing.pendingMineJoin) {
    return existing
  }
  if (!existing.pendingMineJoin) {
    throw new Error('device is not pending mine join')
  }
  // User-typed names may be short codes; only block technical ids / origins.
  const label = pickFriendlyDeviceName({
    candidates: [name],
    rejectIds: [id, existing.anonymousId, existing.origin],
  })
  if (!label) throw new Error('name required')
  const device: MineDevice = {
    ...existing,
    name: label,
    circle: 'mine',
    pendingMineJoin: undefined,
    joinedAt: existing.joinedAt || Date.now(),
  }
  upsertMineDevice(device)
  return device
}

/**
 * One-shot: propose + confirm with a chosen name (kid path: one dialog).
 * Still requires an explicit human name — never auto-join strangers.
 */
export function joinMineDevice(input: {
  deviceId: string
  name: string
  suggestedName?: string
  origin?: string
  anonymousId?: string
}): MineDevice {
  const origin = input.origin?.trim().replace(/\/+$/, '') || undefined
  const anonymousId = input.anonymousId?.trim() || undefined
  const name =
    pickFriendlyDeviceName({
      candidates: [input.name, input.suggestedName],
      rejectIds: [input.deviceId, anonymousId, origin],
    }) || ''
  if (!name) throw new Error('name required')
  proposeMineJoin({
    deviceId: input.deviceId,
    suggestedName: name,
    origin: input.origin,
    anonymousId: input.anonymousId,
  })
  return confirmMineJoin(input.deviceId, name)
}

export function cancelMineJoin(deviceId: string): void {
  const existing = getMineDevice(deviceId.trim())
  if (!existing?.pendingMineJoin) return
  upsertMineDevice({
    ...existing,
    pendingMineJoin: undefined,
    circle: 'other',
  })
}

export function listPendingMineJoins(): MineDevice[] {
  return loadMineDevicesStore().devices.filter((d) => d.pendingMineJoin === true)
}

/**
 * Apply a scanned / pasted mine-device pair string → pending mine join.
 * Does not confirm; caller shows the name modal.
 */
export function proposeMineJoinFromPairText(raw: string): MineDevice {
  const parsed = parseMineDevicePairPayload(raw)
  if (parsed.ok === false) {
    throw new Error(`mine device pair: ${parsed.error}`)
  }
  return proposeMineJoin({
    deviceId: parsed.draft.deviceId,
    suggestedName: parsed.draft.suggestedName,
    origin: parsed.draft.origin,
    anonymousId: parsed.draft.anonymousId,
  })
}
