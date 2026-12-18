import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import {
  canOpenHostAppSettings,
  openHostAppSettings,
} from '../../../src/lib/hostPermissions.ts'
import { recordAndKeepMessage } from '../../../src/lib/diagnostics/userFacingError.ts'
import { onDeviceTestErrorFromUnknown } from '../../../src/lib/ondevice/testError.ts'
import { useT } from '../../../src/lib/i18n/react'
import {
  formatSpeechAsrTestFail,
  formatSpeechAsrTestOk,
  hostTestRecognizeWav,
  loadSpeechTestCatalog,
  reportSpeechAsrEmptyResult,
  resolveSpeechTestAvailability,
  speechAsrTestModelLabel,
} from '../../../src/lib/speech/hostSpeechTest.ts'
import { isOnDeviceNeedsManualStart } from '../../../src/lib/speech/surfaceErrors.ts'
import {
  isMicPermissionDenied,
  isMicPermissionError,
  isMicSourceBusy,
  startWavRecording,
  WAV_MAX_SECONDS,
  type WavRecording,
} from './recordWav.ts'
import {
  loadSpeechIoPrefs,
  SPEECH_IO_CHANGE_EVENT,
} from '../../../src/lib/speech/ioPrefs.ts'
import {
  speechRmsForCeilingLevel,
  speechRmsForPresenceLevel,
} from '../../../src/lib/speech/pcmDenoise.ts'
import { useLiveMicLevel } from '../../../src/lib/speech/useLiveMicLevel.ts'
import {
  resolvePendingAfterMicGrant,
  resolveVoiceHoldLabel,
  shouldAbortMicSession,
} from '../../../src/lib/speech/voiceComposer.ts'
import { LiveMicMeter } from '../../../src/components/LiveMicMeter'
import { SPEECH_ONDEVICE_CHANGE_EVENT } from '../../ondevice-engine-sherpa/web/ondevice/prefs.ts'
import { Button } from '../../../src/components/Button'
import { SettingsGroup } from '../../../src/components/SettingsGroup'
import { SettingsGroupItem } from '../../../src/components/SettingsGroupItem'

