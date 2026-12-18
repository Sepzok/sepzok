import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { recordAndKeepMessage } from '../../../src/lib/diagnostics/userFacingError.ts'
import { onDeviceTestErrorFromUnknown } from '../../../src/lib/ondevice/testError.ts'
import { useT } from '../../../src/lib/i18n/react'
import {
  formatSpeechTtsTestFail,
  formatSpeechTtsTestOk,
  hostTestSpeak,
  loadSpeechTestCatalog,
  revokeHostTestSpeakUrl,
  speechTtsTestModelLabel,
  speechTtsTestVoiceLabel,
} from '../../../src/lib/speech/hostSpeechTest.ts'
import { emotionRuntimePack, isEmotionRuntimePack } from '../../ondevice-engine-sherpa/web/ondevice/packs.ts'
import { SPEECH_ONDEVICE_CHANGE_EVENT } from '../../ondevice-engine-sherpa/web/ondevice/prefs.ts'
import { isOnDeviceNeedsManualStart } from '../../../src/lib/speech/surfaceErrors.ts'
import {
  buildTtsEmotionsView,
  selectTtsEmotion,
  selectedTtsEmotionId,
} from '../../../src/lib/speech/ttsEmotions.ts'
import {
  TTS_STYLE_MAX_CHARS,
  pluginSupportsTtsStyle,
  saveTtsStyle,
  selectedTtsStyle,
} from '../../../src/lib/speech/ttsStyle.ts'
import {
  TTS_SPEED_MAX,
  TTS_SPEED_MIN,
  saveTtsSpeed,
  selectedTtsSpeed,
} from '../../../src/lib/speech/ttsSpeed.ts'
import {
  buildTtsSpeakersView,
  previewTextForSpeaker,
  selectTtsSpeaker,
  type TtsSpeakerGroupId,
  type TtsSpeakerOption,
  type TtsSpeakersView,
} from '../../../src/lib/speech/ttsSpeakers.ts'
import type { SpeechCatalogView } from '../../../src/lib/speech/voiceComposer.ts'
import { Button } from '../../../src/components/Button'
import { Field, TextInput } from '../../../src/components/Field'
import { Modal } from '../../../src/components/Modal'
import { SettingsGroup } from '../../../src/components/SettingsGroup'
import { SettingsGroupItem } from '../../../src/components/SettingsGroupItem'
import { SettingsNavRow } from '../../../src/components/SettingsNavRow'

