import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import { createMakePhaseFromFlags } from './createPlan.ts'
import {
  createPlanFootStartContext,
  shouldSuppressCreatePlanFootChrome,
  type CreatePlanFootStartContext,
} from './createPlanStartable.ts'

export type { CreatePlanFootStartContext } from './createPlanStartable.ts'
export {
  createPlanFootStartContext,
  shouldSuppressCreatePlanFootChrome,
} from './createPlanStartable.ts'

/** Host preference: what to do when a create plan becomes usable. */
export const CREATE_PLAN_AUTO_MAKE_STORAGE_KEY =
  'sepzok.studio.createPlanAutoMake.v1'
export const CREATE_PLAN_AUTO_MAKE_EVENT = 'pocket-create-plan-auto-make'

export type CreatePlanAutoMakeMode = 'ask' | 'auto' | 'manual'

export type CreatePlanAutoMakePref = {
  mode: CreatePlanAutoMakeMode
}

const DEFAULT_PREF: CreatePlanAutoMakePref = { mode: 'auto' }

function readRaw(): CreatePlanAutoMakePref {
  try {
    const raw = hostStorageGet(CREATE_PLAN_AUTO_MAKE_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_PREF }
    const parsed = JSON.parse(raw) as { mode?: string }
    if (
      parsed?.mode === 'ask' ||
      parsed?.mode === 'auto' ||
      parsed?.mode === 'manual'
    ) {
      return { mode: parsed.mode }
    }
    return { ...DEFAULT_PREF }
  } catch {
    return { ...DEFAULT_PREF }
  }
}

export function loadCreatePlanAutoMakePref(): CreatePlanAutoMakePref {
  return readRaw()
}

export function saveCreatePlanAutoMakePref(mode: CreatePlanAutoMakeMode): void {
  try {
    hostStorageSet(
      CREATE_PLAN_AUTO_MAKE_STORAGE_KEY,
      JSON.stringify({ mode } satisfies CreatePlanAutoMakePref),
    )
    window.dispatchEvent(new Event(CREATE_PLAN_AUTO_MAKE_EVENT))
  } catch {
    // Quota / private mode: keep in-memory ask flow.
  }
}

export function subscribeCreatePlanAutoMake(onChange: () => void): () => void {
  const handler = () => onChange()
  window.addEventListener(CREATE_PLAN_AUTO_MAKE_EVENT, handler)
  window.addEventListener('storage', handler)
  return () => {
    window.removeEventListener(CREATE_PLAN_AUTO_MAKE_EVENT, handler)
    window.removeEventListener('storage', handler)
  }
}

/** Usable plan waiting for the host start path (not yet confirmed / executing). */
export function isCreatePlanReadyForHostStart(input: {
  usable: boolean
  confirmed: boolean
  executing: boolean
  /** Revision the user dismissed for this plan; skip until the plan revises. */
  dismissedRevision?: number | null
  revision?: number | null
}): boolean {
  if (!input.usable || input.confirmed || input.executing) return false
  const revision = input.revision ?? 0
  if (
    input.dismissedRevision != null &&
    input.dismissedRevision === revision
  ) {
    return false
  }
  return true
}

/**
 * Start making already ran on an empty app (execute/confirm, or write-first
 * 「还不能勾」). After the plan becomes usable the host must send the layout
 * prompt — pin auto-start may have already burned its revision latch.
 */
export function shouldContinueMakingAfterPlanUsable(input: {
  usable: boolean
  executing: boolean
  emptyStarter: boolean
  confirmed?: boolean
  /** Host already sent write-first (plan not usable yet) for this revision. */
  awaitingPlanThenMake?: boolean
  /** Ask mode keeps the foot question; the latch alone must not skip it. */
  mode?: CreatePlanAutoMakeMode
}): boolean {
  if (!input.usable || !input.emptyStarter) return false
  const mode = input.mode ?? loadCreatePlanAutoMakePref().mode
  const started =
    input.executing ||
    input.confirmed === true ||
    (input.awaitingPlanThenMake === true && mode !== 'ask')
  return (
    createMakePhaseFromFlags({
      emptyStarter: true,
      usable: true,
      started,
    }) === 'making'
  )
}

