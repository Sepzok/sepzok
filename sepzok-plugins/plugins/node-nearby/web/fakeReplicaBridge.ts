/**
 * Test-only: install an async Android replica bridge on `globalThis.window`.
 * `reply(method, body)` returns the raw envelope string; it is delivered through
 * `window.__sepzokReplicaRpcDone` on a later tick, like the native side does.
 */
type FakeBridgeWindow = {
  SepzokAndroid?: {
    openAppReplicaRpcStart?: (
      token: string,
      method: string,
      body: string | null,
      callId: string,
    ) => void
  }
  __sepzokHostBridgeToken?: string
  __sepzokReplicaRpcDone?: (callId: string, raw: string) => void
  dispatchEvent?: (ev: unknown) => boolean
}

export async function withFakeReplicaBridge<T>(
  reply: (method: string, body: Record<string, unknown> | null) => string,
  run: () => Promise<T>,
): Promise<T> {
  const g = globalThis as unknown as { window: FakeBridgeWindow }
  const prev = g.window
  const win: FakeBridgeWindow = {
    __sepzokHostBridgeToken: 'tok',
    dispatchEvent: () => true,
    SepzokAndroid: {
      openAppReplicaRpcStart: (_token, method, body, callId) => {
        const parsed =
          body == null ? null : (JSON.parse(body) as Record<string, unknown>)
        const raw = reply(method, parsed)
        setTimeout(() => win.__sepzokReplicaRpcDone?.(callId, raw), 0)
      },
    },
  }
  g.window = win
  try {
    return await run()
  } finally {
    g.window = prev
  }
}
