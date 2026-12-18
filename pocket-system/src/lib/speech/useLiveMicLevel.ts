import { useEffect, useState } from 'react'
import { emitSpeechMicLevel } from './micLevel.ts'
import type { WavRecording } from './speechBridge.generated.ts'

const POLL_MS = 50

export function useLiveMicLevel(rec: WavRecording | null): number {
  const [rms, setRms] = useState(0)

  useEffect(() => {
    if (!rec) {
      setRms(0)
      emitSpeechMicLevel(0, false)
      return
    }
    let cancelled = false
    let timer = 0
    const tick = async () => {
      try {
        const next = await rec.level()
        if (!cancelled) {
          setRms(next)
          emitSpeechMicLevel(next, true)
        }
      } catch {
        if (!cancelled) {
          setRms(0)
          emitSpeechMicLevel(0, true)
        }
      }
      if (!cancelled) timer = window.setTimeout(() => void tick(), POLL_MS)
    }
    void tick()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      setRms(0)
      emitSpeechMicLevel(0, false)
    }
  }, [rec])

  return rms
}
