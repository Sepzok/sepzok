/**
 * from_origin keyed caps with TTL (desk PairBroker / MineClaimBroker aligned).
 * Never keys on TCP peer IP or X-Forwarded-For.
 */

/** @typedef {{ key: string, updatedAt: number, payload?: unknown }} TimedEntry */

export const PAIR_MAX = 32
export const PAIR_COALESCE_MS = 10_000
export const PAIR_TTL_MS = 120_000

export const MINE_MAX = 32
export const MINE_COALESCE_MS = 30_000
export const MINE_TTL_MS = 15 * 60_000

export const ANNOUNCE_MAX = 64
export const ANNOUNCE_TTL_MS = 120_000

/**
 * @param {Map<string, TimedEntry>} map
 * @param {number} now
 * @param {number} ttlMs
 */
export function pruneExpired(map, now, ttlMs) {
  for (const [k, v] of map) {
    if (now - v.updatedAt > ttlMs) map.delete(k)
  }
}

/**
 * @param {Map<string, TimedEntry>} map
 * @param {string} key
 * @param {number} now
 * @param {{ max: number, coalesceMs: number, ttlMs: number }} opts
 * @param {unknown} [payload]
 * @returns {{ ok: true, updated: boolean } | { ok: false, status: 429 }}
 */
export function ingestByOrigin(map, key, now, opts, payload) {
  const origin = String(key || '').trim().replace(/\/+$/, '')
  if (!origin) return { ok: false, status: 429 }
  pruneExpired(map, now, opts.ttlMs)
  const existing = map.get(origin)
  if (existing) {
    if (now - existing.updatedAt < opts.coalesceMs) {
      existing.updatedAt = now
      if (payload !== undefined) existing.payload = payload
      return { ok: true, updated: true }
    }
    existing.updatedAt = now
    if (payload !== undefined) existing.payload = payload
    return { ok: true, updated: true }
  }
  if (map.size >= opts.max) {
    return { ok: false, status: 429 }
  }
  map.set(origin, { key: origin, updatedAt: now, payload })
  return { ok: true, updated: false }
}

/**
 * Paired announce origins always update and do not consume the unpaired cap.
 * @param {Map<string, TimedEntry>} unpaired
 * @param {Set<string>} pairedOrigins
 * @param {string} origin
 * @param {number} now
 * @param {unknown} [payload]
 */
export function ingestAnnounce(unpaired, pairedOrigins, origin, now, payload) {
  const cleaned = String(origin || '').trim().replace(/\/+$/, '')
  if (!cleaned) return { ok: false, status: 429 }
  if (pairedOrigins.has(cleaned)) {
    return { ok: true, updated: true, paired: true }
  }
  return ingestByOrigin(
    unpaired,
    cleaned,
    now,
    { max: ANNOUNCE_MAX, coalesceMs: 0, ttlMs: ANNOUNCE_TTL_MS },
    payload,
  )
}

export function createLimitStores() {
  return {
    pairs: /** @type {Map<string, TimedEntry>} */ (new Map()),
    mines: /** @type {Map<string, TimedEntry>} */ (new Map()),
    announces: /** @type {Map<string, TimedEntry>} */ (new Map()),
    pairedOrigins: /** @type {Set<string>} */ (new Set()),
  }
}
