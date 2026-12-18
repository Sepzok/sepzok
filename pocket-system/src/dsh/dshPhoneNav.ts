/**
 * Parent (DSH phone chrome) → host iframe phone-nav commands.
 * Same-origin or cross-origin: always postMessage (never touch iframe globals).
 */

export const DSH_PHONE_NAV_SOURCE = 'sepzok-dsh-phone-nav' as const

export type DshPhoneNavAction = 'back' | 'home' | 'recent' | 'reload'

export type DshPhoneNavMessage = {
  source: typeof DSH_PHONE_NAV_SOURCE
  type: 'phone-nav'
  action: DshPhoneNavAction
}

export function isDshPhoneNavMessage(data: unknown): data is DshPhoneNavMessage {
  if (!data || typeof data !== 'object') return false
  const row = data as Record<string, unknown>
  if (row.source !== DSH_PHONE_NAV_SOURCE || row.type !== 'phone-nav') return false
  return (
    row.action === 'back' ||
    row.action === 'home' ||
    row.action === 'recent' ||
    row.action === 'reload'
  )
}

export function postDshPhoneNav(
  action: DshPhoneNavAction,
  target: Window | null,
  targetOrigin = '*',
): void {
  if (!target) return
  try {
    if (typeof window !== 'undefined' && target === window) return
  } catch {
    /* non-browser */
  }
  const message: DshPhoneNavMessage = {
    source: DSH_PHONE_NAV_SOURCE,
    type: 'phone-nav',
    action,
  }
  target.postMessage(message, targetOrigin)
}

export type DshPhoneNavApi = {
  /** Pop one layer; true if something closed / moved. */
  back: () => boolean
  /** Leave overlays and return to the launcher root. */
  home: () => void
  /** Open recent-apps surface when available. */
  recent: () => void
}
