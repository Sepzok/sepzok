export type AppUpdatePromptReason = 'none' | 'newer' | 'minVersion' | 'revoked'

export interface AppUpdatePromptDecision {
  /** Offer the update dialog. Dismissal still returns to the app. */
  show: boolean
  /** Copy says the update is required. The dialog can still be dismissed. */
  required: boolean
  reason: AppUpdatePromptReason
}

const NONE: AppUpdatePromptDecision = {
  show: false,
  required: false,
  reason: 'none',
}

/**
 * Install-time unit modulo 100. Matches Java `Math.floorMod` so a negative
 * unit still lands in 0..99.
 */
export function rolloutBucket(unit: number): number {
  if (!Number.isInteger(unit)) {
    throw new Error('rollout unit must be an integer')
  }
  return ((unit % 100) + 100) % 100
}

/**
 * Optional manifest policy.
 * Absent `rollout` / `minVersionCode` / `revoked` keep today's rule:
 * prompt only when the remote versionCode is higher.
 * `rollout` gates that optional prompt (bucket < rollout).
 * 0 shows nobody, 100 shows everyone who has a newer build.
 * A revoked install or a build below `minVersionCode` still prompts when a
 * newer package exists, and the dialog does not block continued use.
 */
export function decideAppUpdatePrompt(input: {
  localVersionCode: number
  remoteVersionCode: number
  rollout?: number
  minVersionCode?: number
  revoked?: readonly number[]
  rolloutBucket?: number
}): AppUpdatePromptDecision {
  const local = input.localVersionCode
  const remote = input.remoteVersionCode
  if (!Number.isInteger(local) || !Number.isInteger(remote) || remote <= local) {
    return NONE
  }
  if (input.revoked?.some((code) => code === local)) {
    return { show: true, required: true, reason: 'revoked' }
  }
  if (
    input.minVersionCode != null &&
    Number.isInteger(input.minVersionCode) &&
    local < input.minVersionCode
  ) {
    return { show: true, required: true, reason: 'minVersion' }
  }
  if (input.rollout == null) {
    return { show: true, required: false, reason: 'newer' }
  }
  const bucket = input.rolloutBucket
  if (
    bucket == null ||
    !Number.isInteger(bucket) ||
    bucket < 0 ||
    bucket > 99
  ) {
    throw new Error('rollout requires a bucket in 0..99')
  }
  if (bucket < input.rollout) {
    return { show: true, required: false, reason: 'newer' }
  }
  return NONE
}
