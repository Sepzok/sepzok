/** Host launcher contract: tap opens, long-press opens edit/menu. */
export type AppLauncherGestureKind = 'tap' | 'long-press'

export type AppLauncherGestureAction =
  | 'open'
  | 'menu'
  | 'toggle'
  | 'ignore'

export function resolveAppLauncherGesture(input: {
  kind: AppLauncherGestureKind
  selectMode: boolean
}): AppLauncherGestureAction {
  if (input.selectMode) {
    return input.kind === 'tap' ? 'toggle' : 'ignore'
  }
  return input.kind === 'tap' ? 'open' : 'menu'
}

/** Mirrors useLongPress consume() before flags are cleared. */
export function shouldSwallowTapAfterPress(input: {
  fired: boolean
  cancelled: boolean
}): boolean {
  return input.fired || input.cancelled
}