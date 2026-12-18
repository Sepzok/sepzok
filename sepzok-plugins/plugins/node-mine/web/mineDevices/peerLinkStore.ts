/**
 * Peer link store — the single source of replica connection state for home,
 * Linked panels and node pages.
 *
 * - One scheduler (not one interval per mounted panel) with failure backoff.
 * - Components read through `usePeerLinkSnapshot` (stable snapshots, no churn).
 * - 「需要同一网络」 prompt bookkeeping lives here, so several panels never
 *   open the same modal twice.
 *
 * Policy helpers (mine recovery, other-peer offline forget) stay in
 * `peerLinkStability.ts`; this module owns timing, state and notices.
 */
import { useSyncExternalStore } from 'react'
import {
  fetchReplicaStatus,
  forgetReplicaPeer,
  probeReplicaPeer,
  type ReplicaPeer,
  type ReplicaStatus,
} from '../../../../src/lib/replicaBridge.ts'
import { shouldPromptShareLanModal } from './shareLanPrompt.ts'
import {
  hostDockPhase,
  isHostListsReady,
  subscribeHostDockFirst,
} from '../../../../src/lib/hostDockFirst.ts'
import {
  ensureLocalMineDevice,
  isMineDeviceId,
  isMinePeerOrigin,
  noteOtherPeerDevice,
  pickFriendlyDeviceName,
} from './index.ts'
import { noteOtherPeerReachability } from './peerLinkStability.ts'
import {
  readMineDeviceSnapshot,
  refreshMaterialTodoBadges,
} from '../../../../src/lib/meshBridge.ts'
import { refreshMineDeviceSnapshot } from '../../../node-mesh/web/capabilityKernel/snapshot.ts'
import type { PeerLinkSnapshot, PendingPair } from '../../../../src/lib/mineBridge.ts'
export type { PeerLinkSnapshot, PendingPair } from '../../../../src/lib/mineBridge.ts'

/** Poll cadence while a connect sheet is open. */
export const PEER_LINK_FAST_MS = 3_000
/** Poll cadence for ordinary open panels. */
export const PEER_LINK_IDLE_MS = 8_000
/** Backoff ceiling after consecutive failed ticks. */
export const PEER_LINK_MAX_BACKOFF_MS = 60_000





/** A pair request nobody answered is dropped after this long. */
export const PENDING_PAIR_TTL_MS = 120_000

function normalizeOrigin(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\/+$/, '')
}

const EMPTY: PeerLinkSnapshot = {
  available: null,
  status: null,
  listable: [],
  needSameNetworkPeer: null,
  sameNetworkModalPeer: null,
  pendingPair: null,
  justPaired: null,
  dialogOwner: null,
  lastError: '',
  rev: 0,
}

let snap: PeerLinkSnapshot = EMPTY
const listeners = new Set<() => void>()
const autoPrompted = new Set<string>()

function emit(next: PeerLinkSnapshot): void {
  snap = next
  for (const fn of listeners) fn()
}

export function getPeerLinkSnapshot(): PeerLinkSnapshot {
  return snap
}

