/** In-memory per-agent summarize rate limit (SPA process). */

const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 12

const hits: number[] = []

export function resetSummarizeRateLimitForTests(): void {
  hits.length = 0
}

export function checkSummarizeRateLimit(now = Date.now()): {
  ok: boolean
  retryAfterMs?: number
} {
  while (hits.length && hits[0]! < now - WINDOW_MS) {
    hits.shift()
  }
  if (hits.length >= MAX_PER_WINDOW) {
    const oldest = hits[0]!
    return { ok: false, retryAfterMs: oldest + WINDOW_MS - now }
  }
  return { ok: true }
}

export function recordSummarizeRateHit(now = Date.now()): void {
  hits.push(now)
}
