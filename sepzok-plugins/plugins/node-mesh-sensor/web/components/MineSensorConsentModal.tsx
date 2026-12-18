import { useEffect, useRef, useState } from 'react'
import { useT } from '../../../../src/lib/i18n/react'
import {
  bindMineSensorConsent,
  completeMineSensorConsent,
  type SensorCaptureBytes,
  type SensorCaptureRequest,
} from '../../../../src/lib/meshBridge.ts'
import { androidHostPluginIds } from '../../../../src/lib/androidHostPlugins.generated.ts'
import { startWavRecording, type WavRecording } from '../../../speech-capture/web/recordWav.ts'

type CapturePhase = 'idle' | 'recording' | 'sent'

type NativeWindow = Window & {
  __sepzokHostBridgeToken?: string
  __sepzokCompleteSensorCapture?: (allowed: boolean) => void
  SepzokAndroid?: {
    pluginCall?: (token: string, pluginId: string, method: string, bodyJson: string) => string
  }
  webkit?: {
    messageHandlers?: {
      sepzokSensorCapture?: { postMessage: (body: unknown) => void }
    }
  }
}

function hostWindow(): NativeWindow {
  return globalThis as unknown as NativeWindow
}

function notifyNative(allowed: boolean): void {
  const w = hostWindow()
  const token = w.__sepzokHostBridgeToken?.trim() || ''
  try {
    const android = w.SepzokAndroid
    if (android && typeof android.pluginCall === 'function') {
      android.pluginCall(token, androidHostPluginIds.sensor, 'complete', JSON.stringify({ token, allowed }))
    }
  } catch {
    /* bridge missing */
  }
  try {
    w.webkit?.messageHandlers?.sepzokSensorCapture?.postMessage({ token, allowed })
  } catch {
    /* bridge missing */
  }
}

function notifyCapture(allowed: boolean, captured?: SensorCaptureBytes | null): void {
  notifyNative(allowed)
  completeMineSensorConsent(allowed, captured)
}

/**
 * Mic did not produce a clip.
 * The todo sees an allowed gesture with no bytes (录音失败).
 * The peer session is denied, not granted.
 */
export function settleFailedMicCapture(): void {
  notifyNative(false)
  completeMineSensorConsent(true, null)
}

/**
 * Bottom capture sheet.
 * Camera shutter and a finished mic clip report allow.
 * A mic that never yields bytes does not allow the peer session.
 * 拒绝 and the 60s timer resolve false.
 */
export function MineSensorConsentModal() {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [req, setReq] = useState<SensorCaptureRequest | null>(null)
  const [phase, setPhase] = useState<CapturePhase>('idle')
  const settled = useRef(false)
  const recording = useRef<WavRecording | null>(null)

  function present(next: SensorCaptureRequest) {
    settled.current = false
    setReq(next)
    setPhase('idle')
    setOpen(true)
  }

  useEffect(() => {
    const w = window as NativeWindow
    w.__sepzokCompleteSensorCapture = notifyCapture
    bindMineSensorConsent((opts) => present(opts))
    const onNative = (ev: Event) => {
      const detail = (ev as CustomEvent<SensorCaptureRequest>).detail
      if (!detail || (detail.slot !== 'speech.mic' && detail.slot !== 'device.camera')) {
        return
      }
      present({
        slot: detail.slot,
        sessionId: String(detail.sessionId || ''),
        requesterName: detail.requesterName,
        purpose: detail.purpose,
      })
    }
    window.addEventListener('sepzok-sensor-capture', onNative)
    return () => {
      bindMineSensorConsent(null)
      window.removeEventListener('sepzok-sensor-capture', onNative)
      if (w.__sepzokCompleteSensorCapture === notifyCapture) {
        delete w.__sepzokCompleteSensorCapture
      }
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => finish(false), 60_000)
    return () => window.clearTimeout(timer)
  }, [open, req?.sessionId])

  function dropRecording(): void {
    const rec = recording.current
    recording.current = null
    rec?.cancel()
  }

  function failMicRecord(): void {
    if (settled.current) return
    settled.current = true
    dropRecording()
    settleFailedMicCapture()
    setOpen(false)
  }

  function finish(allowed: boolean, captured?: SensorCaptureBytes | null) {
    if (settled.current) return
    settled.current = true
    if (!allowed) dropRecording()
    if (allowed) {
      setPhase('sent')
      notifyCapture(true, captured)
      window.setTimeout(() => setOpen(false), 700)
      return
    }
    notifyCapture(false)
    setOpen(false)
  }

  async function beginMic() {
    try {
      const rec = await startWavRecording()
      if (settled.current) {
        rec.cancel()
        return
      }
      recording.current = rec
      setPhase('recording')
    } catch {
      failMicRecord()
    }
  }

  async function endMic() {
    const rec = recording.current
    recording.current = null
    if (!rec) {
      failMicRecord()
      return
    }
    try {
      const wav = await rec.stop()
      if (settled.current) return
      const base64 = wav.audioBase64.trim()
      if (!base64) {
        failMicRecord()
        return
      }
      finish(true, {
        base64,
        contentType: 'audio/wav',
        pathname: `material/${Date.now()}.wav`,
      })
    } catch {
      failMicRecord()
    }
  }

  if (!open || !req) return null

  const kind =
    req.slot === 'device.camera'
      ? t('settings.mineDevices.captureKindCamera')
      : t('settings.mineDevices.captureKindMic')
  const name = req.requesterName?.trim() || t('settings.mineDevices.captureRequesterFallback')

  return (
    <div className="sensor-capture-sheet" data-testid="mine-sensor-consent-modal" role="dialog">
      <p className="sensor-capture-title" data-testid="mine-sensor-consent-body">
        {t('settings.mineDevices.captureTitle', { name, kind })}
      </p>
      {req.purpose ? (
        <p className="sensor-capture-purpose">{req.purpose}</p>
      ) : null}
      {phase === 'sent' ? (
        <p className="sensor-capture-sent" data-testid="mine-sensor-capture-sent">
          {t('settings.mineDevices.captureSent')}
        </p>
      ) : (
        <div className="sensor-capture-actions">
          {req.slot === 'device.camera' ? (
            <button
              type="button"
              className="btn btn-primary sensor-capture-btn"
              data-testid="mine-sensor-capture-shutter"
              onClick={() => finish(true)}
            >
              {t('settings.mineDevices.captureShutter')}
            </button>
          ) : phase === 'recording' ? (
            <button
              type="button"
              className="btn btn-primary sensor-capture-btn"
              data-testid="mine-sensor-capture-done"
              onClick={() => void endMic()}
            >
              {t('settings.mineDevices.captureMicDone')}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary sensor-capture-btn"
              data-testid="mine-sensor-capture-start"
              onClick={() => void beginMic()}
            >
              {t('settings.mineDevices.captureMicStart')}
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost sensor-capture-btn"
            data-testid="mine-sensor-capture-deny"
            onClick={() => finish(false)}
          >
            {t('settings.mineDevices.sensorDeny')}
          </button>
        </div>
      )}
    </div>
  )
}