export function SpeechSettingsVoiceSection({
  pickerExtra,
  onOpenInstructPack,
  showEmotionChips,
  emotionPreparing,
  onMessage,
}: {
  pickerExtra?: ReactNode
  onOpenInstructPack?: () => void
  showEmotionChips: boolean
  emotionPreparing?: boolean
  onMessage?: (msg: string) => void
}) {
  const t = useT()
  const fail = (err: unknown, fallback: string) =>
    recordAndKeepMessage(err, fallback, {
      kind: 'host',
      tags: ['speech'],
      uiMessage: onDeviceTestErrorFromUnknown(err, fallback),
    })
  const [catalog, setCatalog] = useState<SpeechCatalogView | null>(null)
  const [prefsTick, setPrefsTick] = useState(0)
  const [open, setOpen] = useState(false)
  const [group, setGroup] = useState<TtsSpeakerGroupId | ''>('')
  const [previewing, setPreviewing] = useState(false)
  const [error, setError] = useState('')
  const [needsManualStart, setNeedsManualStart] = useState(false)
  const [speedDraft, setSpeedDraft] = useState(1)
  const [styleDraft, setStyleDraft] = useState('')
  const playerRef = useRef<HTMLAudioElement | null>(null)
  const previewSeq = useRef(0)

  const refreshCatalog = useCallback(() => {
    void loadSpeechTestCatalog().then(setCatalog)
  }, [])

  useEffect(() => {
    refreshCatalog()
    const onPrefs = () => {
      setPrefsTick((n) => n + 1)
      refreshCatalog()
    }
    window.addEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, onPrefs)
    return () => window.removeEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, onPrefs)
  }, [refreshCatalog])

  const view = useMemo(
    () => buildTtsSpeakersView(undefined, catalog),
    [catalog, prefsTick],
  )
  const emotions = useMemo(() => buildTtsEmotionsView(), [prefsTick])
  const speed = useMemo(() => selectedTtsSpeed(), [prefsTick])
  const showStyleField = pluginSupportsTtsStyle(view.pluginId)
  const storedStyle = useMemo(() => selectedTtsStyle(), [prefsTick])

  useEffect(() => {
    setSpeedDraft(speed)
  }, [speed, view.pluginId])

  useEffect(() => {
    setStyleDraft(storedStyle)
  }, [storedStyle, view.pluginId])

  useEffect(() => {
    if (!view.groups.length) {
      setGroup('')
      return
    }
    const selected = view.options.find((o) => o.id === view.selectedId)
    const next = selected?.group || view.groups[0].id
    setGroup((cur) => (view.groups.some((g) => g.id === cur) ? cur : next))
  }, [view])

  const selected = view.options.find((o) => o.id === view.selectedId)
  const visible = view.options.filter((o) => !group || o.group === group)
  const instructVoice = isEmotionRuntimePack(view.pluginId)
  const runtimeId = emotionRuntimePack()?.id
  const currentLabel = instructVoice && runtimeId
    ? t(`settings.speech.pack.${runtimeId}.title`)
    : selected?.label || t('settings.speech.voiceEmpty')
  const canOpenPicker = Boolean(view.options.length || pickerExtra || onOpenInstructPack)
  const previewHint = emotionPreparing
    ? t('settings.speech.voicePreparing')
    : t('settings.speech.voicePreviewing')

  const stopPreview = useCallback(() => {
    previewSeq.current += 1
    setPreviewing(false)
    const player = playerRef.current
    if (!player) return
    try {
      player.pause()
    } catch {
      /* ignore */
    }
    player.removeAttribute('src')
    revokeHostTestSpeakUrl()
  }, [])

  useEffect(() => () => stopPreview(), [stopPreview])

  const playCurrent = (speakerId?: string) => {
    void (async () => {
      const seq = ++previewSeq.current
      setError('')
      setNeedsManualStart(false)
      setPreviewing(true)
      const option =
        view.options.find((o) => o.id === (speakerId || view.selectedId)) || selected
      try {
        const result = await hostTestSpeak(previewTextForSpeaker(option), option?.id, {
          emotion: selectedTtsEmotionId() || undefined,
          style: selectedTtsStyle() || undefined,
          speed: selectedTtsSpeed(),
        })
        if (seq !== previewSeq.current) return
        if (!playerRef.current) playerRef.current = new Audio()
        const player = playerRef.current
        player.src = result.dataUrl
        await player.play()
        player.onended = () => {
          if (seq === previewSeq.current) setPreviewing(false)
        }
        const voice = speechTtsTestVoiceLabel({
          speaker: result.speaker || option?.id,
          catalog,
        })
        const model = speechTtsTestModelLabel({
          ttsResourceId: result.ttsResourceId,
          catalog,
        })
        onMessage?.(formatSpeechTtsTestOk(voice, model))
      } catch (err) {
        if (seq !== previewSeq.current) return
        setPreviewing(false)
        setNeedsManualStart(isOnDeviceNeedsManualStart(err))
        const raw = onDeviceTestErrorFromUnknown(
          err,
          t('settings.speech.testTtsFailed'),
        )
        const voice = speechTtsTestVoiceLabel({
          speaker: option?.id,
          catalog,
        })
        const model = speechTtsTestModelLabel({ catalog })
        const msg = formatSpeechTtsTestFail(voice, model, raw)
        setError(msg)
        onMessage?.(msg)
      }
    })()
  }

  const choose = (option: TtsSpeakerOption) => {
    try {
      selectTtsSpeaker(option.id, { catalog })
      void playCurrent(option.id)
    } catch (err) {
      setError(fail(err, t('settings.speech.voice.unknown')))
    }
  }

  const chooseEmotion = (emotionId: string) => {
    try {
      if (emotionId) selectTtsEmotion(emotionId)
      void playCurrent()
    } catch (err) {
      setError(fail(err, t('settings.speech.emotion.unknown')))
    }
  }

  const commitSpeed = (next: number) => {
    saveTtsSpeed(next)
    void playCurrent()
  }

  return (
    <>
    <SettingsGroup title={t('settings.speech.voice')}>
      <SettingsGroupItem>
        <SettingsNavRow
          title={t('settings.speech.voiceCurrent')}
          detail={currentLabel}
          disabled={!canOpenPicker}
          onClick={() => {
            if (!canOpenPicker) return
            setOpen(true)
          }}
        />
      </SettingsGroupItem>
      <SettingsGroupItem>
        <SpeedSlider
          value={speedDraft}
          label={t('settings.speech.speedValue', { value: speedDraft.toFixed(1) })}
          onChange={setSpeedDraft}
          onCommit={commitSpeed}
        />
      </SettingsGroupItem>
      {showEmotionChips && emotions.options.length ? (
        <SettingsGroupItem>
          <div className="speech-emotion-chips" role="radiogroup" aria-label={t('settings.speech.emotion')}>
            {emotions.options.map((option) => {
              const selectedEmotion = option.id === emotions.selectedId
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selectedEmotion}
                  className={`speech-emotion-chip${selectedEmotion ? ' is-active' : ''}`}
                  onClick={() => chooseEmotion(option.id)}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
        </SettingsGroupItem>
      ) : null}
      {showStyleField ? (
        <SettingsGroupItem>
          <Field label={t('settings.speech.style')}>
            <TextInput
              value={styleDraft}
              maxLength={TTS_STYLE_MAX_CHARS}
              placeholder={t('settings.speech.styleHint')}
              enterKeyHint="done"
              onChange={(e) => setStyleDraft(e.target.value)}
              onBlur={() => {
                try {
                  const next = saveTtsStyle(styleDraft)
                  setStyleDraft(next)
                  void playCurrent()
                } catch (err) {
                  setError(fail(err, t('settings.speech.style.unsupported')))
                }
              }}
            />
          </Field>
        </SettingsGroupItem>
      ) : null}
      {previewing ? (
        <SettingsGroupItem>
          <div className="settings-status-block">
            <p className="settings-section-preview">{previewHint}</p>
          </div>
        </SettingsGroupItem>
      ) : null}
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
    {open ? (
      <Modal
        title={t('settings.speech.voicePick')}
        className="speech-voice-modal"
        confirmLabel={t('settings.speech.voice.done')}
        showCancel={false}
        onConfirm={() => {
          stopPreview()
          setOpen(false)
        }}
        onCancel={() => {
          stopPreview()
          setOpen(false)
        }}
      >
        <div className="speech-voice-picker">
          {instructVoice ? null : (
            <VoicePickerBody
              view={view}
              group={group}
              visible={visible}
              previewing={previewing}
              preparing={Boolean(emotionPreparing)}
              error=""
              needsManualStart={false}
              onGroup={setGroup}
              onChoose={choose}
              onPreview={(option) => playCurrent(option.id)}
            />
          )}
          {onOpenInstructPack ? (
            <SettingsNavRow
              title={t('settings.speech.emotionEngine')}
              onClick={() => {
                setOpen(false)
                onOpenInstructPack()
              }}
            />
          ) : null}
          {pickerExtra ? <div className="speech-voice-emotion-pack">{pickerExtra}</div> : null}
        </div>
      </Modal>
    ) : null}
    </>
  )
}

function SpeedSlider(props: {
  value: number
  label: string
  onChange: (value: number) => void
  onCommit: (value: number) => void
}) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const dragging = useRef(false)

  const valueFromClientX = (clientX: number) => {
    const track = trackRef.current
    if (!track) return props.value
    const rect = track.getBoundingClientRect()
    const ratio = rect.width <= 0 ? 0 : (clientX - rect.left) / rect.width
    const raw = TTS_SPEED_MIN + Math.min(1, Math.max(0, ratio)) * (TTS_SPEED_MAX - TTS_SPEED_MIN)
    return Math.round(raw * 10) / 10
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    dragging.current = true
    event.currentTarget.setPointerCapture(event.pointerId)
    props.onChange(valueFromClientX(event.clientX))
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return
    props.onChange(valueFromClientX(event.clientX))
  }
  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return
    dragging.current = false
    const next = valueFromClientX(event.clientX)
    props.onChange(next)
    props.onCommit(next)
  }

  const pct = ((props.value - TTS_SPEED_MIN) / (TTS_SPEED_MAX - TTS_SPEED_MIN)) * 100

  return (
    <div className="speech-speed">
      <div
        ref={trackRef}
        className="speech-speed-track"
        role="slider"
        tabIndex={0}
        aria-valuemin={TTS_SPEED_MIN}
        aria-valuemax={TTS_SPEED_MAX}
        aria-valuenow={props.value}
        aria-label={props.label}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
            const next = Math.max(TTS_SPEED_MIN, Math.round((props.value - 0.1) * 10) / 10)
            props.onChange(next)
            props.onCommit(next)
          }
          if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
            const next = Math.min(TTS_SPEED_MAX, Math.round((props.value + 0.1) * 10) / 10)
            props.onChange(next)
            props.onCommit(next)
          }
        }}
      >
        <span className="speech-speed-fill" style={{ width: `${pct}%` }} />
        <span className="speech-speed-thumb" style={{ left: `${pct}%` }} />
      </div>
      <span className="speech-speed-value">{props.label}</span>
    </div>
  )
}

