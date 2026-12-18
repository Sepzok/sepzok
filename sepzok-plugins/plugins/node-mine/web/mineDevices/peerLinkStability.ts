import type { MinePeerProbeResult, NoteOtherPeerReachabilityResult, RecoverMinePeerLinksResult } from '../../../../src/lib/mineBridge.ts'
export type { MinePeerProbeResult, NoteOtherPeerReachabilityResult, RecoverMinePeerLinksResult } from '../../../../src/lib/mineBridge.ts'
/**
 * Peer link stability: recover mine transports; drop dead non-mine list stubs.
 *
 * Mine circle: keep in list; probe → connect on open / foreground (no share-LAN UI).
 * Linked others: hide while unreachable; forget bond after sustained offline time
 * (wall clock — safe when several LinkedHomePanel instances poll in parallel).
 */

export const MINE_PEER_RECONNECT_COOLDOWN_MS = 8_000
/** Sustained unreachable before forgetting a non-mine bond. */
export const OTHER_PEER_OFFLINE_FORGET_MS = 12_000

function normalizeOrigin(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\/+$/, '')
}

/** Module-level: shared across home + Linked panel polls. */
const lastMineReconnectAt = new Map<string, number>()
const otherOfflineSince = new Map<string, number>()

/** Tests / reset. */
export function resetPeerLinkStabilityStateForTests(): void {
  lastMineReconnectAt.clear()
  otherOfflineSince.clear()
}

export function otherPeerOfflineSinceMs(
  origin: string,
  now = Date.now(),
): number | null {
  const o = normalizeOrigin(origin)
  if (!o) return null
  const since = otherOfflineSince.get(o)
  if (since == null) return null
  return Math.max(0, now - since)
}





function normalizeProbeResult(
  origin: string,
  raw: MinePeerProbeResult,
): { reachable: boolean; live: string } {
  if (typeof raw === 'boolean') {
    return { reachable: raw, live: origin }
  }
  const live = normalizeOrigin(raw.origin || '') || origin
  return { reachable: Boolean(raw.reachable), live }
}

/**
 * For each mine origin: probe first.
 * Unreachable → stillOffline (native connect also requires reachability).
 * Reachable → connect/align once per cooldown (no share-LAN UI).
 * When probe returns a relocated origin, connect that live URL and report remapped.
 */
export async function recoverMinePeerLinks(opts: {
  origins: readonly string[]
  probe: (origin: string) => MinePeerProbeResult | Promise<MinePeerProbeResult>
  connect: (origin: string) => void | Promise<void>
  /** Called when native relocated a dead bond origin (update mine circle). */
  onRemap?: (from: string, to: string) => void | Promise<void>
  now?: number
  cooldownMs?: number
  lastAttemptByOrigin?: Map<string, number>
}): Promise<RecoverMinePeerLinksResult> {
  const now = opts.now ?? Date.now()
  const cooldownMs = opts.cooldownMs ?? MINE_PEER_RECONNECT_COOLDOWN_MS
  const lastMap = opts.lastAttemptByOrigin ?? lastMineReconnectAt
  const attempted: string[] = []
  const connected: string[] = []
  const stillOffline: string[] = []
  const skippedCooldown: string[] = []
  const remapped: Array<{ from: string; to: string }> = []
  const seen = new Set<string>()

  for (const raw of opts.origins) {
    const origin = normalizeOrigin(raw)
    if (!origin || origin.startsWith('cloud:') || seen.has(origin)) continue
    seen.add(origin)

    let reachable = false
    let live = origin
    try {
      const probed = normalizeProbeResult(origin, await opts.probe(origin))
      reachable = probed.reachable
      live = probed.live
    } catch {
      reachable = false
      live = origin
    }
    if (!reachable) {
      stillOffline.push(origin)
      continue
    }
    if (live !== origin) {
      remapped.push({ from: origin, to: live })
      try {
        await opts.onRemap?.(origin, live)
      } catch {
        /* remap persist is best-effort; connect still uses live */
      }
      seen.add(live)
    }

    const cooldownKey = live
    const last = lastMap.get(cooldownKey) ?? lastMap.get(origin)
    if (last != null && now - last < cooldownMs) {
      skippedCooldown.push(origin)
      continue
    }

    lastMap.set(cooldownKey, now)
    if (live !== origin) lastMap.set(origin, now)
    attempted.push(live)
    try {
      await opts.connect(live)
      connected.push(live)
    } catch {
      stillOffline.push(origin)
    }
  }

  return { attempted, connected, stillOffline, skippedCooldown, remapped }
}



/**
 * Track non-mine paired peer reachability.
 * Reachable → clear timer + listable.
 * Unreachable → hide from list immediately; forget after OTHER_PEER_OFFLINE_FORGET_MS.
 * Mine origins are ignored (never listed here as "other", never forgotten).
 */
export async function noteOtherPeerReachability(opts: {
  peers: ReadonlyArray<{ origin: string }>
  isMineOrigin: (origin: string) => boolean
  probe: (origin: string) => boolean | Promise<boolean>
  now?: number
  forgetAfterMs?: number
  offlineSinceByOrigin?: Map<string, number>
}): Promise<NoteOtherPeerReachabilityResult> {
  const now = opts.now ?? Date.now()
  const forgetAfterMs = opts.forgetAfterMs ?? OTHER_PEER_OFFLINE_FORGET_MS
  const sinceMap = opts.offlineSinceByOrigin ?? otherOfflineSince
  const listable: string[] = []
  const forget: string[] = []
  const seen = new Set<string>()

  for (const peer of opts.peers) {
    const origin = normalizeOrigin(peer.origin)
    if (!origin || seen.has(origin)) continue
    seen.add(origin)
    if (opts.isMineOrigin(origin)) continue

    let reachable = false
    try {
      reachable = await opts.probe(origin)
    } catch {
      reachable = false
    }

    if (reachable) {
      sinceMap.delete(origin)
      listable.push(origin)
      continue
    }

    const since = sinceMap.get(origin)
    if (since == null) {
      sinceMap.set(origin, now)
    } else if (now - since >= forgetAfterMs) {
      forget.push(origin)
      sinceMap.delete(origin)
    }
  }

  return { listable, forget }
}
