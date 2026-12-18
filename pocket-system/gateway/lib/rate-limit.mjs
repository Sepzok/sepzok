const WINDOW_MS = 60_000
const MAX_INVOKE_PER_WINDOW = 120

/** @type {Map<string, { start: number, count: number }>} */
const invokeBuckets = new Map()

export function checkInvokeRateLimit(principal) {
  const now = Date.now()
  let entry = invokeBuckets.get(principal)
  if (!entry || now - entry.start > WINDOW_MS) {
    entry = { start: now, count: 0 }
    invokeBuckets.set(principal, entry)
  }
  entry.count += 1
  if (entry.count > MAX_INVOKE_PER_WINDOW) {
    return { ok: false, code: 429, error: '调用过于频繁，请稍后再试' }
  }
  return { ok: true }
}

export function resetRateLimitsForTests() {
  invokeBuckets.clear()
}
