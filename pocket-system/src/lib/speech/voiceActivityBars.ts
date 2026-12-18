import { micMeterPct } from './micLevel.ts'

export const VOICE_ACTIVITY_BAR_COUNT = 7
export const VOICE_ACTIVITY_OFF_RATIO = 0.75
export const VOICE_ACTIVITY_HOLD_MS = 160

export type VoiceActivityGate = {
  visible: boolean
  lastOnAt: number
}

export function pushVoiceLevelHistory(
  prev: readonly number[],
  rms: number,
  count = VOICE_ACTIVITY_BAR_COUNT,
): number[] {
  const next = prev.length >= count ? prev.slice(prev.length - count + 1) : prev.slice()
  next.push(Number.isFinite(rms) && rms > 0 ? rms : 0)
  return next
}

/** Stay on a short while after a dip so bars do not blink around the floor. */
export function voiceActivityVisible(input: {
  active: boolean
  rms: number
  floorRms: number
  wasVisible: boolean
  lastOnAt: number
  now: number
}): VoiceActivityGate {
  if (!input.active) return { visible: false, lastOnAt: 0 }
  const floor = input.floorRms > 0 ? input.floorRms : 0
  if (input.rms >= floor) {
    return { visible: true, lastOnAt: input.now }
  }
  if (
    input.wasVisible &&
    input.lastOnAt > 0 &&
    input.now - input.lastOnAt < VOICE_ACTIVITY_HOLD_MS &&
    input.rms >= floor * VOICE_ACTIVITY_OFF_RATIO
  ) {
    return { visible: true, lastOnAt: input.lastOnAt }
  }
  return { visible: false, lastOnAt: input.lastOnAt }
}

export function voiceLevelBarHeights(
  history: readonly number[],
  floorRms: number,
  ceilRms: number,
  count = VOICE_ACTIVITY_BAR_COUNT,
): { heights: number[]; hot: boolean } {
  const heights: number[] = []
  let hot = false
  for (let i = 0; i < count; i++) {
    const rms = history[i] ?? 0
    if (rms > ceilRms) hot = true
    if (rms < floorRms) {
      heights.push(0)
      continue
    }
    const pct = micMeterPct(rms) / 100
    heights.push(Math.max(0.22, Math.min(1, pct)))
  }
  return { heights, hot }
}
