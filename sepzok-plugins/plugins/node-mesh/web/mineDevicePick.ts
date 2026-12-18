/**
 * When multiple mine peers can serve a slot, host shows a name list.
 * Sticky preference avoids asking again for the same slot.
 */
import { hostStorageGet, hostStorageSet } from '../../../src/lib/hostStorage.ts'
import type { HostCapabilitySlot } from './hostCapabilityMesh.ts'
import { hostSlotCatalogEntry } from './hostSlotCatalog.ts'

const PREFER_KEY = 'sepzok.mineHostPrefer.v1'

export type MineDevicePickCandidate = {
  origin: string
  deviceName: string
}

export type MineSlotActiveInfo = {
  slot: HostCapabilitySlot
  deviceName: string
  origin: string
  showSwitch: boolean
}

type PickListener = (
  candidates: MineDevicePickCandidate[],
  slot: HostCapabilitySlot,
  titleKey: string,
) => void

type ActiveListener = (info: MineSlotActiveInfo | null) => void

let pickListener: PickListener | null = null
let activeListener: ActiveListener | null = null
export type MinePickResult =
  | { status: 'picked'; origin: string }
  | { status: 'cancelled' }
  | { status: 'empty' }

let pending:
  | {
      resolve: (result: MinePickResult) => void
      slot: HostCapabilitySlot
    }
  | null = null
let activeInfo: MineSlotActiveInfo | null = null

export function bindMineDevicePick(fn: PickListener | null): void {
  pickListener = fn
}

export function bindMineSlotActiveBar(fn: ActiveListener | null): void {
  activeListener = fn
  if (fn) fn(activeInfo)
}

export function noteMineSlotActive(info: MineSlotActiveInfo | null): void {
  activeInfo = info
  activeListener?.(info)
}

export function readMineSlotActive(): MineSlotActiveInfo | null {
  return activeInfo
}

export function loadPreferredMineOrigin(slot: string): string | null {
  try {
    const raw = hostStorageGet(PREFER_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Record<string, string>
    const o = parsed[slot]
    return typeof o === 'string' && o.trim() ? o.trim().replace(/\/+$/, '') : null
  } catch {
    return null
  }
}

export function savePreferredMineOrigin(
  slot: HostCapabilitySlot,
  origin: string,
): void {
  let cur: Record<string, string> = {}
  try {
    const raw = hostStorageGet(PREFER_KEY)
    if (raw) cur = JSON.parse(raw) as Record<string, string>
  } catch {
    cur = {}
  }
  cur[slot] = origin.trim().replace(/\/+$/, '')
  hostStorageSet(PREFER_KEY, JSON.stringify(cur))
}

export function clearPreferredMineOrigin(slot: HostCapabilitySlot): void {
  let cur: Record<string, string> = {}
  try {
    const raw = hostStorageGet(PREFER_KEY)
    if (raw) cur = JSON.parse(raw) as Record<string, string>
  } catch {
    cur = {}
  }
  delete cur[slot]
  hostStorageSet(PREFER_KEY, JSON.stringify(cur))
}

/** Sync: preferred sticky hit, else null (caller may requestPick). */
export function preferMinePeerOrigin(
  slot: string,
  candidates: MineDevicePickCandidate[],
): string | null {
  const pref = loadPreferredMineOrigin(slot)
  if (!pref) return null
  return candidates.some((c) => c.origin === pref) ? pref : null
}

/**
 * Ask the user to tap a device name.
 * Empty roster and a dismissed list are different results.
 * Must run with a bound UI listener (App mounts MineDevicePickModal).
 */
export function requestMineDevicePick(
  slot: HostCapabilitySlot,
  candidates: MineDevicePickCandidate[],
  opts?: { force?: boolean },
): Promise<MinePickResult> {
  if (candidates.length === 0) return Promise.resolve({ status: 'empty' })
  if (candidates.length === 1 && !opts?.force) {
    const o = candidates[0]!.origin
    savePreferredMineOrigin(slot, o)
    return Promise.resolve({ status: 'picked', origin: o })
  }
  if (!opts?.force) {
    const sticky = preferMinePeerOrigin(slot, candidates)
    if (sticky) return Promise.resolve({ status: 'picked', origin: sticky })
  }
  if (!pickListener) {
    return Promise.resolve({ status: 'cancelled' })
  }
  const titleKey = hostSlotCatalogEntry(slot).titleKey
  return new Promise((resolve) => {
    pending = { resolve, slot }
    pickListener!(candidates, slot, titleKey)
  })
}

export function completeMineDevicePick(origin: string | null): void {
  const p = pending
  pending = null
  if (p && origin) {
    savePreferredMineOrigin(p.slot, origin)
    p.resolve({ status: 'picked', origin })
    return
  }
  p?.resolve({ status: 'cancelled' })
}
