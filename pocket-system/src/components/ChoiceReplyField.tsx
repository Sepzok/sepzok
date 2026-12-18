import { useEffect, useRef, useState } from 'react'
import { TextInput } from './Field'
import {
  ComposerKeyboardIcon,
  ComposerMicIcon,
} from './composer/ComposerIcons'
import { useT } from '../lib/i18n/react'
import { formatSpeechInvokeError } from '../lib/speech/surfaceErrors.ts'
import {
  startWavRecording,
  WAV_MAX_SECONDS,
  type WavRecording,
} from '../lib/speech/speechBridge.generated.ts'
import { useHostSpeechInput } from '../lib/speech/speechBridge.generated.ts'
import './ChoiceReplyField.css'

export function choiceReplyShowsMic(voiceAvailable: boolean): boolean {
  return voiceAvailable
}

export function ChoiceReplyField({
  value,
  onChange,
  placeholder,
  onSubmit,
  disabled = false,
  ariaLabel,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  onSubmit?: (value: string) => void
  disabled?: boolean
  ariaLabel?: string
}) {
  const t = useT()
  const { voiceAvailable, recognizeWav } = useHostSpeechInput()
  const showMic = choiceReplyShowsMic(voiceAvailable)
  const [mode, setMode] = useState<'text' | 'voice'>('text')
  const [listening, setListening] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const recRef = useRef<WavRecording | null>(null)
  const timerRef = useRef<number | null>(null)

  const clearTimer = () => {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  const stopRecording = async (commit: boolean) => {
    const rec = recRef.current
    recRef.current = null
    clearTimer()
    setListening(false)
    if (!rec) return
    if (!commit) {
      rec.cancel()
      return
    }
    setBusy(true)
    try {
      const wav = await rec.stop()
      const text = (await recognizeWav(wav)).trim()
      if (text) onChange(text)
    } catch (err) {
      setError(formatSpeechInvokeError(err, 'asr'))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    return () => {
      clearTimer()
      recRef.current?.cancel()
      recRef.current = null
    }
  }, [])

  const startRecording = async () => {
    if (disabled || busy || listening) return
    setError('')
    try {
      const rec = await startWavRecording()
      recRef.current = rec
      setListening(true)
      timerRef.current = window.setTimeout(() => {
        void stopRecording(true)
      }, WAV_MAX_SECONDS * 1000)
    } catch (err) {
      setError(formatSpeechInvokeError(err, 'asr'))
    }
  }

  const submit = () => {
    const text = value.trim()
    if (!text || !onSubmit || disabled) return
    onSubmit(text)
  }

  const voiceMode = showMic && mode === 'voice'

  return (
    <div className="choice-reply">
      <div className="choice-reply-row">
        {voiceMode ? (
          <button
            type="button"
            className={`choice-reply-talk${listening ? ' is-live' : ''}`}
            disabled={disabled || busy}
            onClick={() => {
              if (listening) void stopRecording(true)
              else void startRecording()
            }}
          >
            {listening
              ? t('studio.choiceReply.listening')
              : t('studio.choiceReply.talk')}
          </button>
        ) : (
          <TextInput
            className="choice-reply-input"
            value={value}
            disabled={disabled || busy}
            placeholder={placeholder}
            aria-label={ariaLabel}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                submit()
              }
            }}
          />
        )}
        {showMic ? (
          <button
            type="button"
            className="choice-reply-toggle"
            disabled={disabled || busy}
            aria-label={
              voiceMode
                ? t('studio.choiceReply.switchText')
                : t('studio.choiceReply.switchVoice')
            }
            onClick={() => {
              if (listening) void stopRecording(false)
              setMode(voiceMode ? 'text' : 'voice')
              setError('')
            }}
          >
            {voiceMode ? <ComposerKeyboardIcon /> : <ComposerMicIcon />}
          </button>
        ) : null}
        {onSubmit ? (
          <button
            type="button"
            className="choice-reply-submit"
            disabled={disabled || busy || !value.trim()}
            onClick={submit}
          >
            {t('studio.choiceReply.submit')}
          </button>
        ) : null}
      </div>
      {error ? <p className="choice-reply-error">{error}</p> : null}
    </div>
  )
}
