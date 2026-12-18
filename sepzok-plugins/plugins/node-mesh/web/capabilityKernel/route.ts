/**
 * Synchronous route: snapshot + local probe + sticky preference.
 * A local result does not enter execute / deliver.
 */
import { ensureLocalMineDevice } from '../../../../src/lib/mineBridge.ts'
import { listMinePeerOrigins } from '../mineCapabilities.ts'
import { isMinePeerOrigin } from '../../../../src/lib/mineBridge.ts'
import { preferMinePeerOrigin } from '../mineDevicePick.ts'
import type { CapabilityRow } from './contract.ts'
import { hostSlotCatalogEntry } from '../hostSlotCatalog.ts'
import { capabilityRow } from './registry.ts'
import { rewriteHostCapabilitySlot } from '../hostCapabilitySlotIds.ts'
import { SESSION_DATA_LOCAL_ORIGIN } from '../../../../src/lib/meshBridge.ts'
import { isLocalHostSlotTrulyReady, getHostCapabilityMeshTestHooks } from './meshState.ts'
import { readMineDeviceSnapshot } from './snapshot.ts'

export type HostMeshResolve =
  | { kind: 'local' }
  | { kind: 'peer'; origin: string; deviceName: string }
  | { kind: 'pick'; candidates: RouteCandidate[] }
  | { kind: 'unavailable'; reason: string }

export type RouteCandidate = { origin: string; deviceName: string }

function readyPeers(slot: string): RouteCandidate[] {
  const hooks = getHostCapabilityMeshTestHooks()
  if (hooks.peerAdverts) {
    const out: RouteCandidate[] = []
    for (const peer of listMinePeerOrigins()) {
      const adverts = hooks.peerAdverts[peer.origin]
      if (!adverts) continue
      const hit = adverts.find((a) => a.slot === slot && a.ready && !a.busy)
      if (hit) out.push({ origin: peer.origin, deviceName: peer.name })
    }
    return out
  }
  const out: RouteCandidate[] = []
  for (const row of readMineDeviceSnapshot()) {
    if (!row.online) continue
    const hit = row.slots.find((a) => a.slot === slot && a.ready && !a.busy)
    if (hit) out.push({ origin: row.origin, deviceName: row.name })
  }
  return out
}

function resolveLocalFirst(slot: string): HostMeshResolve {
  if (isLocalHostSlotTrulyReady(slot)) return { kind: 'local' }
  return resolveAmongPeers(slot, readyPeers(slot))
}

function resolveAmongPeers(
  slot: string,
  candidates: RouteCandidate[],
): HostMeshResolve {
  if (candidates.length === 0) {
    return {
      kind: 'unavailable',
      reason: 'no_ready_device',
    }
  }
  if (candidates.length === 1) {
    return {
      kind: 'peer',
      origin: candidates[0]!.origin,
      deviceName: candidates[0]!.deviceName,
    }
  }
  const sticky = preferMinePeerOrigin(slot, candidates)
  if (sticky) {
    const hit = candidates.find((c) => c.origin === sticky)
    if (hit) {
      return { kind: 'peer', origin: hit.origin, deviceName: hit.deviceName }
    }
  }
  return { kind: 'pick', candidates }
}

function resolveIncludeLocalInPick(slot: string): HostMeshResolve {
  const localReady = isLocalHostSlotTrulyReady(slot)
  const peers = readyPeers(slot)
  if (localReady && peers.length === 0) return { kind: 'local' }
  if (!localReady && peers.length === 0) {
    return {
      kind: 'unavailable',
      reason: 'no_ready_device',
    }
  }
  if (!localReady && peers.length === 1) {
    return {
      kind: 'peer',
      origin: peers[0]!.origin,
      deviceName: peers[0]!.deviceName,
    }
  }
  const local = ensureLocalMineDevice()
  const candidates = localReady
    ? [
        {
          origin: SESSION_DATA_LOCAL_ORIGIN,
          deviceName: local.name || '本机',
        },
        ...peers,
      ]
    : peers
  const sticky = preferMinePeerOrigin(slot, candidates)
  if (sticky) {
    if (sticky === SESSION_DATA_LOCAL_ORIGIN && localReady) return { kind: 'local' }
    const hit = peers.find((c) => c.origin === sticky)
    if (hit) {
      return { kind: 'peer', origin: hit.origin, deviceName: hit.deviceName }
    }
  }
  return { kind: 'pick', candidates }
}

