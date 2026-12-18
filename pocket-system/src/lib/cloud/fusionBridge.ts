/** Open channels have no carrier-login plugin. */

export type FusionBridgeResult =
  | { ok: true; verifyToken: string }
  | { ok: false; code: string }

export function hostBridgeToken(): string {
  return ''
}

export function fusionAuthAvailable(): boolean {
  return false
}

export function parseFusionBridgeResult(_raw: unknown): FusionBridgeResult {
  return { ok: false, code: 'unavailable' }
}

export function startAndroidFusion(_input: {
  schemeCode: string
  authToken: string
  apiBase: string
}): FusionBridgeResult {
  return { ok: false, code: 'unavailable' }
}

export function startIosFusion(_input: {
  schemeCode: string
  authToken: string
  apiBase: string
}): Promise<FusionBridgeResult> {
  return Promise.resolve({ ok: false, code: 'unavailable' })
}
