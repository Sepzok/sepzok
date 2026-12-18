/** Signals for whether plan-page foot start UI may appear. */
export type CreatePlanFootStartContext = {
  busy?: boolean
  paused?: boolean
  usable: boolean
  confirmed: boolean
  executing: boolean
  emptyStarter?: boolean
  workStatus?: 'making' | 'done' | null
}

/**
 * Hide ask / manual / wait foot chrome. Single gate for busy, in-progress, and
 * built states; callers must pass the same fields into resolveCreatePlanFootChrome.
 */
export function shouldSuppressCreatePlanFootChrome(
  input: CreatePlanFootStartContext,
): boolean {
  if (input.busy || input.paused) return true
  if (input.workStatus === 'making' || input.workStatus === 'done') return true

  if (input.executing && input.emptyStarter === false) return true
  if (
    input.emptyStarter === false &&
    input.usable &&
    (input.executing || input.confirmed)
  ) {
    return true
  }

  return false
}

/** Shared slice of foot-chrome input for suppress + manual retry. */
export function createPlanFootStartContext(input: {
  busy?: boolean
  paused?: boolean
  usable: boolean
  confirmed: boolean
  executing: boolean
  emptyStarter?: boolean
  workStatus?: 'making' | 'done' | null
}): CreatePlanFootStartContext {
  return {
    busy: Boolean(input.busy),
    paused: Boolean(input.paused),
    usable: input.usable,
    confirmed: input.confirmed,
    executing: input.executing,
    emptyStarter: input.emptyStarter,
    workStatus: input.workStatus ?? null,
  }
}