/**
 * localDefaultSwitchable: this device unless the person picked another ready device.
 * Peers are not chosen automatically while this device is ready.
 */
function resolveLocalDefaultSwitchable(slot: string): HostMeshResolve {
  const peers = readyPeers(slot)
  const localReady = isLocalHostSlotTrulyReady(slot)
  const local = ensureLocalMineDevice()
  const candidates: RouteCandidate[] = [
    ...(localReady
      ? [
          {
            origin: SESSION_DATA_LOCAL_ORIGIN,
            deviceName: local.name || '本机',
          },
        ]
      : []),
    ...peers,
  ]
  const sticky = preferMinePeerOrigin(slot, candidates)
  if (sticky === SESSION_DATA_LOCAL_ORIGIN && localReady) return { kind: 'local' }
  if (sticky) {
    const hit = peers.find((c) => c.origin === sticky)
    if (hit) return { kind: 'peer', origin: hit.origin, deviceName: hit.deviceName }
  }
  if (localReady) return { kind: 'local' }
  return resolveAmongPeers(slot, peers)
}

/** Use surface named the device. In-circle, and online once a snapshot exists. */
function resolveExplicit(target: string | undefined, slot: string): HostMeshResolve {
  const origin = (target || '').trim().replace(/\/+$/, '')
  if (!origin || origin === SESSION_DATA_LOCAL_ORIGIN) return { kind: 'local' }
  const ready = readyPeers(slot).find((c) => c.origin === origin)
  if (ready) return { kind: 'peer', origin: ready.origin, deviceName: ready.deviceName }
  const snap = readMineDeviceSnapshot()
  const hit = snap.find((row) => row.origin === origin && row.online)
  if (hit) return { kind: 'peer', origin: hit.origin, deviceName: hit.name }
  const mine = listMinePeerOrigins().find((p) => p.origin === origin)
  if (snap.length === 0 && (mine || isMinePeerOrigin(origin))) {
    return {
      kind: 'peer',
      origin: mine?.origin || origin,
      deviceName: mine?.name || origin,
    }
  }
  return { kind: 'unavailable', reason: 'target_not_ready' }
}

/** Route from a registry row. Does not name a slot. */
export function routeCapability(
  row: CapabilityRow,
  target?: string,
): HostMeshResolve {
  if (row.route === 'explicit') return resolveExplicit(target, row.id)
  if (row.route === 'includeLocalInPick') return resolveIncludeLocalInPick(row.id)
  if (row.route === 'localDefaultSwitchable') return resolveLocalDefaultSwitchable(row.id)
  return resolveLocalFirst(row.id)
}

export function listSwitchCandidates(slot: string): RouteCandidate[] {
  const id = rewriteHostCapabilitySlot(slot)
  const strategy = hostSlotCatalogEntry(id).strategy
  if (strategy !== 'localDefaultSwitchable' && strategy !== 'includeLocalInPick') {
    return []
  }
  const peers = readyPeers(id)
  const localReady = isLocalHostSlotTrulyReady(id)
  if (!localReady) return peers
  const local = ensureLocalMineDevice()
  return [
    {
      origin: SESSION_DATA_LOCAL_ORIGIN,
      deviceName: local.name || '本机',
    },
    ...peers,
  ]
}

export function routeHostCapabilitySlot(slot: string): HostMeshResolve {
  const id = rewriteHostCapabilitySlot(slot)
  const row = capabilityRow(id)
  if (!row) return { kind: 'unavailable', reason: 'unknown_slot' }
  return routeCapability(row)
}
