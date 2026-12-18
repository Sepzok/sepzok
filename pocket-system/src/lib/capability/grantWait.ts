/**
 * Light-app invoke waits here while CapabilityGrantPrompt is on screen.
 * Confirm → granted; cancel / go-settings → cancelled.
 */
import type { PocketApp } from '../../types.ts'

export type GrantWaitResult = 'granted' | 'cancelled'

/** Cap how long invoke can sit on 「正在送出」waiting for the grant sheet. */
export const GRANT_WAIT_TIMEOUT_MS = 45_000

type Opener = (app: PocketApp, settled: Promise<GrantWaitResult>) => void

/** Most-recent bind wins; unbind restores the previous surface. */
const openerStack: Opener[] = []

type PendingWait = {
  opener: Opener
  promise: Promise<GrantWaitResult>
  settle: (result: GrantWaitResult) => void
  timer: ReturnType<typeof setTimeout> | null
}

let pending: PendingWait | null = null

function currentOpener(): Opener | null {
  return openerStack[openerStack.length - 1] ?? null
}

function releasePending(result: GrantWaitResult): void {
  const wait = pending
  if (!wait) return
  pending = null
  if (wait.timer) clearTimeout(wait.timer)
  wait.settle(result)
}

function cancelPendingIfNoOpener(): void {
  if (pending && !currentOpener()) releasePending('cancelled')
}

/**
 * Register the surface that can show CapabilityGrantPrompt.
 * Pass the same function reference to `unbindGrantWaitOpener` on cleanup so a
 * leaving Studio sheet restores RunView's opener instead of wiping the slot.
 */
export function bindGrantWaitOpener(fn: Opener | null): void {
  if (!fn) {
    openerStack.length = 0
    cancelPendingIfNoOpener()
    return
  }
  const i = openerStack.lastIndexOf(fn)
  if (i >= 0) openerStack.splice(i, 1)
  openerStack.push(fn)
}

/** Remove this opener; the previous bind (if any) becomes active again. */
export function unbindGrantWaitOpener(fn: Opener): void {
  const i = openerStack.lastIndexOf(fn)
  if (i >= 0) openerStack.splice(i, 1)
  if (pending?.opener === fn) releasePending('cancelled')
}

export function resolveGrantWait(result: GrantWaitResult): void {
  releasePending(result)
}

export function waitForAppGrant(app: PocketApp): Promise<GrantWaitResult> {
  if (pending) return pending.promise

  const opener = currentOpener()
  if (!opener) return Promise.resolve('cancelled')

  let settle!: (result: GrantWaitResult) => void
  const promise = new Promise<GrantWaitResult>((resolve) => {
    settle = resolve
  })

  const timer = setTimeout(() => releasePending('cancelled'), GRANT_WAIT_TIMEOUT_MS)
  pending = { opener, promise, settle, timer }

  try {
    opener(app, promise)
  } catch {
    releasePending('cancelled')
  }

  return promise
}

export function resetGrantWaitForTests(): void {
  if (pending?.timer) clearTimeout(pending.timer)
  openerStack.length = 0
  pending = null
}
