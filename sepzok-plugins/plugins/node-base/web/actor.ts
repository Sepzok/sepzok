export type PairRole = 'service' | 'client'

export type PairActor = {
  /** Optional; server infers from appId vs serviceAppId when omitted. */
  pairRole?: PairRole
  appId: string
}

let current: PairActor | null = null

/** Host-owned stamp for the running light app. Iframe cannot set this. */
export function setPairActor(next: PairActor | null): void {
  current = next
}

export function getPairActor(): PairActor | null {
  return current
}
