/**
 * Keep sign-in buttons visually busy until a full-page navigation starts.
 * Clearing busy in `finally` before `location.reload()` flashes idle before reload.
 */

export type NativeLoginFlowOutcome =
  | 'signed-in'
  | 'fallback'
  | 'error'
  | 'cancelled'

export type CommitSessionNavigationInput = {
  promoteE2e?: () => boolean
  reload?: () => void
}

/** @returns true when navigation was started and busy should stay until unload */
export function commitSessionNavigationAfterLogin(
  input: CommitSessionNavigationInput = {},
): boolean {
  const promote = input.promoteE2e ?? (() => false)
  if (promote()) return true
  const reload = input.reload ?? (() => location.reload())
  reload()
  return true
}

export function shouldClearLoginBusyAfterAttempt(
  sessionNavigationStarted: boolean,
): boolean {
  return !sessionNavigationStarted
}

export function shouldClearLoginBusyForNativeOutcome(
  outcome: NativeLoginFlowOutcome | undefined,
  sessionNavigationStarted: boolean,
): boolean {
  if (outcome === 'signed-in' && sessionNavigationStarted) return false
  return shouldClearLoginBusyAfterAttempt(sessionNavigationStarted)
}