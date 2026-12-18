/**
 * Capture page is the consent. True only after the person finishes the gesture.
 * No listener, deny, or timeout yields false. There is no standing allow.
 */
export type SensorCaptureRequest = {
  slot: 'speech.mic' | 'device.camera'
  sessionId: string
  requesterName?: string
  purpose?: string
}

export type SensorCaptureBytes = {
  base64: string
  contentType: string
  pathname: string
}

export type SensorConsentResult = {
  allowed: boolean
  captured: SensorCaptureBytes | null
}

type ConsentListener = (opts: SensorCaptureRequest) => void

const CAPTURE_MS = 60_000
let captureMs = CAPTURE_MS
let listener: ConsentListener | null = null
let pending: { resolve: (result: SensorConsentResult) => void } | null = null

export function bindMineSensorConsent(fn: ConsentListener | null): void {
  listener = fn
}

/** Tests shorten the no-gesture timeout. Production stays at 60s. */
export function setSensorCaptureTimeoutForTests(ms: number | null): void {
  captureMs = ms == null ? CAPTURE_MS : ms
}

export function requestMineSensorConsent(
  opts: SensorCaptureRequest,
): Promise<SensorConsentResult> {
  if (!listener) return Promise.resolve({ allowed: false, captured: null })
  return new Promise((resolve) => {
    if (pending) pending.resolve({ allowed: false, captured: null })
    let settled = false
    const finish = (result: SensorConsentResult) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (pending?.resolve === finish) pending = null
      resolve(result)
    }
    const timer = setTimeout(() => finish({ allowed: false, captured: null }), captureMs)
    pending = { resolve: finish }
    listener!(opts)
  })
}

export function completeMineSensorConsent(
  allowed: boolean,
  captured?: SensorCaptureBytes | null,
): void {
  const p = pending
  pending = null
  p?.resolve({
    allowed,
    captured: allowed ? captured ?? null : null,
  })
}