/**
 * Pin / confirmCreatePlan: send the layout follow-up once per revision.
 * Hold while the agent or an ask is open so we do not stack a second run.
 */
export function shouldSendCreatePlanMakeFollowUp(input: {
  usable: boolean
  executing: boolean
  emptyStarter: boolean
  confirmed?: boolean
  awaitingPlanThenMake?: boolean
  sentRevision?: number | null
  revision?: number | null
  busy?: boolean
  paused?: boolean
}): boolean {
  if (input.busy || input.paused) return false
  const revision = input.revision ?? 0
  if (input.sentRevision != null && input.sentRevision === revision) {
    return false
  }
  return shouldContinueMakingAfterPlanUsable({
    usable: input.usable,
    executing: input.executing,
    emptyStarter: input.emptyStarter,
    confirmed: input.confirmed,
    awaitingPlanThenMake: input.awaitingPlanThenMake,
  })
}

export function shouldOfferCreatePlanAutoMakeAsk(input: {
  usable: boolean
  confirmed: boolean
  executing: boolean
  dismissedRevision?: number | null
  revision?: number | null
  mode?: CreatePlanAutoMakeMode
} & Pick<
  CreatePlanFootStartContext,
  'busy' | 'paused' | 'emptyStarter' | 'workStatus'
>): boolean {
  if (
    shouldSuppressCreatePlanFootChrome(
      createPlanFootStartContext(input),
    )
  ) {
    return false
  }
  if (
    !isCreatePlanReadyForHostStart({
      usable: input.usable,
      confirmed: input.confirmed,
      executing: input.executing,
      dismissedRevision: input.dismissedRevision,
      revision: input.revision,
    })
  ) {
    return false
  }
  const mode = input.mode ?? loadCreatePlanAutoMakePref().mode
  return mode === 'ask'
}

export function shouldAutoStartCreatePlan(input: {
  usable: boolean
  confirmed: boolean
  executing: boolean
  dismissedRevision?: number | null
  revision?: number | null
  mode?: CreatePlanAutoMakeMode
}): boolean {
  if (
    !isCreatePlanReadyForHostStart({
      usable: input.usable,
      confirmed: input.confirmed,
      executing: input.executing,
      dismissedRevision: input.dismissedRevision,
      revision: input.revision,
    })
  ) {
    return false
  }
  const mode = input.mode ?? loadCreatePlanAutoMakePref().mode
  return mode === 'auto'
}

/** Manual「开始做」: ready (preference), or stalled retry while the page is still blank. */
export function shouldShowCreatePlanManualStart(input: {
  usable: boolean
  confirmed: boolean
  executing: boolean
  dismissedRevision?: number | null
  revision?: number | null
  mode?: CreatePlanAutoMakeMode
  /** Still the blank starter. Omit = not making (button stays hidden once started). */
  emptyStarter?: boolean
} & Pick<
  CreatePlanFootStartContext,
  'busy' | 'paused' | 'workStatus'
>): boolean {
  if (
    shouldSuppressCreatePlanFootChrome(
      createPlanFootStartContext(input),
    )
  ) {
    return false
  }
  if (
    input.emptyStarter &&
    input.usable &&
    (input.confirmed || input.executing)
  ) {
    return true
  }
  if (!input.usable || input.confirmed || input.executing) return false
  const mode = input.mode ?? loadCreatePlanAutoMakePref().mode
  if (mode === 'manual') return true
  const revision = input.revision ?? 0
  return (
    mode === 'ask' &&
    input.dismissedRevision != null &&
    input.dismissedRevision === revision
  )
}

/** Visible pause before auto mode sends the layout follow-up. */
export const CREATE_PLAN_AUTO_START_WAIT_MS = 3000

export function createPlanAutoStartWaitSecondsRemaining(
  startedAtMs: number,
  nowMs = Date.now(),
): number {
  const leftMs = CREATE_PLAN_AUTO_START_WAIT_MS - (nowMs - startedAtMs)
  if (leftMs <= 0) return 0
  return Math.ceil(leftMs / 1000)
}

