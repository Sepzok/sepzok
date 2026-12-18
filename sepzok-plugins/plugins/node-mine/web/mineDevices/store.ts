import { getOrCreateDeviceId } from '../../../../src/lib/cloud/deviceId.ts'
import { hostStorageGet, hostStorageSet } from '../../../../src/lib/hostStorage.ts'
import { pickFriendlyDeviceName } from '../../../../src/lib/replicaBridge.ts'
import type { DeviceCircle, MineDevice, MineDevicesStore } from './types.ts'
import { MINE_DEVICES_KEY, MINE_DEVICES_CHANGE_EVENT } from '../../../../src/lib/mineBridge.ts'
export { MINE_DEVICES_KEY, MINE_DEVICES_CHANGE_EVENT }


const listeners = new Set<() => void>()

function emitMineDevicesChange(): void {
  for (const fn of listeners) {
    try {
      fn()
    } catch {
      /* ignore */
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(MINE_DEVICES_CHANGE_EVENT))
  }
}

/** Home vertical pages + strips refresh when the mine circle is written. */
export function subscribeMineDevices(fn: () => void): () => void {
  listeners.add(fn)
  if (typeof window === 'undefined') {
    return () => {
      listeners.delete(fn)
    }
  }
  // Same-tab: listeners Set only (emit also fires CustomEvent for ad-hoc listeners).
  // Cross-tab: storage. Do not also listen to CustomEvent here — that would double-fire.
  const onStorage = (e: StorageEvent) => {
    if (e.key != null && e.key !== MINE_DEVICES_KEY) return
    fn()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(fn)
    window.removeEventListener('storage', onStorage)
  }
}

function defaultLocalName(): string {
  if (typeof navigator !== 'undefined' && navigator.userAgent) {
    const ua = navigator.userAgent
    if (/Android/i.test(ua)) return '手机'
    if (/iPhone|iPad/i.test(ua)) return '手机'
    if (/Mac/i.test(ua)) return '电脑'
    if (/Windows/i.test(ua)) return '电脑'
  }
  return '本机'
}

function normalizeDevice(raw: unknown): MineDevice | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  const deviceId = typeof row.deviceId === 'string' ? row.deviceId.trim() : ''
  const name = typeof row.name === 'string' ? row.name.trim() : ''
  const circle: DeviceCircle =
    row.circle === 'mine' || row.circle === 'other' ? row.circle : 'other'
  const joinedAt = Number(row.joinedAt)
  if (!deviceId || !name || !Number.isFinite(joinedAt) || joinedAt <= 0) {
    return null
  }
  const origin =
    typeof row.origin === 'string' && row.origin.trim()
      ? row.origin.trim().replace(/\/+$/, '')
      : undefined
  const anonymousId =
    typeof row.anonymousId === 'string' && row.anonymousId.trim()
      ? row.anonymousId.trim()
      : undefined
  const providerId =
    typeof row.providerId === 'string' && row.providerId.trim()
      ? row.providerId.trim()
      : undefined
  const transport =
    row.transport === 'cloud-cap' || row.transport === 'oap'
      ? row.transport
      : providerId
        ? ('cloud-cap' as const)
        : origin
          ? ('oap' as const)
          : undefined
  return {
    deviceId,
    name: name.slice(0, 64),
    circle,
    ...(origin ? { origin } : {}),
    ...(anonymousId ? { anonymousId } : {}),
    ...(transport ? { transport } : {}),
    ...(providerId ? { providerId } : {}),
    joinedAt,
    ...(row.pendingMineJoin === true ? { pendingMineJoin: true } : {}),
    ...(row.ownerBind === true || row.ownerBind === false
      ? { ownerBind: row.ownerBind === true }
      : {}),
  }
}

export function loadMineDevicesStore(): MineDevicesStore {
  const localDeviceId = getOrCreateDeviceId()
  try {
    const raw = hostStorageGet(MINE_DEVICES_KEY)
    if (!raw) {
      return { devices: [], localDeviceId }
    }
    const parsed = JSON.parse(raw) as Partial<MineDevicesStore>
    const devices: MineDevice[] = []
    if (Array.isArray(parsed.devices)) {
      for (const row of parsed.devices) {
        const d = normalizeDevice(row)
        if (d) devices.push(d)
      }
    }
    return {
      devices,
      localDeviceId:
        typeof parsed.localDeviceId === 'string' && parsed.localDeviceId.trim()
          ? parsed.localDeviceId.trim()
          : localDeviceId,
    }
  } catch {
    return { devices: [], localDeviceId }
  }
}

export function saveMineDevicesStore(store: MineDevicesStore): void {
  try {
    hostStorageSet(
      MINE_DEVICES_KEY,
      JSON.stringify({
        localDeviceId: store.localDeviceId,
        devices: store.devices.map((d) => ({
          deviceId: d.deviceId,
          name: d.name,
          circle: d.circle,
          ...(d.origin ? { origin: d.origin } : {}),
          ...(d.anonymousId ? { anonymousId: d.anonymousId } : {}),
          ...(d.transport ? { transport: d.transport } : {}),
          ...(d.providerId ? { providerId: d.providerId } : {}),
          joinedAt: d.joinedAt,
          ...(d.pendingMineJoin ? { pendingMineJoin: true } : {}),
          ...(d.ownerBind === true || d.ownerBind === false
            ? { ownerBind: d.ownerBind }
            : {}),
        })),
      }),
    )
  } catch {
    /* private mode / quota */
    return
  }
  emitMineDevicesChange()
}

