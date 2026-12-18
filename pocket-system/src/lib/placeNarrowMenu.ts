export type MenuRect = {
  left: number
  top: number
  right: number
  bottom: number
}

export type MenuBox = {
  width: number
  height: number
}

export type MenuViewport = {
  left: number
  top: number
  width: number
  height: number
}

export type NarrowMenuPrefer = 'auto' | 'above' | 'below'

/** Place a compact overflow panel near a trigger, flipped and clamped to the viewport. */
export function placeNarrowMenu({
  trigger,
  panel,
  viewport,
  gap = 4,
  padding = 8,
  prefer = 'auto',
}: {
  trigger: MenuRect
  panel: MenuBox
  viewport: MenuViewport
  gap?: number
  padding?: number
  /**
   * Foot chrome near the bottom should pass `above` so a short panel does not
   * sit over the composer even when it still "fits" in the viewport below.
   */
  prefer?: NarrowMenuPrefer
}): { top: number; left: number } {
  const viewBottom = viewport.top + viewport.height
  const spaceBelow = viewBottom - trigger.bottom - padding
  const spaceAbove = trigger.top - viewport.top - padding
  const overflowsBelow =
    trigger.bottom + gap + panel.height > viewBottom - padding
  const overflowsAbove =
    trigger.top - gap - panel.height < viewport.top + padding

  let placeAbove: boolean
  if (prefer === 'above') {
    placeAbove = !overflowsAbove || spaceAbove >= spaceBelow
  } else if (prefer === 'below') {
    placeAbove = overflowsBelow && spaceAbove > spaceBelow
  } else {
    placeAbove = overflowsBelow && spaceAbove > spaceBelow
  }

  let top = placeAbove
    ? trigger.top - viewport.top - panel.height - gap
    : trigger.bottom - viewport.top + gap
  let left = trigger.left - viewport.left

  const minLeft = padding
  const maxLeft = viewport.width - panel.width - padding
  left = Math.min(Math.max(left, minLeft), Math.max(minLeft, maxLeft))

  const minTop = padding
  const maxTop = viewport.height - panel.height - padding
  top = Math.min(Math.max(top, minTop), Math.max(minTop, maxTop))

  return { top, left }
}
