/** Client-side TTL memo so focus / settings remounts do not refetch instantly. */

export const CLIENT_PLATFORM_READ_CACHE_MS = 60_000
/** Tiny public-config JSON; a hung fetch must not block login or official AI. */
export const PUBLIC_AUTH_CONFIG_FETCH_MS = 8_000

export function createReadMemo<T>(ttlMs: number) {
  let value: T | undefined
  let hasValue = false
  let expiresAt = 0
  let generation = 0
  let inflight: Promise<T> | null = null

  return {
    async getOrLoad(load: () => Promise<T>): Promise<T> {
      if (hasValue && Date.now() < expiresAt) return value as T
      if (inflight) return inflight
      const startedAt = generation
      const pending = Promise.resolve()
        .then(load)
        .then((next) => {
          if (startedAt === generation) {
            value = next
            hasValue = true
            expiresAt = Date.now() + ttlMs
          }
          return next
        })
        .finally(() => {
          if (inflight === pending) inflight = null
        })
      inflight = pending
      return pending
    },
    clear() {
      generation += 1
      hasValue = false
      expiresAt = 0
      value = undefined
      inflight = null
    },
  }
}
