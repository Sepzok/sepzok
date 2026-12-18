import {
  forwardRef,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ClipboardEventHandler,
  type KeyboardEventHandler,
  type MutableRefObject,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { recordAndSoftMessage } from '../lib/diagnostics/userFacingError'
import { useT } from '../lib/i18n/react'
import { isOnDeviceNeedsManualStart } from '../lib/speech/surfaceErrors.ts'
import { requestHostCapabilitySheet } from '../lib/ondevice/capabilitySheet.ts'
import {
  canOpenHostAppSettings,
  openHostAppSettings,
} from '../lib/hostPermissions.ts'
import {
  isMicPermissionDenied,
  isMicPermissionError,
  isMicSourceBusy,
  startWavRecording,
  WAV_MAX_SECONDS,
  type EncodedWav,
  type WavRecording,
} from '../lib/speech/speechBridge.generated.ts'
import { createLiveAsrPump } from '../lib/speech/liveListen.ts'
import {
  FIELD_HOLD_MS,
  FIELD_HOLD_SLOP_PX,
  fieldHoldVoiceAllowed,
  modeAfterTranscript,
  resolveFieldHoldVoicePhase,
  resolveFieldNativeMenu,
  resolveFieldPlaceholder,
  resolvePendingAfterMicGrant,
  resolveVoiceHoldLabel,
  shouldAbortMicSession,
  voiceRecognizeJournalContext,
  type VoiceComposerMode,
  type VoicePendingAfterStart,
} from '../lib/speech/voiceComposer.ts'
import {
  clearStudioComposerVoiceArm,
  subscribeStudioComposerVoiceArm,
  takeStudioComposerVoiceArm,
} from '../lib/mobile/studioVoiceArm.ts'
import {
  loadSpeechIoPrefs,
  SPEECH_IO_CHANGE_EVENT,
} from '../lib/speech/ioPrefs.ts'
import {
  speechRmsForCeilingLevel,
  speechRmsForPresenceLevel,
} from '../lib/speech/pcmDenoise.ts'
import { useLiveMicLevel } from '../lib/speech/useLiveMicLevel.ts'
import {
  beginAutoSpeechScene,
  endAutoSpeechScene,
  primeMicOpenSfx,
} from '../lib/speech/micOpenSfx.ts'
import './composer/voice-first-composer.css'
import {
  ComposerKeyboardIcon,
  ComposerMicIcon,
} from './composer/ComposerIcons'
import { VoiceActivityBars } from './composer/VoiceActivityBars'
import { measureComposerNeedsMultiline } from './composer/composerBoxLayout'
import {
  fitTextareaToContent,
  observeTextareaFitWidth,
} from './composer/fitTextareaToContent'
import { HostComposerDraft } from './composer/HostComposerDraft'
import { VoiceHoldCue } from './VoiceHoldCue'

function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (!ref) return
  if (typeof ref === 'function') ref(value)
  else (ref as MutableRefObject<T | null>).current = value
}

export type VoiceFirstComposerProps = {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  voiceAvailable: boolean
  /**
   * False when this package has no speech-capture plugin: no mic slot at all,
   * not a mic that opens a setup sheet.
   */
  showVoiceEntry?: boolean
  mode: VoiceComposerMode
  onModeChange: (mode: VoiceComposerMode) => void
  recognizeWav: (input: {
    audioBase64: string
    format: string
    sampleRate: number
  }) => Promise<string>
  onError?: (message: string) => void
  textareaClassName?: string
  compact?: boolean
  /** Camera — sits inside the input border, left. */
  leading?: ReactNode
  /** Plus / more tools — sits inside the field, in the trailing cluster. */
  aside?: ReactNode
  /** Send / stop / close — sits inside the field, after aside. */
  trailing?: ReactNode
  onFocus?: () => void
  onPaste?: ClipboardEventHandler<HTMLTextAreaElement>
  onKeyDown?: KeyboardEventHandler<HTMLTextAreaElement>
  ariaLabel?: string
  copyPrefix?: 'studio.composer' | 'library.assistant'
  /** When true, journal tags on-device ASR instead of cloud. */
  ondeviceAsrRecognize?: boolean
  /** Studio: deep link to settings → speech when voice unavailable. */
  onOpenSpeechSettings?: () => void
  /** Studio only: persist login / mic / speech-start copy into the transcript. */
  onCapabilityHint?: (message: string) => void
  /**
   * When false, do not take chat-hold / studio voice arm (home-hold underlay
   * mirrors chrome but must not steal the live composer).
   */
  listenVoiceArm?: boolean
}

