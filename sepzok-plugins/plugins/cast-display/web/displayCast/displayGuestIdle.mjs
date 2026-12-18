/** Guest page stops /state polls after this long in waiting. */
export const DISPLAY_GUEST_WAIT_IDLE_MS = 120_000

/** Guest page stops /state polls after this long in pending. */
export const DISPLAY_GUEST_PENDING_IDLE_MS = 120_000

/** Guest page stops occupied /state polls after this long with no cast change. */
export const DISPLAY_GUEST_OCCUPIED_IDLE_MS = 30 * 60 * 1000

export const DISPLAY_GUEST_POLL_MS = 800

/** Occupied and visible: same poller, slower. */
export const DISPLAY_GUEST_OCCUPIED_POLL_MS = 5_000

/**
 * Waiting QR screen only. Pending and occupied use displayGuestPollPlan.
 * @param {string} status
 * @param {number} elapsedMs
 * @param {number} [idleMs]
 */
export function displayGuestWaitShouldPause(
  status,
  elapsedMs,
  idleMs = DISPLAY_GUEST_WAIT_IDLE_MS,
) {
  return status === 'waiting' && Number(elapsedMs) >= idleMs
}

/**
 * Fingerprint of the occupied cast fields this poller still has to show.
 * App name is not part of the clock.
 * Written so the guest page can inject the same function (no arrows, no optional chaining).
 * @param {object} [state]
 */
export function displayGuestOccupiedStateKey(state) {
  var row = state || {}
  var progress = row.packageProgress || {}
  return JSON.stringify({
    status: row.status || '',
    hasPackage: row.hasPackage === true,
    packageTicket: row.packageTicket || '',
    receivedChunks: Number(progress.receivedChunks) || 0,
    totalChunks: Number(progress.totalChunks) || 0,
  })
}

/**
 * One poller. Hidden occupied pauses. Visible occupied backs off.
 * Unchanged occupied stops after 30 minutes. Pending and waiting stop after 2 minutes.
 * While the page is hidden, pause wins over the occupied stop so the button is not the hidden behavior.
 * @param {object} [input]
 * @returns {{ intervalMs: number, pause: boolean, stop: boolean }}
 */
export function displayGuestPollPlan(input) {
  var row = input || {}
  var status = row.status || ''
  var hidden = row.pageHidden === true
  var unchangedMs = Number(row.unchangedMs) || 0
  if (status === 'occupied' && hidden) {
    return { intervalMs: DISPLAY_GUEST_OCCUPIED_POLL_MS, pause: true, stop: false }
  }
  if (status === 'occupied' && unchangedMs >= DISPLAY_GUEST_OCCUPIED_IDLE_MS) {
    return { intervalMs: DISPLAY_GUEST_OCCUPIED_POLL_MS, pause: false, stop: true }
  }
  if (status === 'occupied') {
    return { intervalMs: DISPLAY_GUEST_OCCUPIED_POLL_MS, pause: false, stop: false }
  }
  if (status === 'pending' && unchangedMs >= DISPLAY_GUEST_PENDING_IDLE_MS) {
    return { intervalMs: DISPLAY_GUEST_POLL_MS, pause: false, stop: true }
  }
  if (status === 'waiting' && unchangedMs >= DISPLAY_GUEST_WAIT_IDLE_MS) {
    return { intervalMs: DISPLAY_GUEST_POLL_MS, pause: false, stop: true }
  }
  return { intervalMs: DISPLAY_GUEST_POLL_MS, pause: false, stop: false }
}
