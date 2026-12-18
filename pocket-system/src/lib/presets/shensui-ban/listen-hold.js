/**
 * Hold-to-talk session machine.
 * listen()/record() are async; pointerup often fires before they resolve.
 */

export function createListenHold() {
  let gen = 0
  let handle = null
  let pending = 'none'

  return {
    begin() {
      if (handle && typeof handle.cancel === 'function') handle.cancel()
      gen += 1
      pending = 'none'
      handle = null
      return gen
    },
    requestStop() {
      if (handle) {
        const current = handle
        handle = null
        pending = 'none'
        return current
      }
      pending = 'stop'
      return null
    },
    requestCancel() {
      pending = 'cancel'
      gen += 1
      if (handle && typeof handle.cancel === 'function') handle.cancel()
      handle = null
    },
    /**
     * @returns {'dropped' | { stop: Function } | null}
     * dropped: stale or cancelled. object: caller should stop now. null: still holding.
     */
    attach(session, myGen) {
      if (!session || myGen !== gen || pending === 'cancel') {
        if (session && typeof session.cancel === 'function') session.cancel()
        return 'dropped'
      }
      if (pending === 'stop') {
        pending = 'none'
        handle = null
        return session
      }
      handle = session
      return null
    },
  }
}