export const VoiceFirstComposer = forwardRef<
  HTMLTextAreaElement,
  VoiceFirstComposerProps
>(function VoiceFirstComposer(
  {
    value,
    onChange,
    placeholder,
    disabled,
    voiceAvailable,
    showVoiceEntry = true,
    mode,
    onModeChange,
    recognizeWav,
    onError,
    textareaClassName = '',
    compact = false,
    leading = null,
    aside = null,
    trailing = null,
    onFocus,
    onPaste,
    onKeyDown,
    ariaLabel,
    copyPrefix = 'studio.composer',
    ondeviceAsrRecognize = false,
    onOpenSpeechSettings,
    onCapabilityHint,
    listenVoiceArm = true,
  },
  ref,
) {
  const t = useT()
  const recRef = useRef<WavRecording | null>(null)
  const [liveRec, setLiveRec] = useState<WavRecording | null>(null)
  const liveRms = useLiveMicLevel(liveRec)
  const [presenceLevel, setPresenceLevel] = useState(
    () => loadSpeechIoPrefs().asrPresenceLevel,
  )
  const [presenceCeil, setPresenceCeil] = useState(
    () => loadSpeechIoPrefs().asrPresenceCeil,
  )
  const livePumpRef = useRef<{ stop: () => Promise<void> } | null>(null)
  const sessionGen = useRef(0)
  const pendingAfterStart = useRef<VoicePendingAfterStart>('none')
  const maxTimerRef = useRef<number | null>(null)
  const [preparingMic, setPreparingMic] = useState(false)
  const [recording, setRecording] = useState(false)
  const [recognizing, setRecognizing] = useState(false)
  const [holdFinger, setHoldFinger] = useState<{ x: number; y: number } | null>(
    null,
  )
  const [fieldListening, setFieldListening] = useState(false)
  const [nativeMenu, setNativeMenu] = useState(false)
  const fieldHoldTimerRef = useRef<number | null>(null)
  const fieldHoldOriginRef = useRef<{ x: number; y: number } | null>(null)
  const fieldHoldStartedRef = useRef(false)
  const [liveText, setLiveText] = useState('')
  const [showMicSettings, setShowMicSettings] = useState(false)
  const [showSpeechStart, setShowSpeechStart] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const boxRef = useRef<HTMLDivElement | null>(null)
  const leadRef = useRef<HTMLDivElement | null>(null)
  const trailRef = useRef<HTMLDivElement | null>(null)
  const [multiline, setMultiline] = useState(() => value.includes('\n'))
  const voiceEntryOn = showVoiceEntry
  const showVoice = voiceEntryOn && voiceAvailable && mode === 'voice'
  const hasLead = leading != null

  const syncTextLayout = () => {
    const el = textareaRef.current
    const box = boxRef.current
    if (!el || !box || showVoice) {
      setMultiline(false)
      return
    }
    setMultiline(
      measureComposerNeedsMultiline({
        value: el.value,
        textarea: el,
        box,
      }),
    )
    fitTextareaToContent(el)
  }

  useLayoutEffect(() => {
    assignRef(ref, textareaRef.current)
    return () => assignRef(ref, null)
  }, [ref, showVoice])

  useLayoutEffect(() => {
    if (showVoice) return
    syncTextLayout()
  }, [value, showVoice, hasLead])

  useEffect(() => {
    if (showVoice) return
    const el = textareaRef.current
    const box = boxRef.current
    if (!el) return
    const stopFit = observeTextareaFitWidth(el, () => {
      syncTextLayout()
    })
    if (!box) return stopFit
    const ro = new ResizeObserver(() => {
      syncTextLayout()
    })
    ro.observe(box)
    const trail = trailRef.current
    if (trail) ro.observe(trail)
    return () => {
      stopFit()
      ro.disconnect()
    }
  }, [showVoice, voiceAvailable])

  const label = (key: string) => t(`${copyPrefix}.${key}`)

  const fail = (message: string) => {
    onError?.(message)
  }

  useEffect(() => {
    if (!onCapabilityHint || !showMicSettings) return
    onCapabilityHint(label('micDenied'))
  }, [onCapabilityHint, showMicSettings, copyPrefix, t])

  useEffect(() => {
    if (!onCapabilityHint || !showSpeechStart) return
    onCapabilityHint(label('openSpeechSettingsStart'))
  }, [onCapabilityHint, showSpeechStart, copyPrefix, t])

  const clearMaxTimer = () => {
    if (maxTimerRef.current != null) {
      window.clearTimeout(maxTimerRef.current)
      maxTimerRef.current = null
    }
  }

  const stopLivePump = async () => {
    const pump = livePumpRef.current
    livePumpRef.current = null
    if (pump) await pump.stop()
  }

  const stopAndRecognize = async () => {
    const rec = recRef.current
    recRef.current = null
    setLiveRec(null)
    clearMaxTimer()
    setRecording(false)
    setPreparingMic(false)
    if (!rec) {
      setLiveText('')
      setFieldListening(false)
      fieldHoldStartedRef.current = false
      return
    }
    setRecognizing(true)
    let wav: EncodedWav | null = null
    try {
      await stopLivePump()
      wav = await rec.stop()
      const text = (await recognizeWav(wav)).trim()
      if (!text) {
        fail(label('emptyTranscript'))
        return
      }
      onChange(value.trim() ? `${value.trim()} ${text}` : text)
      if (showVoice) onModeChange(modeAfterTranscript(text))
      onError?.('')
    } catch (err) {
      const raw = err instanceof Error ? err.message : label('recordFailed')
      const sized = wav ? `${raw} (asrB64=${wav.audioBase64.length})` : raw
      if (isOnDeviceNeedsManualStart(err)) setShowSpeechStart(true)
      fail(
        recordAndSoftMessage(
          new Error(sized),
          voiceRecognizeJournalContext(Boolean(wav), {
            ondevice: ondeviceAsrRecognize,
          }),
        ),
      )
    } finally {
      setRecognizing(false)
      setLiveText('')
      setFieldListening(false)
      fieldHoldStartedRef.current = false
    }
  }

  const startRec = async (gen: number) => {
    if (disabled || recognizing) {
      setPreparingMic(false)
      return
    }
    onError?.('')
    setShowMicSettings(false)
    setShowSpeechStart(false)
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
      setLiveText('')
      const pump = createLiveAsrPump({
        snapshot: () => rec.snapshot(),
        recognize: recognizeWav,
        onPartial: (text) => {
          if (recRef.current === rec) setLiveText(text)
        },
      })
      livePumpRef.current = pump
      pump.start()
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
        fail(label('micDenied'))
        return
      }
      if (isMicSourceBusy(err)) {
        setShowMicSettings(canOpenHostAppSettings())
        fail(label('micBusy'))
        return
      }
      fail(err instanceof Error ? err.message : label('micDenied'))
    }
  }

  const clearFieldHoldTimer = () => {
    if (fieldHoldTimerRef.current != null) {
      window.clearTimeout(fieldHoldTimerRef.current)
      fieldHoldTimerRef.current = null
    }
    fieldHoldOriginRef.current = null
  }

  const abortMicSession = () => {
    pendingAfterStart.current = 'cancel'
    sessionGen.current += 1
    clearMaxTimer()
    clearFieldHoldTimer()
    recRef.current?.cancel()
    recRef.current = null
    setLiveRec(null)
    void stopLivePump()
    setRecording(false)
    setPreparingMic(false)
    setLiveText('')
    setFieldListening(false)
    fieldHoldStartedRef.current = false
  }

  useEffect(() => {
    if (!showVoice) return
    beginAutoSpeechScene(copyPrefix)
    return () => endAutoSpeechScene(copyPrefix)
  }, [showVoice, copyPrefix])

  useEffect(() => {
    return () => {
      pendingAfterStart.current = 'cancel'
      sessionGen.current += 1
      clearMaxTimer()
      if (fieldHoldTimerRef.current != null) {
        window.clearTimeout(fieldHoldTimerRef.current)
        fieldHoldTimerRef.current = null
      }
      recRef.current?.cancel()
      recRef.current = null
      setLiveRec(null)
      void stopLivePump()
    }
  }, [])

  useEffect(() => {
    const sync = () => {
      const prefs = loadSpeechIoPrefs()
      setPresenceLevel(prefs.asrPresenceLevel)
      setPresenceCeil(prefs.asrPresenceCeil)
    }
    window.addEventListener(SPEECH_IO_CHANGE_EVENT, sync)
    return () => window.removeEventListener(SPEECH_IO_CHANGE_EVENT, sync)
  }, [])

  useEffect(() => {
    if (disabled && recRef.current) {
      abortMicSession()
      return
    }
    if (!showVoice && recRef.current && !fieldHoldStartedRef.current) {
      abortMicSession()
    }
  }, [showVoice, disabled])

  const onHoldPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (disabled || recognizing) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    setHoldFinger({ x: e.clientX, y: e.clientY })
    primeMicOpenSfx()
    sessionGen.current += 1
    pendingAfterStart.current = 'none'
    setPreparingMic(true)
    void startRec(sessionGen.current)
  }

  useEffect(() => {
    if (!listenVoiceArm) return
    const armFromChatHold = () => {
      if (!takeStudioComposerVoiceArm()) return
      if (disabled || recognizing) {
        clearStudioComposerVoiceArm()
        return
      }
      setHoldFinger({
        x: window.innerWidth / 2,
        y: window.innerHeight - 80,
      })
      primeMicOpenSfx()
      sessionGen.current += 1
      pendingAfterStart.current = 'none'
      setPreparingMic(true)
      void startRec(sessionGen.current)
    }
    armFromChatHold()
    return subscribeStudioComposerVoiceArm(armFromChatHold)
  }, [disabled, recognizing, listenVoiceArm])

  const onHoldPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!preparingMic && !recording && !recognizing) return
    setHoldFinger({ x: e.clientX, y: e.clientY })
  }

  const onHoldPointerUp = () => {
    if (!recRef.current) {
      pendingAfterStart.current = 'stop'
      return
    }
    void stopAndRecognize()
  }

  const canFieldHold = fieldHoldVoiceAllowed({
    voiceAvailable: voiceEntryOn && voiceAvailable,
    classicVoiceMode: showVoice,
    disabled: Boolean(disabled),
    recognizing,
    nativeMenu,
  })

  const beginFieldHold = (clientX: number, clientY: number) => {
    fieldHoldStartedRef.current = true
    fieldHoldTimerRef.current = null
    setFieldListening(true)
    setHoldFinger({ x: clientX, y: clientY })
    primeMicOpenSfx()
    sessionGen.current += 1
    pendingAfterStart.current = 'none'
    setPreparingMic(true)
    textareaRef.current?.blur()
    void startRec(sessionGen.current)
  }

  const onFieldPointerDown = (e: PointerEvent<HTMLTextAreaElement>) => {
    if (!canFieldHold) return
    fieldHoldStartedRef.current = false
    if (fieldHoldTimerRef.current != null) {
      window.clearTimeout(fieldHoldTimerRef.current)
    }
    fieldHoldOriginRef.current = { x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture(e.pointerId)
    fieldHoldTimerRef.current = window.setTimeout(() => {
      const origin = fieldHoldOriginRef.current
      if (!origin) return
      beginFieldHold(origin.x, origin.y)
    }, FIELD_HOLD_MS)
  }

  const onFieldPointerMove = (e: PointerEvent<HTMLTextAreaElement>) => {
    const origin = fieldHoldOriginRef.current
    if (!origin) return
    const movePx = Math.hypot(e.clientX - origin.x, e.clientY - origin.y)
    if (fieldHoldStartedRef.current) {
      setHoldFinger({ x: e.clientX, y: e.clientY })
      return
    }
    if (
      resolveFieldHoldVoicePhase({
        elapsedMs: 0,
        movePx,
        slopPx: FIELD_HOLD_SLOP_PX,
      }) === 'cancel'
    ) {
      clearFieldHoldTimer()
      try {
        e.currentTarget.releasePointerCapture(e.pointerId)
      } catch {
        /* already released */
      }
    }
  }

  const finishFieldPointer = () => {
    const started = fieldHoldStartedRef.current
    clearFieldHoldTimer()
    if (!started) {
      setNativeMenu(resolveFieldNativeMenu('tap'))
      return
    }
    setNativeMenu(resolveFieldNativeMenu('hold'))
    if (!recRef.current) {
      pendingAfterStart.current = 'stop'
      return
    }
    void stopAndRecognize()
  }

  const cancelFieldPointer = () => {
    if (fieldHoldStartedRef.current || preparingMic || recording) {
      abortMicSession()
      setHoldFinger(null)
      return
    }
    clearFieldHoldTimer()
  }

  const holdLabel = resolveVoiceHoldLabel({
    recording,
    recognizing,
    liveText,
    copy: {
      holdToTalk: label('holdToTalk'),
      releaseToFinish: label('releaseToFinish'),
      recognizing: label('recognizing'),
    },
  })
  const hasLive = Boolean(liveText.trim()) && (recording || recognizing)
  const boxClass = [
    'voice-first-composer',
    'voice-first-composer-box',
    showVoice ? 'is-voice' : 'is-text',
    !showVoice && multiline ? 'is-multiline' : '',
    fieldListening || (canFieldHold && (preparingMic || recording))
      ? 'is-field-listening'
      : '',
    !showVoice && !canFieldHold ? 'is-native-menu' : '',
    fieldListening && recording ? 'is-recording' : '',
    hasLead ? 'has-lead' : '',
    compact ? 'is-compact' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={`voice-first-composer-wrap${compact ? ' is-compact' : ''}`}>
      <div ref={boxRef} className={boxClass}>
        {hasLead ? (
          <div ref={leadRef} className="voice-first-composer-lead">
            {leading}
          </div>
        ) : null}
        {holdFinger && (preparingMic || recording || recognizing) ? (
          <VoiceHoldCue
            finger={holdFinger}
            text={liveText.trim() || holdLabel || label('holdToTalk')}
            listening={recording}
            recognizing={recognizing}
            showBars={false}
          />
        ) : null}
        {showVoice ? (
          <>
            <button
              type="button"
              className={`voice-first-hold${
                recording ? ' is-recording' : ''
              }${recognizing ? ' is-busy' : ''}${
                preparingMic ? ' is-preparing' : ''
              }${hasLive ? ' has-live' : ''}`}
              disabled={disabled || recognizing}
              aria-label={holdLabel}
              onPointerDown={onHoldPointerDown}
              onPointerMove={onHoldPointerMove}
              onPointerUp={onHoldPointerUp}
              onPointerCancel={() => {
                pendingAfterStart.current = 'cancel'
                sessionGen.current += 1
                clearMaxTimer()
                recRef.current?.cancel()
                recRef.current = null
                setLiveRec(null)
                void stopLivePump()
                setRecording(false)
                setPreparingMic(false)
                setLiveText('')
              }}
            >
              <VoiceActivityBars
                rms={liveRms}
                floorRms={speechRmsForPresenceLevel(presenceLevel)}
                ceilRms={speechRmsForCeilingLevel(presenceCeil)}
                active={recording}
              />
              <span className="voice-first-hold-label">{holdLabel}</span>
            </button>
          </>
        ) : (
          <HostComposerDraft
            inputMode="area"
            ref={textareaRef}
            value={value}
            onValue={onChange}
            onChange={(e) => {
              fitTextareaToContent(e.currentTarget)
            }}
            onInput={(e) => {
              fitTextareaToContent(e.currentTarget)
              syncTextLayout()
            }}
            className={`voice-first-composer-input${
              textareaClassName ? ` ${textareaClassName}` : ''
            }`}
            placeholder={resolveFieldPlaceholder({
              placeholder,
              nativeMenu,
              holdToTalk: label('holdToTalk'),
              typedPlaceholder: label('placeholderTyped'),
            })}
            disabled={disabled}
            aria-label={ariaLabel}
            onFocus={onFocus}
            onBlur={() => setNativeMenu(resolveFieldNativeMenu('blur'))}
            onPaste={onPaste}
            onKeyDown={onKeyDown}
            onPointerDown={onFieldPointerDown}
            onPointerMove={onFieldPointerMove}
            onPointerUp={finishFieldPointer}
            onPointerCancel={cancelFieldPointer}
            onContextMenu={(e) => {
              if (canFieldHold) e.preventDefault()
            }}
            rows={1}
          />
        )}
        {!showVoice && (fieldListening || recording || preparingMic) ? (
          <VoiceActivityBars
            rms={liveRms}
            floorRms={speechRmsForPresenceLevel(presenceLevel)}
            ceilRms={speechRmsForCeilingLevel(presenceCeil)}
            active={recording}
          />
        ) : null}
        <div ref={trailRef} className="voice-first-composer-trail">
          {voiceEntryOn ? (
          <button
            type="button"
            className="voice-first-composer-toggle"
            disabled={
              disabled ||
              recognizing ||
              preparingMic ||
              recording ||
              fieldListening
            }
            aria-label={
              voiceAvailable
                ? showVoice
                  ? label('keyboard')
                  : label('voice')
                : label('voice')
            }
            onClick={() => {
              if (!voiceAvailable) {
                if (onOpenSpeechSettings) onOpenSpeechSettings()
                else requestHostCapabilitySheet('asr')
                return
              }
              onModeChange(showVoice ? 'text' : 'voice')
            }}
          >
            {voiceAvailable && showVoice ? (
              <ComposerKeyboardIcon />
            ) : (
              <ComposerMicIcon />
            )}
          </button>
          ) : null}
          {aside}
          {trailing}
        </div>
      </div>
      {showMicSettings ? (
        <button
          type="button"
          className="voice-first-open-settings"
          disabled={disabled || recording || recognizing}
          onClick={() => {
            openHostAppSettings()
          }}
        >
          {label('openSystemSettings')}
        </button>
      ) : null}
      {showSpeechStart && onOpenSpeechSettings ? (
        <button
          type="button"
          className="voice-first-open-settings"
          disabled={disabled || recording || recognizing}
          onClick={onOpenSpeechSettings}
        >
          {label('openSpeechSettingsStart')}
        </button>
      ) : null}
    </div>
  )
})
