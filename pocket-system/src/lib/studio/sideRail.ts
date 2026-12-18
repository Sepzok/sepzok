import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
/** Persist Studio side-rail collapsed (minimal FAB) vs Douyin rail. */

export const SIDE_RAIL_MIN_STORAGE_KEY = 'sepzok.studio.sideRail.min'
export const SIDE_RAIL_MIN_POS_KEY = 'sepzok.studio.sideRail.minPos'
export const SIDE_RAIL_LAYOUT_KEY = 'sepzok.studio.sideRail.layout'

/** Right gutter so the dialog sits beside the expanded rail, not under it. */
export const SIDE_RAIL_EXPANDED_GUTTER = 72

export type SideRailMinPos = { left: number; top: number }
export type SideRailLayout = 'vertical' | 'horizontal'
export type SideRailInsets = {
  top: number
  right: number
  bottom: number
  left: number
}
export type SideRailToggleMark =
  | 'chevron-up'
  | 'chevron-down'
  | 'chevron-left'
  | 'chevron-right'

/** Arrow points in the direction the rail will move when clicked. */
export function sideRailToggleMark(
  layout: SideRailLayout,
  minimized: boolean,
): SideRailToggleMark {
  if (layout === 'horizontal') {
    return minimized ? 'chevron-left' : 'chevron-right'
  }
  return minimized ? 'chevron-up' : 'chevron-down'
}

export function loadSideRailMinimized(): boolean {
  try {
    return hostStorageGet(SIDE_RAIL_MIN_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

/** @returns false when storage write failed (quota / private mode). */
export function saveSideRailMinimized(on: boolean): boolean {
  try {
    if (on) {
      hostStorageSet(SIDE_RAIL_MIN_STORAGE_KEY, '1')
    } else {
      hostStorageRemove(SIDE_RAIL_MIN_STORAGE_KEY)
    }
    return loadSideRailMinimized() === on
  } catch {
    return false
  }
}

export function loadSideRailMinPos(): SideRailMinPos | null {
  try {
    const raw = hostStorageGet(SIDE_RAIL_MIN_POS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { left?: unknown; top?: unknown }
    if (typeof parsed.left !== 'number' || typeof parsed.top !== 'number') {
      return null
    }
    if (!Number.isFinite(parsed.left) || !Number.isFinite(parsed.top)) {
      return null
    }
    return { left: parsed.left, top: parsed.top }
  } catch {
    return null
  }
}

/** @returns false when storage write failed (quota / private mode). */
export function saveSideRailMinPos(pos: SideRailMinPos): boolean {
  try {
    hostStorageSet(
      SIDE_RAIL_MIN_POS_KEY,
      JSON.stringify({ left: pos.left, top: pos.top }),
    )
    return true
  } catch {
    return false
  }
}

export function loadSideRailLayout(): SideRailLayout {
  try {
    return hostStorageGet(SIDE_RAIL_LAYOUT_KEY) === 'horizontal'
      ? 'horizontal'
      : 'vertical'
  } catch {
    return 'vertical'
  }
}

/** @returns false when storage write failed (quota / private mode). */
export function saveSideRailLayout(layout: SideRailLayout): boolean {
  try {
    if (layout === 'horizontal') {
      hostStorageSet(SIDE_RAIL_LAYOUT_KEY, 'horizontal')
    } else {
      hostStorageRemove(SIDE_RAIL_LAYOUT_KEY)
    }
    return loadSideRailLayout() === layout
  } catch {
    return false
  }
}

function parseCssPx(raw: string): number {
  const n = Number.parseFloat(raw)
  return Number.isFinite(n) && n > 0 ? n : 0
}

/** Host safe-area tokens (`--safe-*`), at least `min` px on each side. */
export function readHostSafeInsets(min = 8): SideRailInsets {
  if (typeof document === 'undefined') {
    return { top: min, right: min, bottom: min, left: min }
  }
  const style = getComputedStyle(document.documentElement)
  return {
    top: Math.max(min, parseCssPx(style.getPropertyValue('--safe-top'))),
    right: Math.max(min, parseCssPx(style.getPropertyValue('--safe-right'))),
    bottom: Math.max(min, parseCssPx(style.getPropertyValue('--safe-bottom'))),
    left: Math.max(min, parseCssPx(style.getPropertyValue('--safe-left'))),
  }
}

export function sideRailPads(opts: {
  margin?: number
  insets?: Partial<SideRailInsets>
  bottomReserve?: number
}): SideRailInsets {
  const margin = opts.margin ?? 8
  return {
    top: Math.max(margin, opts.insets?.top ?? 0),
    right: Math.max(margin, opts.insets?.right ?? 0),
    bottom: Math.max(margin, opts.insets?.bottom ?? 0) + (opts.bottomReserve ?? 0),
    left: Math.max(margin, opts.insets?.left ?? 0),
  }
}

function clampRectPos(
  pos: SideRailMinPos,
  size: { width: number; height: number },
  viewport: { width: number; height: number },
  pads: SideRailInsets,
): SideRailMinPos {
  const maxL = Math.max(pads.left, viewport.width - size.width - pads.right)
  const maxT = Math.max(pads.top, viewport.height - size.height - pads.bottom)
  return {
    left: Math.min(maxL, Math.max(pads.left, pos.left)),
    top: Math.min(maxT, Math.max(pads.top, pos.top)),
  }
}

export function clampSideRailMinPos(
  pos: SideRailMinPos,
  size: { width: number; height: number },
  viewport: { width: number; height: number },
  margin = 8,
): SideRailMinPos {
  return clampRectPos(pos, size, viewport, {
    top: margin,
    right: margin,
    bottom: margin,
    left: margin,
  })
}

/** Top-left of the whole group when the toggle sits at `togglePos`. */
export function sideRailGroupOrigin(
  togglePos: SideRailMinPos,
  group: { width: number; height: number },
  toggle: { width: number; height: number },
  layout: SideRailLayout,
  minimized: boolean,
): SideRailMinPos {
  if (minimized) return { left: togglePos.left, top: togglePos.top }
  if (layout === 'horizontal') {
    return {
      left: togglePos.left - (group.width - toggle.width),
      top: togglePos.top,
    }
  }
  return {
    left: togglePos.left,
    top: togglePos.top - (group.height - toggle.height),
  }
}

/**
 * Keep the rail on-screen.
 * `pos` is the toggle's top-left.
 * `pinToggle` (expand/collapse / resize): only the arrow must stay in the
 * safe rect — the group may clip. Drag uses the full group.
 */
export function clampSideRailTogglePos(
  pos: SideRailMinPos,
  group: { width: number; height: number },
  toggle: { width: number; height: number },
  viewport: { width: number; height: number },
  opts: {
    layout: SideRailLayout
    minimized: boolean
    margin?: number
    bottomReserve?: number
    insets?: Partial<SideRailInsets>
    pinToggle?: boolean
  },
): SideRailMinPos {
  const pads = sideRailPads(opts)
  if (opts.pinToggle || opts.minimized) {
    return clampRectPos(pos, toggle, viewport, pads)
  }
  const origin = sideRailGroupOrigin(
    pos,
    group,
    toggle,
    opts.layout,
    false,
  )
  const clampedOrigin = clampRectPos(origin, group, viewport, pads)
  if (opts.layout === 'horizontal') {
    return {
      left: clampedOrigin.left + (group.width - toggle.width),
      top: clampedOrigin.top,
    }
  }
  return {
    left: clampedOrigin.left,
    top: clampedOrigin.top + (group.height - toggle.height),
  }
}