function VoicePickerBody(props: {
  view: TtsSpeakersView
  group: TtsSpeakerGroupId | ''
  visible: TtsSpeakerOption[]
  previewing: boolean
  preparing?: boolean
  error: string
  needsManualStart: boolean
  onGroup: (id: TtsSpeakerGroupId) => void
  onChoose: (option: TtsSpeakerOption) => void
  onPreview: (option: TtsSpeakerOption) => void
}) {
  const t = useT()
  return (
    <>
      {props.view.groups.length > 1 ? (
        <div className="speech-voice-groups" role="tablist" aria-label={t('settings.speech.voice')}>
          {props.view.groups.map((g) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={props.group === g.id}
              className={`speech-voice-group${props.group === g.id ? ' is-active' : ''}`}
              onClick={() => props.onGroup(g.id)}
            >
              {g.label}
            </button>
          ))}
        </div>
      ) : null}
      {props.visible.length ? (
        <ul className="speech-voice-list">
          {props.visible.map((option) => {
            const selected = option.id === props.view.selectedId
            return (
              <li key={option.id} className="speech-voice-item">
                <button
                  type="button"
                  className={`speech-voice-row${selected ? ' is-selected' : ''}`}
                  role="radio"
                  aria-checked={selected}
                  onClick={() => props.onChoose(option)}
                >
                  <span className="speech-voice-copy">
                    <span className="settings-section-title">{option.label}</span>
                  </span>
                  {selected ? (
                    <span className="settings-nav-check" aria-label={t('chrome.common.inUse')}>
                      ✓
                    </span>
                  ) : (
                    <span className="settings-choice-spacer" aria-hidden="true" />
                  )}
                </button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="speech-voice-preview"
                  onClick={() => props.onPreview(option)}
                >
                  {props.previewing && selected
                    ? props.preparing
                      ? t('settings.speech.voicePreparing')
                      : t('settings.speech.voicePreviewing')
                    : t('settings.speech.voicePreview')}
                </Button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="settings-section-preview">{t('settings.speech.voiceEmpty')}</p>
      )}
    </>
  )
}
