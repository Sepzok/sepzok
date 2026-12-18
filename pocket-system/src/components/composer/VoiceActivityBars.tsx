import { useEffect, useState } from 'react'
import {
  pushVoiceLevelHistory,
  voiceActivityVisible,
  voiceLevelBarHeights,
} from '../../lib/speech/voiceActivityBars.ts'

export function VoiceActivityBars(props: {
  rms: number
  floorRms: number
  ceilRms: number
  active: boolean
}) {
  const [history, setHistory] = useState<number[]>([])
  const [gate, setGate] = useState({ visible: false, lastOnAt: 0 })

  useEffect(() => {
    if (!props.active) {
      setHistory([])
      setGate({ visible: false, lastOnAt: 0 })
      return
    }
    setHistory((prev) => pushVoiceLevelHistory(prev, props.rms))
    setGate((prev) =>
      voiceActivityVisible({
        active: true,
        rms: props.rms,
        floorRms: props.floorRms,
        wasVisible: prev.visible,
        lastOnAt: prev.lastOnAt,
        now: Date.now(),
      }),
    )
  }, [props.active, props.rms, props.floorRms])

  if (!gate.visible) return null
  const { heights, hot } = voiceLevelBarHeights(
    history,
    props.floorRms,
    props.ceilRms,
  )
  return (
    <span
      className={`voice-activity-bars${hot ? ' is-hot' : ''}`}
      aria-hidden
    >
      {heights.map((h, i) => (
        <span
          key={i}
          className="voice-activity-bar"
          style={{ transform: `scaleY(${h || 0.08})` }}
        />
      ))}
    </span>
  )
}