export function isCreatePlanAutoStartWaitComplete(
  startedAtMs: number,
  nowMs = Date.now(),
): boolean {
  return nowMs - startedAtMs >= CREATE_PLAN_AUTO_START_WAIT_MS
}

/** Plan-page foot: ask bar, manual start, or neither (idle auto / already executing). */
export type CreatePlanFootChrome = 'ask' | 'manual' | 'wait' | 'none'

export function resolveCreatePlanFootChrome(input: {
  usable: boolean
  confirmed: boolean
  executing: boolean
  dismissedRevision?: number | null
  revision?: number | null
  mode?: CreatePlanAutoMakeMode
  emptyStarter?: boolean
  busy?: boolean
  paused?: boolean
  workStatus?: 'making' | 'done' | null
  /**
   * Auto mode, plan still ready: silent start was held (busy/paused)
   * or this revision was already sent and is still ready.
   * Leave false while idle auto is about to fire, so the button does not flash.
   */
  autoStartHeld?: boolean
  /** Non-null while the auto-start countdown is visible (auto mode only). */
  autoStartWaitStartedAtMs?: number | null
}): CreatePlanFootChrome {
  const startCtx = createPlanFootStartContext(input)
  if (shouldSuppressCreatePlanFootChrome(startCtx)) {
    return 'none'
  }
  const mode = input.mode ?? loadCreatePlanAutoMakePref().mode
  if (
    input.autoStartWaitStartedAtMs != null &&
    mode === 'auto' &&
    input.usable &&
    !input.confirmed &&
    !input.executing &&
    !isCreatePlanAutoStartWaitComplete(input.autoStartWaitStartedAtMs)
  ) {
    return 'wait'
  }
  const footStart = {
    ...input,
    ...startCtx,
  }
  if (shouldOfferCreatePlanAutoMakeAsk(footStart)) {
    return 'ask'
  }
  if (shouldShowCreatePlanManualStart(footStart)) {
    return 'manual'
  }
  if (
    input.autoStartHeld &&
    mode === 'auto' &&
    input.usable &&
    !input.confirmed &&
    !input.executing
  ) {
    return 'manual'
  }
  return 'none'
}

/**
 * Second tap of「开始做」while still the blank starter.
 * The first follow-up already went out; send the same start prompt again.
 */
export function shouldResendCreatePlanMake(input: {
  phase: 'draft' | 'ready' | 'making' | 'built'
  alreadyConfirmed: boolean
  pendingSubmit: boolean
  followUpDue: boolean
}): boolean {
  return (
    input.phase === 'making' &&
    input.alreadyConfirmed &&
    !input.pendingSubmit &&
    !input.followUpDue
  )
}

/**
 * A start was already requested and the page is still the blank starter,
 * but this run did not queue the layout prompt. Send it once per revision.
 * Ask mode waits for the accept click (`executing`) so the ask bar stays.
 */
export function shouldRescueCreatePlanLayout(input: {
  emptyStarter: boolean
  usable: boolean
  executing: boolean
  confirmed: boolean
  awaitingPlanThenMake: boolean
  mode: CreatePlanAutoMakeMode
  rescuedRevision: number | null
  revision: number
}): boolean {
  if (!input.emptyStarter || !input.usable) return false
  if (
    input.rescuedRevision != null &&
    input.rescuedRevision === input.revision
  ) {
    return false
  }
  if (input.mode === 'ask' && !input.executing) return false
  return (
    input.executing ||
    input.confirmed ||
    (input.awaitingPlanThenMake && input.mode !== 'ask')
  )
}

/** Flush a queued start prompt: first follow-up, or a retry tap while busy. */
export function shouldFlushQueuedCreatePlanMake(input: {
  followUpDue: boolean
  phase: 'draft' | 'ready' | 'making' | 'built'
  sentRevision: number | null
  revision: number
}): boolean {
  if (input.followUpDue) return true
  return (
    input.phase === 'making' &&
    input.sentRevision != null &&
    input.sentRevision === input.revision
  )
}
