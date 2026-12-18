/** Taps needed on the version row to turn developer mode on. */
export const DEV_MODE_TAP_TARGET = 7
/** A gap longer than this resets the count. */
export const DEV_MODE_TAP_WINDOW_MS = 3000
/** From this tap on, show the countdown hint. */
export const DEV_MODE_COUNTDOWN_FROM = 4

export interface DevModeTapState {
  count: number
  lastAt: number
}

export type DevModeTapAction =
  | { kind: 'idle' }
  | { kind: 'countdown'; remaining: number }
  | { kind: 'enabled' }
  | { kind: 'already' }

export const INITIAL_DEV_MODE_TAP: DevModeTapState = { count: 0, lastAt: 0 }

/**
 * Pure tap counter for the version row. `enabled` means the caller should turn
 * developer mode on; the state resets after that. Taps while already on only
 * report `already`.
 */
export function nextDevModeTap(
  prev: DevModeTapState,
  now: number,
  developerModeOn: boolean,
): { state: DevModeTapState; action: DevModeTapAction } {
  if (developerModeOn) {
    return { state: { count: 0, lastAt: now }, action: { kind: 'already' } }
  }
  const expired = prev.count === 0 || now - prev.lastAt > DEV_MODE_TAP_WINDOW_MS
  const count = expired ? 1 : prev.count + 1
  if (count >= DEV_MODE_TAP_TARGET) {
    return { state: { count: 0, lastAt: now }, action: { kind: 'enabled' } }
  }
  const state = { count, lastAt: now }
  if (count >= DEV_MODE_COUNTDOWN_FROM) {
    return {
      state,
      action: { kind: 'countdown', remaining: DEV_MODE_TAP_TARGET - count },
    }
  }
  return { state, action: { kind: 'idle' } }
}
