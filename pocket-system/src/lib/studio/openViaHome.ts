/** Leave Studio like Back, land on Home, pulse the icon, then open. */

export const OPEN_VIA_HOME_SETTLE_MS = 500
export const OPEN_VIA_HOME_PULSE_MS = 900
export const OPEN_VIA_HOME_FALLBACK_MS = 1800

/** Keep the armed timer across grid refreshes unless the icon just appeared. */
export function shouldKeepOpenViaHomeTimer(input: {
  pendingId: string | null
  armedFor: string | null
  armedFound: boolean
  nowFound: boolean
}): boolean {
  if (!input.pendingId || input.armedFor !== input.pendingId) return false
  if (input.nowFound && !input.armedFound) return false
  return true
}

let pendingId: string | null = null
const listeners = new Set<() => void>()

function notify(): void {
  for (const fn of listeners) fn()
}

export function requestOpenViaHome(appId: string): void {
  const id = appId.trim()
  if (!id) return
  pendingId = id
  notify()
}

export function peekOpenViaHome(): string | null {
  return pendingId
}

export function takeOpenViaHome(): string | null {
  const id = pendingId
  pendingId = null
  if (id) notify()
  return id
}

export function clearOpenViaHome(): void {
  if (!pendingId) return
  pendingId = null
  notify()
}

export function subscribeOpenViaHome(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function resetOpenViaHomeForTests(): void {
  pendingId = null
  listeners.clear()
}

export function openViaHomeDelayMs(foundOnHome: boolean): number {
  return foundOnHome
    ? OPEN_VIA_HOME_SETTLE_MS + OPEN_VIA_HOME_PULSE_MS
    : OPEN_VIA_HOME_FALLBACK_MS
}

/** Page that holds the app's icon on the chrono grid, or null when absent. */
export function openViaHomePage(
  cells: ReadonlyArray<{ id: string }>,
  appId: string,
  pageSize: number,
): number | null {
  const at = cells.findIndex((cell) => cell.id === appId)
  return at < 0 ? null : Math.floor(at / Math.max(1, pageSize))
}
