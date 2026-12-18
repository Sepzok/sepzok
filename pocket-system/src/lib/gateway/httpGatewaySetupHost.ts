/**
 * Promise bridge for Studio HTTP gateway setup modal (same pattern as GatewayConfirmHost).
 */
import type { HttpGatewayShareDraft } from './httpGatewayShare.ts'

export type HttpGatewaySetupResult =
  | { saved: true; connectionId: string; reason?: undefined }
  | { saved: false; connectionId?: undefined; reason: 'cancel' | 'no_ui' }

export type HttpGatewaySetupRequest = {
  draft: HttpGatewayShareDraft
  source: 'presend' | 'agent'
}

type Pending = HttpGatewaySetupRequest & {
  resolve: (result: HttpGatewaySetupResult) => void
}

let pushSetup: ((state: Pending) => void) | null = null

export function setHttpGatewaySetupPusher(
  pusher: ((state: Pending) => void) | null,
): void {
  pushSetup = pusher
}

/**
 * Open the Studio HTTP gateway modal and wait for save/cancel.
 * Used by pre-send intercept and request_http_gateway tool.
 */
export function requestHttpGatewaySetup(
  draft: HttpGatewayShareDraft,
  source: 'presend' | 'agent' = 'presend',
): Promise<HttpGatewaySetupResult> {
  return new Promise((resolve) => {
    if (!pushSetup) {
      resolve({ saved: false, reason: 'no_ui' })
      return
    }
    pushSetup({ draft, source, resolve })
  })
}
