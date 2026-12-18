/**
 * Mine-device host capability mesh (W2/W3): discover slots on mine peers,
 * route oneshot host-rpc when local engines are not truly ready.
 */
import { assertMinePeerOrigin } from './mineCapabilities.ts'
import { loadMineHostSharePrefs } from './mineHostShare.ts'
import { minePickFailureText } from './capabilityVerdictText.ts'
import { requestMineDevicePick } from './mineDevicePick.ts'
import { SESSION_DATA_LOCAL_ORIGIN } from '../../../src/lib/meshBridge.ts'
import {
  listAppliedMeshDirections,
  type MeshDirectionShareClass,
} from '../../../src/lib/capability/contributions.ts'
import {
  getHostCapabilityMeshTestHooks,
  isLocalHostSlotTrulyReady,
  routeHostCapabilitySlot,
  transportFetchPeerSlots,
  type HostMeshResolve,
} from './capabilityKernel/index.ts'
import { EnvironmentError } from '../../../src/lib/environment/types.ts'
import {
  rewriteHostCapabilitySlot,
  type HostCapabilitySlot,
} from './hostCapabilitySlotIds.ts'

export type { HostCapabilitySlot } from './hostCapabilitySlotIds.ts'
export type { HostMeshResolve } from './capabilityKernel/index.ts'
export {
  isLocalHostSlotTrulyReady,
  registerLocalHostSlotProbe,
  setHostCapabilityMeshTestHooks,
} from './capabilityKernel/index.ts'

export type HostCapabilityAdvert = {
  slot: HostCapabilitySlot
  ready: boolean
  busy?: boolean
  detail?: string
}

export type HostRpcEnvelope = {
  ok: boolean
  status: number
  body: Record<string, unknown>
}

export async function fetchPeerHostCapabilities(
  origin: string,
): Promise<HostCapabilityAdvert[]> {
  const o = assertMinePeerOrigin(origin)
  const hooks = getHostCapabilityMeshTestHooks()
  if (hooks.peerAdverts?.[o]) {
    return hooks.peerAdverts[o] as HostCapabilityAdvert[]
  }
  try {
    const slots = await transportFetchPeerSlots(o)
    return slots as HostCapabilityAdvert[]
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (msg === 'replica unavailable') {
      throw new EnvironmentError('peer_unreachable', 'replica unavailable')
    }
    throw err
  }
}

function shareToggleForMeshClass(
  share: ReturnType<typeof loadMineHostSharePrefs>,
  shareClass: MeshDirectionShareClass,
): boolean | null {
  if (shareClass === 'compute') return share.allowCompute
  if (shareClass === 'sensor') return share.allowSensors
  if (shareClass === 'session') return share.allowSession
  return null
}

/** Local share prefs as adverts for this device (HTTP server side / probe). */
export function localHostCapabilityAdverts(): HostCapabilityAdvert[] {
  const share = loadMineHostSharePrefs()
  const out: HostCapabilityAdvert[] = []
  for (const direction of listAppliedMeshDirections()) {
    const { shareClass, slots } = direction
    if (!shareClass || !slots.length) continue
    const allowed = shareToggleForMeshClass(share, shareClass)
    if (allowed === null) continue
    for (const slot of slots) {
      const typed = slot as HostCapabilitySlot
      out.push({
        slot: typed,
        ready: allowed && isLocalHostSlotTrulyReady(typed),
        detail: allowed ? undefined : 'share_disabled',
      })
    }
  }
  return out
}

/** Resolve without showing the picker. Synchronous: snapshot + sticky, no peer RPC. */
export function resolveHostCapabilitySlotNoPick(
  slot: HostCapabilitySlot | string,
): HostMeshResolve {
  const id = rewriteHostCapabilitySlot(slot)
  return routeHostCapabilitySlot(id)
}

/** Shows the device picker when the sync route returns `pick`. */
export async function resolveHostCapabilitySlot(
  slot: HostCapabilitySlot | string,
): Promise<HostMeshResolve> {
  const id = rewriteHostCapabilitySlot(slot)
  const sync = resolveHostCapabilitySlotNoPick(id)
  if (sync.kind !== 'pick') return sync
  const pick = await requestMineDevicePick(id as HostCapabilitySlot, sync.candidates)
  if (pick.status !== 'picked') {
    return { kind: 'unavailable', reason: minePickFailureText(pick.status) }
  }
  if (pick.origin === SESSION_DATA_LOCAL_ORIGIN) {
    return { kind: 'local' }
  }
  const hit = sync.candidates.find((c) => c.origin === pick.origin)
  if (!hit) {
    return { kind: 'unavailable', reason: '选中的设备已离线' }
  }
  return { kind: 'peer', origin: hit.origin, deviceName: hit.deviceName }
}
