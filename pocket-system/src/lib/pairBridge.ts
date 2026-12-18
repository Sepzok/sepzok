/** Pairing stamp and inbox signal. Editions register an implementation; core only looks it up. */

export type PairRole = 'service' | 'client'

export type PairActor = {
  pairRole?: PairRole
  appId: string
}

export interface PairBridge {
  setPairActor(next: PairActor | null): void
  getPairActor(): PairActor | null
  notifyPairInboxPublishedIfPair(kind: string): boolean
}

let installed: PairBridge | null = null

export function registerPairBridge(bridge: PairBridge): () => void {
  installed = bridge
  return () => {
    if (installed === bridge) installed = null
  }
}

export function currentPairBridge(): PairBridge | null {
  return installed
}

export function setPairActor(next: PairActor | null): void {
  installed?.setPairActor(next)
}

export function getPairActor(): PairActor | null {
  return installed?.getPairActor() ?? null
}

export function notifyPairInboxPublishedIfPair(kind: string): boolean {
  return installed?.notifyPairInboxPublishedIfPair(kind) ?? false
}
