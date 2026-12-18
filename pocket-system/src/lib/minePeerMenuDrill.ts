/**
 * Mine / peer space-menu folder drill direction (grid + list share one stack).
 */

export type MinePeerMenuDrillDir = 'forward' | 'back' | 'none'

/** Pure: deeper stack = forward, shallower = back; same / reset = none. */
export function minePeerMenuDrillDir(
  prevLen: number,
  nextLen: number,
): MinePeerMenuDrillDir {
  const prev = Math.max(0, Math.floor(Number(prevLen) || 0))
  const next = Math.max(0, Math.floor(Number(nextLen) || 0))
  if (next > prev) return 'forward'
  if (next < prev) return 'back'
  return 'none'
}
