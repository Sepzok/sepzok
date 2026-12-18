/**
 * Plugin-level pair inbox: one poller for every running node, alive for as
 * long as the plugin is applied (not only while a view is open). The door
 * itself is the `shell.overlay` slot (PairInboxOverlay).
 */
import {
  acceptPairOffer,
  fetchPairInbox,
  listServices,
  rejectPairOffer,
  type PairOfferRow,
} from './api.ts'

export type PairInboxSnapshot = {
  current: { serviceName: string; offer: PairOfferRow } | null
  busy: boolean
  error: string
  /** Last decision, shown once by the overlay then cleared. */
  decided: 'allowed' | 'rejected' | ''
}

const POLL_MS = 2000

const listeners = new Set<() => void>()
let snap: PairInboxSnapshot = {
  current: null,
  busy: false,
  error: '',
  decided: '',
}
let timer: number | null = null
let polling = false

function set(next: Partial<PairInboxSnapshot>) {
  const merged = { ...snap, ...next }
  if (
    merged.current?.offer.offer_id === snap.current?.offer.offer_id &&
    merged.current?.serviceName === snap.current?.serviceName &&
    merged.busy === snap.busy &&
    merged.error === snap.error &&
    merged.decided === snap.decided
  ) {
    return
  }
  snap = merged
  for (const l of listeners) l()
}

export function getPairInboxSnapshot(): PairInboxSnapshot {
  return snap
}

export function subscribePairInbox(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

async function pollOnce() {
  if (polling || snap.busy) return
  if (typeof document !== 'undefined' && document.hidden) return
  polling = true
  try {
    const rows = (await listServices()).filter((r) => r.status === 'running')
    for (const row of rows) {
      try {
        const offers = await fetchPairInbox(row.name)
        if (offers[0]) {
          set({ current: { serviceName: row.name, offer: offers[0] } })
          return
        }
      } catch {
        /* node stopped mid-poll */
      }
    }
    if (!snap.busy) set({ current: null })
  } catch {
    /* host service list unreachable: next tick retries */
  } finally {
    polling = false
  }
}

export function startPairInbox(): () => void {
  if (timer != null) return stopPairInbox
  void pollOnce()
  timer = window.setInterval(() => void pollOnce(), POLL_MS)
  return stopPairInbox
}

export function stopPairInbox() {
  if (timer != null) window.clearInterval(timer)
  timer = null
  snap = { current: null, busy: false, error: '', decided: '' }
}

export function clearPairDecided() {
  set({ decided: '' })
}

async function decide(kind: 'allowed' | 'rejected') {
  const cur = snap.current
  if (!cur || snap.busy) return
  set({ busy: true, error: '' })
  try {
    if (kind === 'allowed') {
      await acceptPairOffer(cur.serviceName, cur.offer.offer_id)
    } else {
      await rejectPairOffer(cur.serviceName, cur.offer.offer_id)
    }
    set({ current: null, busy: false, decided: kind })
  } catch (e) {
    set({ busy: false, error: e instanceof Error ? e.message : String(e) })
  }
}

export const allowPairOffer = () => decide('allowed')
export const rejectPairOfferNow = () => decide('rejected')
