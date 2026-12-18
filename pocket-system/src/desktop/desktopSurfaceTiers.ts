/** Hot / warm / cold for desktop phone run slots (live soft-cap + screen-off). */

import type { DesktopSlot } from './desktopSlots.ts'

/** Max simultaneous live run iframes (hot + warm). Excess non-focus runs go cold. */
export const DESKTOP_LIVE_SOFT_CAP = 3

export type DesktopSurfaceTier = 'hot' | 'warm' | 'cold'

export type DesktopRunTierRow = {
  slotId: string
  appId: string
  lastFocusedAt: number
}

/**
 * Assign surface tiers for open run slots.
 * Focused run → hot; other runs fill warm by recency until softCap; rest → cold.
 * Home / shell slots are ignored (caller filters to run only).
 */
export function assignDesktopRunSurfaceTiers(
  runRows: DesktopRunTierRow[],
  focusSlotId: string,
  softCap: number = DESKTOP_LIVE_SOFT_CAP,
): Map<string, DesktopSurfaceTier> {
  const out = new Map<string, DesktopSurfaceTier>()
  if (runRows.length === 0) return out

  const cap = Math.max(1, Math.floor(softCap))
  const focused = runRows.find((r) => r.slotId === focusSlotId)
  const others = runRows
    .filter((r) => r.slotId !== focusSlotId)
    .slice()
    .sort((a, b) => b.lastFocusedAt - a.lastFocusedAt)

  let liveLeft = cap
  if (focused) {
    out.set(focused.slotId, 'hot')
    liveLeft -= 1
  }
  for (const row of others) {
    if (liveLeft > 0) {
      out.set(row.slotId, 'warm')
      liveLeft -= 1
    } else {
      out.set(row.slotId, 'cold')
    }
  }
  return out
}

export function desktopRunTierRowsFromSlots(
  slots: DesktopSlot[],
): DesktopRunTierRow[] {
  const rows: DesktopRunTierRow[] = []
  for (const s of slots) {
    if (s.view.kind !== 'run') continue
    rows.push({
      slotId: s.id,
      appId: s.view.appId,
      lastFocusedAt: s.lastFocusedAt,
    })
  }
  return rows
}
