export const appleStoreBuild = import.meta.env?.VITE_CHANNEL_ID === 'ios-intl-testflight' ||
  import.meta.env?.VITE_CHANNEL_ID === 'ios-intl-store'
export const productionStore = Symbol('verified production store')
export const storeGranted = 'sepzok:store-granted'

export type TestBalance = {
  environment: 'Sandbox'
  plan: 'free' | 'starter' | 'pro' | 'advanced'
  planExpiresAt: number | null
  quotaRemaining: number
}

export type BalanceView =
  | { kind: 'official' | 'loading' | 'error' }
  | { kind: 'sandbox'; balance: TestBalance }

export function parseTestBalance(value: unknown): TestBalance {
  const b = value as Partial<TestBalance> | null
  if (b?.environment !== 'Sandbox' ||
      !['free', 'starter', 'pro', 'advanced'].includes(b.plan ?? '') ||
      typeof b.quotaRemaining !== 'number' || !Number.isFinite(b.quotaRemaining) ||
      b.quotaRemaining < 0 ||
      (b.planExpiresAt !== null && (typeof b.planExpiresAt !== 'number' ||
        !Number.isFinite(new Date(b.planExpiresAt).getTime()))) ||
      (b.plan !== 'free' && b.planExpiresAt === null)) {
    throw new Error('Invalid TestFlight balance')
  }
  return b as TestBalance
}

// No account cache writes. A newer request, a different session or an unmount
// invalidates the previous result, even if a transport ignores the abort.
export function watchTestBalance(
  read: (signal: AbortSignal) => Promise<unknown>,
  publish: (view: BalanceView) => void,
) {
  let current: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  function cancel() {
    clearTimeout(timer)
    current?.abort()
  }
  async function refresh() {
    if (stopped) return
    cancel()
    const request = new AbortController()
    current = request
    const { signal } = request
    const deadline = setTimeout(() => {
      request.abort()
      publish({ kind: 'error' })
    }, 12000)
    signal.addEventListener('abort', () => clearTimeout(deadline), { once: true })
    try {
      const result = await read(signal)
      if (signal.aborted) return
      if (result === productionStore) {
        publish({ kind: 'official' })
        return
      }
      const balance = parseTestBalance(result)
      const until = balance.planExpiresAt
      if (until !== null) {
        const delay = until - Date.now()
        if (delay <= 0) throw new Error('Stale TestFlight balance')
        timer = setTimeout(() => {
          publish({ kind: 'loading' })
          void refresh()
        }, Math.min(delay + 250, 2_147_483_647))
      }
      publish({ kind: 'sandbox', balance })
    } catch (err) {
      if (signal.aborted) return
      const e = err as { status?: number; code?: string } | null
      publish(e?.status === 403 && e.code === 'sandbox_not_authorized'
        ? { kind: 'official' } : { kind: 'error' })
    } finally {
      clearTimeout(deadline)
    }
  }
  return { refresh, stop() { stopped = true; cancel() } }
}
