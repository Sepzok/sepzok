export const DISPLAY_GUEST_WAIT_IDLE_MS: number
export const DISPLAY_GUEST_PENDING_IDLE_MS: number
export const DISPLAY_GUEST_OCCUPIED_IDLE_MS: number
export const DISPLAY_GUEST_POLL_MS: number
export const DISPLAY_GUEST_OCCUPIED_POLL_MS: number
export function displayGuestWaitShouldPause(
  status: string,
  elapsedMs: number,
  idleMs?: number,
): boolean
export function displayGuestOccupiedStateKey(state?: {
  status?: string
  hasPackage?: boolean
  packageTicket?: string
  packageProgress?: { receivedChunks?: number; totalChunks?: number } | null
}): string
export function displayGuestPollPlan(input?: {
  status?: string
  pageHidden?: boolean
  unchangedMs?: number
}): { intervalMs: number; pause: boolean; stop: boolean }
