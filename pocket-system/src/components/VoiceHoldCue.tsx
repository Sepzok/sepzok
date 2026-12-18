import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  placeVoiceHoldCue,
  VOICE_HOLD_CUE_INSET_PX,
  type VoiceHoldCuePoint,
} from '../lib/speech/placeVoiceHoldCue.ts'
import '../styles/voice-hold-cue.css'

const DEFAULT_SIZE = { width: 200, height: 72 }

function readSafeTopPx(): number {
  if (typeof document === 'undefined') return 0
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue('--safe-top')
    .trim()
  if (!raw) return 0
  const n = Number.parseFloat(raw)
  return Number.isFinite(n) ? n : 0
}

export function VoiceHoldCue(props: {
  finger: VoiceHoldCuePoint
  text?: string
  assistantText?: string
  userText?: string
  modelLabel?: string
  listening?: boolean
  recognizing?: boolean
  /** Decorative pulse bars. Composer uses the live button waveform instead. */
  showBars?: boolean
}) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [size, setSize] = useState(DEFAULT_SIZE)
  const viewport = {
    width: typeof window === 'undefined' ? 390 : window.innerWidth,
    height: typeof window === 'undefined' ? 844 : window.innerHeight,
  }
  const insetTop = Math.max(VOICE_HOLD_CUE_INSET_PX, readSafeTopPx())
  const placed = placeVoiceHoldCue({
    finger: props.finger,
    size,
    viewport,
    inset: VOICE_HOLD_CUE_INSET_PX,
    insetTop,
  })
  const twoLine = props.assistantText != null || props.userText != null
  const assistant = twoLine
    ? (props.assistantText || '').trim()
    : (props.text || '').trim()
  const user = twoLine ? (props.userText || '').trim() : ''
  const model = (props.modelLabel || '').trim()

  useLayoutEffect(() => {
    const el = rootRef.current
    if (!el) return
    const sync = () => {
      const next = el.getBoundingClientRect()
      if (next.width <= 0 || next.height <= 0) return
      setSize((prev) =>
        prev.width === next.width && prev.height === next.height
          ? prev
          : { width: next.width, height: next.height },
      )
    }
    sync()
    const obs = new ResizeObserver(sync)
    obs.observe(el)
    return () => obs.disconnect()
  }, [assistant, user, model])

  const listening = Boolean(props.listening)
  const showBars = props.showBars !== false
  const node = (
    <div
      ref={rootRef}
      className={`voice-hold-cue${listening ? ' is-listening' : ''}${
        props.recognizing ? ' is-busy' : ''
      }${showBars ? '' : ' is-text-only'}${twoLine ? ' is-talk' : ''}`}
      style={{ left: placed.left, top: placed.top }}
      aria-live="polite"
    >
      {showBars ? (
        <div className="voice-hold-cue-bars" aria-hidden>
          <span className="voice-hold-cue-bar" />
          <span className="voice-hold-cue-bar" />
          <span className="voice-hold-cue-bar" />
          <span className="voice-hold-cue-bar" />
          <span className="voice-hold-cue-bar" />
        </div>
      ) : null}
      {model ? <p className="voice-hold-cue-model">{model}</p> : null}
      <p className="voice-hold-cue-text">{assistant}</p>
      {twoLine ? <p className="voice-hold-cue-user">{user}</p> : null}
    </div>
  )

  if (typeof document === 'undefined') return node
  return createPortal(node, document.body)
}
