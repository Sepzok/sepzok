export const STATUS_HUD_POS_KEY = 'pocket.studio.statusHudPos'
export const STATUS_HUD_DRAG_THRESHOLD = 8
export const STATUS_HUD_MARGIN = 12

export interface StatusHudPos {
  left: number
  top: number
}

export function readStatusHudPos(): StatusHudPos | null {
  try {
    const raw = sessionStorage.getItem(STATUS_HUD_POS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StatusHudPos
    if (
      typeof parsed?.left === 'number' &&
      typeof parsed?.top === 'number' &&
      Number.isFinite(parsed.left) &&
      Number.isFinite(parsed.top)
    ) {
      return parsed
    }
  } catch {
    /* ignore */
  }
  return null
}

export function writeStatusHudPos(pos: StatusHudPos): void {
  try {
    sessionStorage.setItem(STATUS_HUD_POS_KEY, JSON.stringify(pos))
  } catch {
    /* ignore */
  }
}

export function clampStatusHudPos(
  pos: StatusHudPos,
  width: number,
  height: number,
  containerWidth: number,
  containerHeight: number,
  opts?: { rightReserve?: number },
): StatusHudPos {
  const rightReserve = Math.max(0, opts?.rightReserve ?? 0)
  const maxLeft = Math.max(
    STATUS_HUD_MARGIN,
    containerWidth - width - STATUS_HUD_MARGIN - rightReserve,
  )
  const maxTop = Math.max(
    STATUS_HUD_MARGIN,
    containerHeight - height - STATUS_HUD_MARGIN,
  )
  return {
    left: Math.min(Math.max(STATUS_HUD_MARGIN, pos.left), maxLeft),
    top: Math.min(Math.max(STATUS_HUD_MARGIN, pos.top), maxTop),
  }
}
