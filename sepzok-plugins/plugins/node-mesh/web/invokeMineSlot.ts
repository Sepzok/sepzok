/**
 * Single product entry: resolve mine device from slot catalog, then rpc/session.
 * Adapters must not call requestMineDevicePick themselves.
 */
import { ensureLocalMineDevice } from '../../../src/lib/mineBridge.ts'
import {
  resolveHostCapabilitySlot,
  resolveHostCapabilitySlotNoPick,
  type HostCapabilitySlot,
} from './hostCapabilityMesh.ts'
import { hostSlotCatalogEntry } from './hostSlotCatalog.ts'
import {
  clearPreferredMineOrigin,
  noteMineSlotActive,
  requestMineDevicePick,
  type MineDevicePickCandidate,
} from './mineDevicePick.ts'
import { SESSION_DATA_LOCAL_ORIGIN } from '../../../src/lib/meshBridge.ts'
import { listSwitchCandidates } from './capabilityKernel/index.ts'
import { capabilityVerdictText } from './capabilityVerdictText.ts'

export type MineSlotTarget =
  | { kind: 'local'; deviceName: string }
  | { kind: 'peer'; origin: string; deviceName: string }

function routeReasonText(code: string): string {
  if (code === 'no_ready_device') return '本机没有可用引擎，也没有已授权的在线我的设备'
  if (code === 'target_not_ready') return '目标设备不在就绪名单'
  return capabilityVerdictText(code) || code
}

function localDeviceDisplayName(): string {
  const local = ensureLocalMineDevice()
  return local.name?.trim() || '本机'
}

function targetFromResolve(
  resolved: Awaited<ReturnType<typeof resolveHostCapabilitySlotNoPick>>,
): MineSlotTarget | { kind: 'unavailable'; reason: string } | {
  kind: 'pick'
  candidates: MineDevicePickCandidate[]
} {
  if (resolved.kind === 'local') {
    return { kind: 'local', deviceName: localDeviceDisplayName() }
  }
  if (resolved.kind === 'peer') {
    return {
      kind: 'peer',
      origin: resolved.origin,
      deviceName: resolved.deviceName,
    }
  }
  if (resolved.kind === 'pick') {
    return { kind: 'pick', candidates: resolved.candidates }
  }
  return { kind: 'unavailable', reason: routeReasonText(resolved.reason) }
}

function publishActive(slot: HostCapabilitySlot, target: MineSlotTarget): void {
  const entry = hostSlotCatalogEntry(slot)
  if (target.kind === 'peer') {
    noteMineSlotActive({
      slot,
      deviceName: target.deviceName,
      origin: target.origin,
      showSwitch: true,
    })
    return
  }
  if (entry.strategy === 'includeLocalInPick' || entry.strategy === 'localDefaultSwitchable') {
    const others = listSwitchCandidates(slot).some(
      (c) => c.origin !== SESSION_DATA_LOCAL_ORIGIN,
    )
    if (target.kind === 'local' && !others) {
      noteMineSlotActive(null)
      return
    }
    noteMineSlotActive({
      slot,
      deviceName: target.deviceName,
      origin: SESSION_DATA_LOCAL_ORIGIN,
      showSwitch: true,
    })
    return
  }
  noteMineSlotActive(null)
}

/**
 * Resolve product slot (may show picker). Does not execute rpc/session.
 */
export async function resolveMineSlot(
  slot: HostCapabilitySlot,
): Promise<MineSlotTarget> {
  const resolved = await resolveHostCapabilitySlot(slot)
  const mapped = targetFromResolve(resolved)
  if (mapped.kind === 'unavailable') {
    throw Object.assign(new Error(mapped.reason), {
      code: 'host_mesh_unavailable',
    })
  }
  if (mapped.kind === 'pick') {
    throw Object.assign(new Error('还没有选设备'), { code: 'pick_device' })
  }
  publishActive(slot, mapped)
  return mapped
}

/**
 * Clear sticky for slot and open the name list again (host「换一台」).
 * Without opening the list, remembered prefer cannot be replaced.
 */
export async function requestSwitchMineDevice(
  slot: HostCapabilitySlot,
): Promise<string | null> {
  clearPreferredMineOrigin(slot)
  noteMineSlotActive(null)
  const switchable = listSwitchCandidates(slot)
  if (switchable.length >= 2) {
    const pick = await requestMineDevicePick(slot, switchable, { force: true })
    return pick.status === 'picked' ? pick.origin : null
  }
  const sync = await resolveHostCapabilitySlotNoPick(slot)
  let candidates: MineDevicePickCandidate[] = []
  if (sync.kind === 'pick') {
    candidates = sync.candidates
  } else if (sync.kind === 'peer') {
    candidates = [{ origin: sync.origin, deviceName: sync.deviceName }]
  }
  if (candidates.length < 2) {
    return candidates.length === 1 ? candidates[0]!.origin : null
  }
  const pick = await requestMineDevicePick(slot, candidates, { force: true })
  return pick.status === 'picked' ? pick.origin : null
}
