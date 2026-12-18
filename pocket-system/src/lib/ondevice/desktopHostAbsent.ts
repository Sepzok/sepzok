/**
 * Shipping builds that omit on-device engines resolve here.
 * The desktop dev host is not probed and does not open an event stream.
 */
import { desktopNativeEventName as nameDesktopNativeEvent } from './desktopHostEvents.ts'
export type DesktopRpcEnvelope = {
  ok: boolean
  status: number
  body: Record<string, unknown>
}

function unavailable(): DesktopRpcEnvelope {
  return { ok: false, status: 501, body: { error: 'desktop on-device host unavailable' } }
}

export function isDesktopOnDeviceReady(): boolean {
  return false
}

export function resetDesktopOnDeviceHostForTests(): void {}

export function desktopLlmRpc(
  _method: string,
  _body: Record<string, unknown> = {},
): DesktopRpcEnvelope {
  return unavailable()
}

export function desktopEngineRpc(
  _path: string,
  _method: string,
  _body: Record<string, unknown> = {},
): DesktopRpcEnvelope {
  return unavailable()
}

export async function probeDesktopOnDeviceHost(): Promise<boolean> {
  return false
}

export function bindDesktopOnDeviceHost(): () => void {
  return () => {}
}

/** Same event routing as the dev host. This envelope does not open a stream. */
export function desktopNativeEventName(ev: Record<string, unknown>): string {
  return nameDesktopNativeEvent(ev)
}
