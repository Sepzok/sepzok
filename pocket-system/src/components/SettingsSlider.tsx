import { useRef, type PointerEvent } from 'react'

export function SettingsSlider(props: {
  min: number
  max: number
  step: number
  value: number
  label: string
  onChange: (value: number) => void
  onCommit: (value: number) => void
}) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const dragging = useRef(false)
  const span = props.max - props.min

  const snap = (raw: number) => {
    const stepped = Math.round(raw / props.step) * props.step
    const clamped = Math.min(props.max, Math.max(props.min, stepped))
    const decimals = props.step < 1 ? 1 : 0
    return Number(clamped.toFixed(decimals))
  }

  const valueFromClientX = (clientX: number) => {
    const track = trackRef.current
    if (!track) return props.value
    const rect = track.getBoundingClientRect()
    const ratio = rect.width <= 0 ? 0 : (clientX - rect.left) / rect.width
    return snap(props.min + Math.min(1, Math.max(0, ratio)) * span)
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

  const pct = span <= 0 ? 0 : ((props.value - props.min) / span) * 100

  return (
    <div className="speech-speed">
      <div
        ref={trackRef}
        className="speech-speed-track"
        role="slider"
        tabIndex={0}
        aria-valuemin={props.min}
        aria-valuemax={props.max}
        aria-valuenow={props.value}
        aria-label={props.label}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
            const next = snap(props.value - props.step)
            props.onChange(next)
            props.onCommit(next)
          }
          if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
            const next = snap(props.value + props.step)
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
