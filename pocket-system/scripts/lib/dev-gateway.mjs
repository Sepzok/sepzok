export const DEV_GATEWAY_ORIGIN = 'http://127.0.0.1:18402'
export const DEV_GATEWAY_HEALTH = `${DEV_GATEWAY_ORIGIN}/health`

/**
 * @returns {Promise<'ready' | 'down' | 'occupied'>}
 */
export async function probeLocalGateway(fetchFn = fetch) {
  try {
    const res = await fetchFn(DEV_GATEWAY_HEALTH)
    if (!res.ok) return 'occupied'
    const body = await res.json()
    if (body && body.ok === true && typeof body.version === 'string') {
      return 'ready'
    }
    return 'occupied'
  } catch {
    return 'down'
  }
}

export async function waitLocalGatewayReady(
  fetchFn = fetch,
  { tries = 40, delayMs = 100 } = {},
) {
  for (let i = 0; i < tries; i++) {
    const state = await probeLocalGateway(fetchFn)
    if (state === 'ready') return
    if (state === 'occupied') {
      throw new Error(
        '127.0.0.1:18402 is in use but is not the Sepzok gateway. Stop that process, then run npm run dev again.',
      )
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs))
  }
  throw new Error('本机互联没有在时限内起来。')
}