export function upsertMineDevice(device: MineDevice): MineDevicesStore {
  const store = loadMineDevicesStore()
  const i = store.devices.findIndex((d) => d.deviceId === device.deviceId)
  if (i >= 0) store.devices[i] = device
  else store.devices.push(device)
  saveMineDevicesStore(store)
  return store
}

/** Rename a mine-circle device; blank names and unknown ids are rejected. */
export function renameMineDevice(deviceId: string, name: string): boolean {
  const next = name.trim()
  const id = deviceId.trim()
  if (!next || !id) return false
  const store = loadMineDevicesStore()
  const i = store.devices.findIndex((d) => d.deviceId === id)
  if (i < 0) return false
  store.devices[i] = { ...store.devices[i]!, name: next }
  saveMineDevicesStore(store)
  return true
}

export function getMineDevice(deviceId: string): MineDevice | null {
  const id = deviceId.trim()
  if (!id) return null
  return loadMineDevicesStore().devices.find((d) => d.deviceId === id) ?? null
}

export function listMineCircleDevices(): MineDevice[] {
  return loadMineDevicesStore().devices.filter(
    (d) => d.circle === 'mine' && !d.pendingMineJoin,
  )
}

/** Record whether this paired origin advertises owner_bind. */
export function notePeerOwnerBind(origin: string, ownerBind: boolean): void {
  const o = String(origin || '')
    .trim()
    .replace(/\/+$/, '')
  if (!o) return
  const store = loadMineDevicesStore()
  let changed = false
  for (const device of store.devices) {
    const deviceOrigin = String(device.origin || '')
      .trim()
      .replace(/\/+$/, '')
    if (deviceOrigin !== o) continue
    if (device.ownerBind === ownerBind) continue
    device.ownerBind = ownerBind
    changed = true
  }
  if (changed) saveMineDevicesStore(store)
}

export function removeMineDevice(deviceId: string): MineDevicesStore {
  const store = loadMineDevicesStore()
  const id = deviceId.trim()
  store.devices = store.devices.filter((d) => d.deviceId !== id)
  saveMineDevicesStore(store)
  return store
}

/** E2: first local device is mine without confirm. */
export function ensureLocalMineDevice(
  name: string = defaultLocalName(),
): MineDevice {
  const store = loadMineDevicesStore()
  const existing = store.devices.find((d) => d.deviceId === store.localDeviceId)
  if (existing) {
    if (existing.circle !== 'mine' || existing.pendingMineJoin) {
      const fixed: MineDevice = {
        ...existing,
        circle: 'mine',
        name: existing.name || name.slice(0, 64),
        pendingMineJoin: undefined,
      }
      return upsertMineDevice(fixed).devices.find(
        (d) => d.deviceId === store.localDeviceId,
      )!
    }
    return existing
  }
  const device: MineDevice = {
    deviceId: store.localDeviceId,
    name: name.slice(0, 64) || defaultLocalName(),
    circle: 'mine',
    joinedAt: Date.now(),
  }
  upsertMineDevice(device)
  return device
}

/**
 * E1: OAP / linked peers start as other — never auto-mine.
 * Does not overwrite an existing mine row for the same id.
 */
export function noteOtherPeerDevice(input: {
  deviceId: string
  name: string
  origin?: string
  anonymousId?: string
}): MineDevice {
  const id = input.deviceId.trim()
  if (!id) {
    throw new Error('deviceId required')
  }
  const existing = getMineDevice(id)
  if (existing?.circle === 'mine' && !existing.pendingMineJoin) {
    return existing
  }
  if (existing?.pendingMineJoin) {
    return existing
  }
  const origin = input.origin
    ? input.origin.trim().replace(/\/+$/, '')
    : undefined
  const anonymousId = input.anonymousId?.trim() || undefined
  const device: MineDevice = {
    deviceId: id,
    name:
      pickFriendlyDeviceName({
        candidates: [input.name],
        rejectIds: [id, anonymousId, origin],
        fallback: '设备',
      }) || '设备',
    circle: 'other',
    ...(origin ? { origin } : {}),
    ...(anonymousId ? { anonymousId } : {}),
    joinedAt: existing?.joinedAt ?? Date.now(),
  }
  upsertMineDevice(device)
  return device
}

export function circleForDeviceId(deviceId: string): DeviceCircle {
  const d = getMineDevice(deviceId.trim())
  if (!d || d.pendingMineJoin) return 'other'
  return d.circle
}

export function isMineDeviceId(deviceId: string): boolean {
  return circleForDeviceId(deviceId) === 'mine'
}
