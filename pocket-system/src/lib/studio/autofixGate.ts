import type { RuntimeErrorPayload } from '../../types.ts'

export function seriousRuntimeErrors(
  errors: RuntimeErrorPayload[],
): RuntimeErrorPayload[] {
  return errors.filter((e) => e.type !== 'console')
}

const MISSING_ENTRY_BOOT =
  /应用缺少首页文件|Missing entry index\.html/i

/** Boot throw from buildRuntimeDocument when the entry file is absent. */
export function isMissingEntryBootError(
  errors: RuntimeErrorPayload[],
): boolean {
  const serious = seriousRuntimeErrors(errors)
  return (
    serious.length > 0 &&
    serious.every((row) => MISSING_ENTRY_BOOT.test(row.message || ''))
  )
}

/** Same logical error after a preview reload (ignore lineno / stack drift). */
export function runtimeErrorClusterKey(
  errors: RuntimeErrorPayload[],
  appId: string,
): string {
  return seriousRuntimeErrors(errors)
    .map((e) => `${appId}|${e.type}|${(e.message || '').slice(0, 200)}`)
    .sort()
    .join('\n')
}

/**
 * Same error cluster with no progress. A different cluster resets this count
 * only; the session total below still rises.
 */
export const AUTOFIX_MAX_SAME_ERROR = 3

/**
 * Hard cap on host auto-repair runs for one app session. Never cleared by a
 * successful agent run — only by switching apps or tapping manual fix.
 * Prevents A→B→A chains from looping forever when cluster keys keep changing.
 */
export const AUTOFIX_MAX_TOTAL = 5

export type AutofixAttempts = {
  clusterKey: string
  count: number
  /** All auto-repair starts this session (any cluster). */
  total: number
}

export const NO_AUTOFIX_ATTEMPTS: AutofixAttempts = {
  clusterKey: '',
  count: 0,
  total: 0,
}

/** Attempts already spent on this exact error cluster (0 for any other). */
export function autofixAttemptsFor(
  attempts: AutofixAttempts,
  clusterKey: string,
): number {
  return clusterKey && attempts.clusterKey === clusterKey ? attempts.count : 0
}

export function recordAutofixAttempt(
  attempts: AutofixAttempts,
  clusterKey: string,
): AutofixAttempts {
  return {
    clusterKey,
    count: autofixAttemptsFor(attempts, clusterKey) + 1,
    total: attempts.total + 1,
  }
}

export function shouldScheduleAutofix(input: {
  seriousCount: number
  busy: boolean
  awaitingUser: boolean
  autofixBusy: boolean
  now: number
  suppressUntil: number
  /** Attempts already made on this same error cluster. */
  autofixPass: number
  maxAutofix: number
  /** Attempts already made this app session (any cluster). */
  totalAutofixPass: number
  maxAutofixTotal: number
  hasApiKey: boolean
  clusterKey: string
  dismissedClusterKey: string
  /** Prefab empty create — sandbox SW / srcdoc noise must not burn Agent turns. */
  emptyStarter?: boolean
  /**
   * Catalog peel: no file bodies in memory yet. "Missing index.html" is the
   * open race, not a broken app. Do not spend a repair turn on it.
   */
  bodiesMissing?: boolean
  /**
   * Official 做同款 / create-replay: preview runtime noise must not start real
   * autofix turns (recording already owns the scripted LLM).
   */
  createReplayActive?: boolean
}): boolean {
  if (!input.seriousCount) return false
  if (input.emptyStarter) return false
  if (input.bodiesMissing) return false
  if (input.createReplayActive) return false
  if (input.busy || input.awaitingUser || input.autofixBusy) return false
  if (input.now < input.suppressUntil) return false
  if (input.totalAutofixPass >= input.maxAutofixTotal) return false
  if (input.autofixPass >= input.maxAutofix) return false
  if (!input.hasApiKey) return false
  if (
    input.dismissedClusterKey &&
    input.clusterKey === input.dismissedClusterKey
  ) {
    return false
  }
  return true
}