export function SpeechSettingsTestSection({
  onMessage,
}: {
  onMessage?: (msg: string) => void
}) {
  const t = useT()
  const fail = (err: unknown, fallback: string, uiMessage?: string) =>
    recordAndKeepMessage(err, fallback, {
      kind: 'host',
      tags: ['speech'],
      uiMessage: uiMessage ?? onDeviceTestErrorFromUnknown(err, fallback),
    })
  const [catalog, setCatalog] = useState<Awaited<
    ReturnType<typeof loadSpeechTestCatalog>
  > | null>(null)
  const [asrResult, setAsrResult] = useState('')
  const [busyAsr, setBusyAsr] = useState(false)
  const [error, setError] = useState('')
  const [needsManualStart, setNeedsManualStart] = useState(false)
  const [showMicSettings, setShowMicSettings] = useState(false)

  const recRef = useRef<WavRecording | null>(null)
  const [liveRec, setLiveRec] = useState<WavRecording | null>(null)
  const liveRms = useLiveMicLevel(liveRec)
  const [presenceLevel, setPresenceLevel] = useState(
    () => loadSpeechIoPrefs().asrPresenceLevel,
  )
  const [presenceCeil, setPresenceCeil] = useState(
    () => loadSpeechIoPrefs().asrPresenceCeil,
  )
  const sessionGen = useRef(0)
  const pendingAfterStart = useRef<'none' | 'stop' | 'cancel'>('none')
  const maxTimerRef = useRef<number | null>(null)
  const [, setPreparingMic] = useState(false)
  const [recording, setRecording] = useState(false)

  const refreshCatalog = useCallback(() => {
    void loadSpeechTestCatalog().then(setCatalog)
  }, [])

  useEffect(() => {
    refreshCatalog()
    const onPrefs = () => refreshCatalog()
    window.addEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, onPrefs)
    const onIo = () => {
      const prefs = loadSpeechIoPrefs()
      setPresenceLevel(prefs.asrPresenceLevel)
      setPresenceCeil(prefs.asrPresenceCeil)
    }
    window.addEventListener(SPEECH_IO_CHANGE_EVENT, onIo)
    return () => {
      window.removeEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, onPrefs)
      window.removeEventListener(SPEECH_IO_CHANGE_EVENT, onIo)
    }
  }, [refreshCatalog])

  const availability = resolveSpeechTestAvailability(undefined, catalog)

  const clearMaxTimer = () => {
    if (maxTimerRef.current != null) {
      window.clearTimeout(maxTimerRef.current)
      maxTimerRef.current = null
    }
  }

  const stopAndRecognize = async () => {
    const rec = recRef.current
    recRef.current = null
    setLiveRec(null)
    clearMaxTimer()
    setRecording(false)
    setPreparingMic(false)
    if (!rec) return
    setBusyAsr(true)
    setError('')
    setNeedsManualStart(false)
    try {
      const wav = await rec.stop()
      const result = await hostTestRecognizeWav(wav)
      const text = result.text.trim()
      const model = speechAsrTestModelLabel({
        asrResourceId: result.asrResourceId,
        catalog,
      })
      if (!text) {
        reportSpeechAsrEmptyResult()
        const empty = t('settings.speech.testAsrEmpty')
        setError(empty)
        setAsrResult('')
        onMessage?.(formatSpeechAsrTestFail(model, empty))
        return
      }
      setAsrResult(text)
      setError('')
      onMessage?.(formatSpeechAsrTestOk(model, text))
    } catch (err) {
      const raw = onDeviceTestErrorFromUnknown(
        err,
        t('settings.speech.testAsrFailed'),
      )
      const model = speechAsrTestModelLabel({ catalog })
      setError(formatSpeechAsrTestFail(model, raw))
      onMessage?.(formatSpeechAsrTestFail(model, raw))
      setNeedsManualStart(isOnDeviceNeedsManualStart(err))
    } finally {
      setBusyAsr(false)
    }
  }

  const startRec = async (gen: number) => {
    if (busyAsr || !availability.asr) {
      setPreparingMic(false)
      return
    }
    setError('')
    setShowMicSettings(false)
    const began = Date.now()
    try {
      const rec = await startWavRecording()
      const pending = resolvePendingAfterMicGrant({
        pending: pendingAfterStart.current,
        waitedMs: Date.now() - began,
      })
      if (
        shouldAbortMicSession({
          sessionGen: sessionGen.current,
          startGen: gen,
          pending,
        })
      ) {
        rec.cancel()
        setPreparingMic(false)
        return
      }
      recRef.current = rec
      setLiveRec(rec)
      setPreparingMic(false)
      setRecording(true)
      maxTimerRef.current = window.setTimeout(() => {
        void stopAndRecognize()
      }, WAV_MAX_SECONDS * 1000)
      if (pending === 'stop') {
        void stopAndRecognize()
        return
      }
    } catch (err) {
      setPreparingMic(false)
      if (isMicPermissionDenied(err)) {
        const canOpen =
          (isMicPermissionError(err) && err.canOpenSettings) ||
          canOpenHostAppSettings()
        setShowMicSettings(canOpen)
        setError(
          fail(err, t('settings.speech.testMicDenied'), t('settings.speech.testMicDenied')),
        )
        return
      }
      if (isMicSourceBusy(err)) {
        setShowMicSettings(canOpenHostAppSettings())
        setError(
          fail(err, t('settings.speech.testMicBusy'), t('settings.speech.testMicBusy')),
        )
        return
      }
      setError(fail(err, t('settings.speech.testMicDenied')))
    }
  }

  const onHoldPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (busyAsr || !availability.asr) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    sessionGen.current += 1
    pendingAfterStart.current = 'none'
    setPreparingMic(true)
    void startRec(sessionGen.current)
  }

  const onHoldPointerUp = () => {
    if (!recRef.current) {
      pendingAfterStart.current = 'stop'
      return
    }
    void stopAndRecognize()
  }

  const onHoldPointerCancel = () => {
    pendingAfterStart.current = 'cancel'
    sessionGen.current += 1
    clearMaxTimer()
    const rec = recRef.current
    recRef.current = null
    setLiveRec(null)
    rec?.cancel()
    setRecording(false)
    setPreparingMic(false)
  }

  const holdLabel = resolveVoiceHoldLabel({
    recording,
    recognizing: busyAsr,
    copy: {
      holdToTalk: t('settings.speech.testHoldSpeak'),
      releaseToFinish: t('settings.speech.testReleaseEnd'),
      recognizing: t('settings.speech.testAsrBusy'),
    },
  })

  return (
    <SettingsGroup title={t('settings.speech.test')}>
      <SettingsGroupItem>
      {availability.asrBlocked ? (
        <p className="speech-test-blocked">{availability.asrBlocked}</p>
      ) : null}
      <div className="speech-test-block">
        <button
          type="button"
          className={`speech-test-hold${recording ? ' is-on' : ''}`}
          disabled={!availability.asr || busyAsr}
          onPointerDown={onHoldPointerDown}
          onPointerUp={onHoldPointerUp}
          onPointerCancel={onHoldPointerCancel}
        >
          {holdLabel}
        </button>
        <LiveMicMeter
          rms={liveRms}
          floorRms={speechRmsForPresenceLevel(presenceLevel)}
          ceilRms={speechRmsForCeilingLevel(presenceCeil)}
          active={recording}
        />
        {showMicSettings ? (
          <Button
            size="sm"
            variant="ghost"
            className="speech-test-settings-btn"
            onClick={() => openHostAppSettings()}
          >
            {t('settings.speech.testOpenMicSettings')}
          </Button>
        ) : null}
        {asrResult ? (
          <p className="settings-section-preview speech-test-asr-result">{asrResult}</p>
        ) : null}
      </div>
      </SettingsGroupItem>
      {error ? (
        <SettingsGroupItem>
          <div className="settings-status-block">
            <p className="settings-error">{error}</p>
            {needsManualStart ? (
              <p className="settings-section-preview">{t('settings.speech.needsManualStart')}</p>
            ) : null}
          </div>
        </SettingsGroupItem>
      ) : null}
    </SettingsGroup>
  )
}