export function subscribePeerLinkStore(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function usePeerLinkSnapshot(): PeerLinkSnapshot {
  return useSyncExternalStore(subscribePeerLinkStore, getPeerLinkSnapshot)
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

function statusSignature(st: ReplicaStatus | null): string {
  return st ? JSON.stringify(st) : ''
}

/** Settle a pending pair when the peer shows up paired in `status`. */
function settlePairing(
  base: PeerLinkSnapshot,
  status: ReplicaStatus,
): Pick<PeerLinkSnapshot, 'pendingPair' | 'justPaired'> {
  let pending = base.pendingPair
  if (pending?.startedAt && Date.now() - pending.startedAt > PENDING_PAIR_TTL_MS) {
    pending = null
  }
  if (!pending) return { pendingPair: null, justPaired: base.justPaired }
  const o = normalizeOrigin(pending.origin)
  const hit = status.peers.find(
    (p) => p.paired && normalizeOrigin(p.origin) === o,
  )
  if (!hit) return { pendingPair: pending, justPaired: base.justPaired }
  return { pendingPair: null, justPaired: hit }
}

/** Native / panel actions that already hold a fresh status publish it here. */
export function publishPeerLinkStatus(next: ReplicaStatus): void {
  if (statusSignature(snap.status) === statusSignature(next)) return
  emit({ ...snap, ...settlePairing(snap, next), status: next, rev: snap.rev + 1 })
}

/** Pair request is out; the tick promotes it to `justPaired` once allowed. */
export function beginPendingPair(pending: PendingPair): void {
  emit({ ...snap, pendingPair: { ...pending, startedAt: Date.now() } })
}

export function cancelPendingPair(): void {
  if (!snap.pendingPair) return
  emit({ ...snap, pendingPair: null })
}

/** Take the completed pair (once). */
export function consumeJustPaired(): ReplicaPeer | null {
  const hit = snap.justPaired
  if (!hit) return null
  emit({ ...snap, justPaired: null })
  return hit
}

export function publishPeerLinkAvailable(ok: boolean): void {
  if (snap.available === ok) return
  emit({ ...snap, available: ok })
}

function normalizeListable(origins: readonly string[]): readonly string[] {
  return [...new Set(origins.map(normalizeOrigin).filter(Boolean))].sort()
}

/** Next poll delay: base cadence, doubled per consecutive failure, capped. */
export function nextPeerLinkDelayMs(baseMs: number, failures: number): number {
  if (failures <= 0) return baseMs
  return Math.min(PEER_LINK_MAX_BACKOFF_MS, baseMs * 2 ** Math.min(failures, 8))
}

let inflight: Promise<void> | null = null
let failures = 0

/**
 * One status tick: fetch, note other devices, probe other-peer reachability,
 * forget peers offline for too long, publish listable. Concurrent callers
 * share the same in-flight tick.
 */
export function refreshPeerLinkNow(): Promise<void> {
  if (inflight) return inflight
  inflight = (async () => {
    await Promise.resolve()
    try {
      ensureLocalMineDevice()
      const next = await fetchReplicaStatus()
      for (const peer of next.peers) {
        const deviceId = peer.anonymousId || peer.origin
        if (!deviceId || isMineDeviceId(deviceId)) continue
        noteOtherPeerDevice({
          deviceId,
          name:
            pickFriendlyDeviceName({
              candidates: [peer.displayName, peer.shortCode, peer.label],
              rejectIds: [deviceId, peer.anonymousId, peer.origin],
              fallback: '设备',
            }) || '设备',
          origin: peer.origin,
          anonymousId: peer.anonymousId || undefined,
        })
      }
      const otherPaired = next.peers.filter((p) => {
        if (!p.paired) return false
        const deviceId = p.anonymousId || p.origin
        if (deviceId && isMineDeviceId(deviceId)) return false
        return !isMinePeerOrigin(p.origin)
      })
      const reach = await noteOtherPeerReachability({
        peers: otherPaired.map((p) => ({ origin: p.origin })),
        isMineOrigin: isMinePeerOrigin,
        probe: async (origin) => {
          try {
            return await probeReplicaPeer(origin)
          } catch {
            return false
          }
        },
      })
      for (const origin of reach.forget) {
        try {
          await forgetReplicaPeer(origin)
        } catch {
          /* replica stopped */
        }
      }
      failures = 0
      const listable = normalizeListable(reach.listable)
      const sigChanged = statusSignature(snap.status) !== statusSignature(next)
      const listChanged = !sameList(snap.listable, listable)
      if (sigChanged || listChanged || snap.lastError) {
        emit({
          ...snap,
          ...settlePairing(snap, next),
          status: sigChanged ? next : snap.status,
          listable: listChanged ? listable : snap.listable,
          lastError: '',
          rev: snap.rev + 1,
        })
      }
    } catch (err) {
      failures += 1
      const msg = err instanceof Error ? err.message : String(err)
      if (msg !== snap.lastError) emit({ ...snap, lastError: msg })
      throw err
    } finally {
      try {
        await refreshMineDeviceSnapshot()
        await refreshMaterialTodoBadges(readMineDeviceSnapshot())
      } catch {
        /* snapshot refresh must not fail the link tick */
      }
      inflight = null
    }
  })()
  return inflight
}

/** User-driven refresh: resets backoff, rejects on failure so callers can toast. */
export async function kickPeerLinkRefresh(): Promise<void> {
  failures = 0
  await refreshPeerLinkNow()
  reschedule()
}

type Holder = { fast: boolean }
const holders = new Set<Holder>()
let timer: ReturnType<typeof setTimeout> | null = null
let started = false
let unsubDock: (() => void) | null = null

function baseMs(): number {
  for (const h of holders) if (h.fast) return PEER_LINK_FAST_MS
  return PEER_LINK_IDLE_MS
}

function clearTimer(): void {
  if (timer != null) {
    clearTimeout(timer)
    timer = null
  }
}

function reschedule(): void {
  clearTimer()
  if (!started || holders.size === 0) return
  timer = setTimeout(() => {
    timer = null
    void refreshPeerLinkNow()
      .catch(() => {})
      .finally(reschedule)
  }, nextPeerLinkDelayMs(baseMs(), failures))
}

/** Phone host: wait for lists_ready. Non-dock hosts (DSH) never leave boot. */
function dockGateOpen(): boolean {
  return hostDockPhase() === 'boot' || isHostListsReady()
}

function startWhenGateOpen(): void {
  if (started) return
  if (dockGateOpen()) {
    started = true
    void refreshPeerLinkNow()
      .catch(() => {})
      .finally(reschedule)
    return
  }
  if (unsubDock) return
  unsubDock = subscribeHostDockFirst(() => {
    if (!dockGateOpen()) return
    unsubDock?.()
    unsubDock = null
    if (holders.size > 0) startWhenGateOpen()
  })
}

/**
 * Register interest in polling. `fast` while a connect sheet is open.
 * Returns release; the timer stops when the last holder leaves.
 */
export function acquirePeerLinkPolling(opts: { fast?: boolean } = {}): () => void {
  const holder: Holder = { fast: Boolean(opts.fast) }
  holders.add(holder)
  if (started) reschedule()
  else startWhenGateOpen()
  return () => {
    holders.delete(holder)
    if (holders.size === 0) {
      clearTimer()
      started = false
      unsubDock?.()
      unsubDock = null
    } else {
      reschedule()
    }
  }
}

/**
 * Paired peer cannot be reached on this network. Always keeps the sticky
 * entry; opens the modal once per origin unless the user asked for it.
 */
export function noteNeedSameNetwork(
  peer: ReplicaPeer,
  opts: { userInitiated?: boolean } = {},
): void {
  const show = shouldPromptShareLanModal({
    origin: peer.origin,
    userInitiated: Boolean(opts.userInitiated),
    alreadyAutoPrompted: autoPrompted,
  })
  if (show) autoPrompted.add(peer.origin)
  const modal = show ? peer : snap.sameNetworkModalPeer
  if (snap.needSameNetworkPeer?.origin === peer.origin && modal === snap.sameNetworkModalPeer) {
    return
  }
  emit({ ...snap, needSameNetworkPeer: peer, sameNetworkModalPeer: modal })
}

/** Reopen the modal from the sticky entry. */
export function openSameNetworkModal(): void {
  if (!snap.needSameNetworkPeer) return
  emit({ ...snap, sameNetworkModalPeer: snap.needSameNetworkPeer })
}

/** Open the modal for a specific peer (retry buttons, pair/connect failures). */
export function showSameNetworkModal(peer: ReplicaPeer): void {
  autoPrompted.add(peer.origin)
  emit({ ...snap, needSameNetworkPeer: peer, sameNetworkModalPeer: peer })
}

export function dismissSameNetworkModal(): void {
  if (!snap.sameNetworkModalPeer) return
  emit({ ...snap, sameNetworkModalPeer: null })
}

/** Link works again (or the bond is gone): re-arm the prompt for this origin. */
export function clearNeedSameNetwork(origin?: string): void {
  const o = origin ? origin : snap.needSameNetworkPeer?.origin
  if (o) autoPrompted.delete(o)
  const needHit = !origin || snap.needSameNetworkPeer?.origin === origin
  const modalHit = !origin || snap.sameNetworkModalPeer?.origin === origin
  if (!needHit && !modalHit) return
  emit({
    ...snap,
    needSameNetworkPeer: needHit ? null : snap.needSameNetworkPeer,
    sameNetworkModalPeer: modalHit ? null : snap.sameNetworkModalPeer,
  })
}

type DialogClaim = { id: string; priority: number }
const dialogClaims: DialogClaim[] = []

function pickDialogOwner(): string | null {
  let best: DialogClaim | null = null
  for (const c of dialogClaims) if (!best || c.priority > best.priority) best = c
  return best ? best.id : null
}

/**
 * Several panels can be mounted at once (home, node pages, DSH). Exactly one
 * renders the same-network modal and pair-waiting dialog.
 */
export function claimPeerLinkDialogs(id: string, priority = 0): () => void {
  const claim: DialogClaim = { id, priority }
  dialogClaims.push(claim)
  const owner = pickDialogOwner()
  if (owner !== snap.dialogOwner) emit({ ...snap, dialogOwner: owner })
  return () => {
    const i = dialogClaims.indexOf(claim)
    if (i >= 0) dialogClaims.splice(i, 1)
    const next = pickDialogOwner()
    if (next !== snap.dialogOwner) emit({ ...snap, dialogOwner: next })
  }
}

/** Tests / sign-out. */
export function resetPeerLinkStoreForTests(): void {
  clearTimer()
  holders.clear()
  started = false
  unsubDock?.()
  unsubDock = null
  inflight = null
  failures = 0
  autoPrompted.clear()
  dialogClaims.length = 0
  snap = EMPTY
  for (const fn of listeners) fn()
}
