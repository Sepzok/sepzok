import { releaseTaskKeepAlive, transferStudioKeepAlive, type TaskKeepAliveHandle } from '../taskKeepAlive.ts'
import { CREATE_PLAN_AUTO_START_WAIT_MS } from './createPlanAutoMake.ts'

type Owner = { id: string; createPlan?: { revision?: number } | null }
type Key = { appId: string; revision: number; epoch: number }
type Waiting = Key & { handle: TaskKeepAliveHandle; timer?: ReturnType<typeof setTimeout> }

// The UI still owns confirmation. This deadline only bounds a stranded lease
// when the plan pin never mounts or the confirmation cannot start a run.
export const PLAN_HANDOFF_TIMEOUT_MS = CREATE_PLAN_AUTO_START_WAIT_MS + 5000

export function createPlanCountdownLease(app: { current: Owner }, stop: { current: number }) {
  let waiting: Waiting | undefined
  let requesting: Key | undefined
  const key = (): Key => ({
    appId: app.current.id, revision: app.current.createPlan?.revision ?? 0, epoch: stop.current,
  })
  const matches = (a: Key, b: Key) =>
    a.appId === b.appId && a.revision === b.revision && a.epoch === b.epoch
  const current = (owner: Key) => matches(owner, key())
  function take(owner: Key) {
    if (!waiting || !matches(waiting, owner)) return
    const { timer, handle } = waiting
    waiting = undefined
    clearTimeout(timer)
    return handle
  }
  function cancel(owner?: Key) {
    if (waiting) releaseTaskKeepAlive(take(owner ?? waiting))
  }
  function renew(owner: Key) {
    if (!waiting || !matches(waiting, owner) || !current(owner)) return
    clearTimeout(waiting.timer)
    const next = { ...waiting }
    waiting = next
    next.timer = setTimeout(() => {
      if (waiting === next) cancel(next)
    }, PLAN_HANDOFF_TIMEOUT_MS)
  }
  function park(handle: TaskKeepAliveHandle | null, owner: Key) {
    if (!current(owner)) return
    const moved = transferStudioKeepAlive(handle)
    if (!moved) return
    cancel()
    waiting = { ...owner, handle: moved }
    renew(owner)
  }
  function requestPermission(owner: Key) {
    if (!current(owner) || (requesting && current(requesting))) return false
    requesting = owner
    return true
  }
  function finishPermission(owner: Key) {
    if (requesting !== owner) return false
    requesting = undefined
    return current(owner)
  }
  function discardStale() {
    if (waiting && !current(waiting)) cancel(waiting)
  }
  return { key, current, park, renew, cancel, discardStale, requestPermission, finishPermission, claim: (owner: Key) => current(owner) ? take(owner) : undefined }
}

export type PlanCountdownLease = ReturnType<typeof createPlanCountdownLease>
