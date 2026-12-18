export const VOICE_HOLD_CUE_GAP_PX = 80
export const VOICE_HOLD_CUE_FINGER_PAD_PX = 48
export const VOICE_HOLD_CUE_INSET_PX = 12

export type VoiceHoldCuePoint = { x: number; y: number }
export type VoiceHoldCueSize = { width: number; height: number }
export type VoiceHoldCueViewport = { width: number; height: number }

export type VoiceHoldCueBox = { left: number; top: number }

function clamp(n: number, min: number, max: number): number {
  if (max < min) return min
  return Math.min(max, Math.max(min, n))
}

function boxesOverlap(
  a: { left: number; top: number; right: number; bottom: number },
  b: { left: number; top: number; right: number; bottom: number },
): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

function fingerPad(finger: VoiceHoldCuePoint, pad: number) {
  return {
    left: finger.x - pad,
    top: finger.y - pad,
    right: finger.x + pad,
    bottom: finger.y + pad,
  }
}

function asBox(left: number, top: number, size: VoiceHoldCueSize) {
  return {
    left,
    top,
    right: left + size.width,
    bottom: top + size.height,
  }
}

/**
 * Place the hold-to-talk cue above the finger. Never drop the box into the
 * finger pad, and never flip it underneath the press point.
 */
export function placeVoiceHoldCue(input: {
  finger: VoiceHoldCuePoint
  size: VoiceHoldCueSize
  viewport: VoiceHoldCueViewport
  gap?: number
  pad?: number
  /** Horizontal and bottom viewport inset (CSS px). */
  inset?: number
  /** Top viewport inset; defaults to `inset`. Pass host `--safe-top` when known. */
  insetTop?: number
}): VoiceHoldCueBox {
  const gap = input.gap ?? VOICE_HOLD_CUE_GAP_PX
  const pad = input.pad ?? VOICE_HOLD_CUE_FINGER_PAD_PX
  const inset = input.inset ?? VOICE_HOLD_CUE_INSET_PX
  const insetTop = input.insetTop ?? inset
  const { finger, size, viewport } = input
  const maxLeft = Math.max(inset, viewport.width - size.width - inset)
  const maxTop = Math.max(insetTop, viewport.height - size.height - inset)
  const padBox = fingerPad(finger, pad)

  const preferredTop = finger.y - gap - size.height
  const candidates: VoiceHoldCueBox[] = [
    { left: finger.x - size.width / 2, top: preferredTop },
    { left: finger.x - pad - size.width, top: preferredTop },
    { left: finger.x + pad, top: preferredTop },
    { left: finger.x - pad - size.width, top: insetTop },
    { left: finger.x + pad, top: insetTop },
    { left: finger.x - size.width / 2, top: insetTop },
  ]

  let best: { left: number; top: number; score: number } | null = null
  for (const raw of candidates) {
    const left = clamp(raw.left, inset, maxLeft)
    const top = clamp(raw.top, insetTop, maxTop)
    const box = asBox(left, top, size)
    let score = 0
    if (boxesOverlap(box, padBox)) score += 1000
    if (box.top >= finger.y) score += 500
    if (box.bottom > finger.y - pad) score += 10
    if (!best || score < best.score) best = { left, top, score }
    if (score === 0) return { left, top }
  }
  return (
    best ?? {
      left: clamp(finger.x - size.width / 2, inset, maxLeft),
      top: insetTop,
    }
  )
}
