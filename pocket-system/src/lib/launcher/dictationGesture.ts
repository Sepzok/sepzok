export type DictationPress = {
  active: boolean
  hold: boolean
}

/** Finger down on the dictation slot. */
export function beginDictationPress(): DictationPress {
  return { active: true, hold: false }
}

/** Hold timer fired: this press is listen, not a tap. */
export function armDictationHold(): DictationPress {
  return { active: true, hold: true }
}

/** Finger up or cancel. */
export function endDictationPress(press: DictationPress): DictationPress {
  return { ...press, active: false }
}

export function isDictationHoldRelease(press: DictationPress): boolean {
  return press.hold
}

/** A finished press that never armed the hold: show how to speak. */
export function isDictationShortTap(press: DictationPress): boolean {
  return !press.active && !press.hold
}

export type DictationHoldFinger = { x: number; y: number }

export function dictationHoldFingerOf(point: {
  clientX: number
  clientY: number
}): DictationHoldFinger {
  return { x: point.clientX, y: point.clientY }
}

/** After the hold arms, the cue must follow the finger. */
export function dictationHoldShouldTrackFinger(press: DictationPress): boolean {
  return press.active && press.hold
}
