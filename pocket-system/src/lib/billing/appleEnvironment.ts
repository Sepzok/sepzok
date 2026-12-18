import { hostToken } from '../pluginRoleCall.ts'

export type AppleEnvironment = 'Sandbox' | 'Production'

// The same signed binary can be installed through TestFlight or the App Store.
// An empty catalog request asks the host to verify the AppTransaction without
// looking up products, opening a payment sheet or refreshing the receipt.
let sequence = 0
export function appleEnvironment(page: Window, signal?: AbortSignal): Promise<AppleEnvironment> {
  return new Promise((resolve, reject) => {
    const bridge = page.SepzokIos
    const token = hostToken(page)
    if (!bridge?.storePurchaseProducts || !token || signal?.aborted) {
      reject(new Error('Store environment unavailable'))
      return
    }
    const id = 'environment-' + String(++sequence)
    function finish(value?: unknown) {
      page.clearTimeout(timer)
      page.removeEventListener('sepzok-store-purchase', receive)
      signal?.removeEventListener('abort', cancel)
      if (value === 'Sandbox' || value === 'Production') resolve(value)
      else reject(new Error('Store environment unavailable'))
    }
    function cancel() { finish() }
    function receive(event: Event) {
      const result = (event as CustomEvent).detail
      if (result?.catalogRequest !== id) return
      finish(result.ok === true && result.phase === 'products' ? result.environment : undefined)
    }
    const timer = page.setTimeout(cancel, 10000)
    signal?.addEventListener('abort', cancel, { once: true })
    page.addEventListener('sepzok-store-purchase', receive)
    try {
      const started = bridge.storePurchaseProducts(token, [], id)
      if (started !== true && started !== 1 && started !== '1') cancel()
    } catch {
      cancel()
    }
  })
}
