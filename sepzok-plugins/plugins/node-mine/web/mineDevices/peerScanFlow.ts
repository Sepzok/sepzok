/**
 * One scan → connect flow for every entry (Linked panel, home swipe scan,
 * first-run Linked setup). Probe first; unreachable leaves a sticky
 * 「需要同一网络」 entry instead of hanging; the wait is cancellable and bounded.
 */
import {
  fetchReplicaStatus,
  isReplicaSameNetworkError,
  noteReplicaPeer,
  probeReplicaPeer,
  requestReplicaPair,
  type ReplicaPeer,
} from '../../../../src/lib/replicaBridge.ts'
import {
  beginPendingPair,
  clearNeedSameNetwork,
  noteNeedSameNetwork,
  publishPeerLinkStatus,
} from './peerLinkStore.ts'
import type { ScanConnectOutcome, ScannedPeerDraft } from '../../../../src/lib/mineBridge.ts'
export type { ScanConnectOutcome, ScannedPeerDraft } from '../../../../src/lib/mineBridge.ts'

/** Whole scan flow budget (probe + pair request). */
export const SCAN_CONNECT_TIMEOUT_MS = 15_000





function stubPeer(origin: string, anonymousId: string, name: string): ReplicaPeer {
  const label = name || origin
  return {
    origin,
    label,
    displayName: label,
    anonymousId,
    shortCode: '',
    paired: false,
    autoConnect: false,
    affinity: 'none',
    lastAlignAt: null,
    seenViaScan: true,
  }
}

class ScanAbort extends Error {}
class ScanTimeout extends Error {}

function normalizeOrigin(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\/+$/, '')
}

function withDeadline<T>(
  work: () => Promise<T>,
  signal: AbortSignal | undefined,
  ms: number,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ScanAbort())
      return
    }
    const timer = setTimeout(() => {
      cleanup()
      reject(new ScanTimeout())
    }, ms)
    const onAbort = () => {
      cleanup()
      reject(new ScanAbort())
    }
    const cleanup = () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    work().then(
      (v) => {
        cleanup()
        resolve(v)
      },
      (e) => {
        cleanup()
        reject(e)
      },
    )
  })
}

export async function connectScannedPeer(
  draft: ScannedPeerDraft,
  opts: { signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<ScanConnectOutcome> {
  const origin = normalizeOrigin(draft.origin)
  if (!origin) throw new Error('scan_need_origin')
  const anon = String(draft.anonymousId || '').trim()
  const deadline = Date.now() + (opts.timeoutMs ?? SCAN_CONNECT_TIMEOUT_MS)
  const left = () => Math.max(1, deadline - Date.now())
  try {
    await withDeadline(
      () =>
        noteReplicaPeer({
          peerOrigin: origin,
          ...(anon ? { anonymousId: anon } : {}),
        }),
      opts.signal,
      left(),
    )
    const next = await withDeadline(() => fetchReplicaStatus(), opts.signal, left())
    publishPeerLinkStatus(next)
    const known = next.peers.find((p) => normalizeOrigin(p.origin) === origin)
    const name = String(draft.suggestedName || '').trim()
    const label = known?.shortCode || name || known?.label || origin
    const peer: ReplicaPeer = known ?? stubPeer(origin, anon, name || label)
    if (known?.paired) return { kind: 'paired', peer: known }
    let reachable = false
    try {
      reachable = await withDeadline(
        () => probeReplicaPeer(origin, { fresh: true }),
        opts.signal,
        left(),
      )
    } catch (err) {
      if (err instanceof ScanAbort || err instanceof ScanTimeout) throw err
      reachable = false
    }
    if (!reachable) {
      noteNeedSameNetwork(peer, { userInitiated: true })
      return { kind: 'unreachable', peer }
    }
    clearNeedSameNetwork(origin)
    const { pairCode } = await withDeadline(
      () => requestReplicaPair(origin),
      opts.signal,
      left(),
    )
    const code = pairCode || '------'
    beginPendingPair({ origin, label, code })
    return { kind: 'pairRequested', peer, label, pairCode: code }
  } catch (err) {
    if (err instanceof ScanAbort) return { kind: 'cancelled' }
    if (err instanceof ScanTimeout) {
      // A scan that cannot finish in time is a network problem for the user.
      const peer = stubPeer(origin, anon, String(draft.suggestedName || ''))
      noteNeedSameNetwork(peer, { userInitiated: true })
      return { kind: 'timeout' }
    }
    const msg = err instanceof Error ? err.message : String(err)
    if (isReplicaSameNetworkError(msg)) {
      const peer = stubPeer(origin, anon, String(draft.suggestedName || ''))
      noteNeedSameNetwork(peer, { userInitiated: true })
      return { kind: 'unreachable', peer }
    }
    throw err
  }
}
