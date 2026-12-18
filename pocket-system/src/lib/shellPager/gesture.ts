/** 首页横向换页、纵向换应用的手势判定（无界面依赖）。 */

export type PageSwitcherAxis = 'x' | 'y'

/** 手指移动超过这个距离才锁定方向。 */
export const PAGE_SWITCHER_AXIS_LOCK_PX = 16
/** 纵向位移超过横向的这个倍数才算纵向。 */
export const PAGE_SWITCHER_Y_LOCK_RATIO = 1.3
/** 松手时位移超过这个距离才提交换页。 */
export const DRAG_SWITCH_PX = 48

export function clamp01(n: number): number {
  if (n <= 0) return 0
  if (n >= 1) return 1
  return n
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t)
  return 1 - (1 - x) ** 3
}

/**
 * 首次锁定方向。纵向要明显占优，浅斜线算横向，避免左右换页误开应用列表。
 * 传入 `locked` 可在整段手势里保持第一次判断。
 */
export function pageSwitcherAxis(
  dx: number,
  dy: number,
  locked: PageSwitcherAxis | null = null,
): PageSwitcherAxis | null {
  if (locked === 'x' || locked === 'y') return locked
  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  if (Math.hypot(dx, dy) < PAGE_SWITCHER_AXIS_LOCK_PX) return null
  if (ay > ax * PAGE_SWITCHER_Y_LOCK_RATIO) return 'y'
  return 'x'
}

/** 横向拖动够远可预览底栏相邻页；提交仍用 DRAG_SWITCH_PX。 */
export function tabCyclePreviewDir(
  dx: number,
  dy: number,
  locked: PageSwitcherAxis | null = null,
): 1 | -1 | null {
  if (locked === 'y') return null
  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  if (locked === 'x') return ax === 0 ? null : dx < 0 ? 1 : -1
  if (ax < PAGE_SWITCHER_AXIS_LOCK_PX) return null
  if (ay > ax * PAGE_SWITCHER_Y_LOCK_RATIO) return null
  return dx < 0 ? 1 : -1
}
