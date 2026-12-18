/** Visual CSS box of the native preview slot. Do not multiply by devicePixelRatio. */

export type NativePreviewSlotRect = {
  left: number
  top: number
  width: number
  height: number
  cssWidth: number
  cssHeight: number
  viewportWidth: number
  viewportHeight: number
}

export type NativePreviewSlotEl = {
  getBoundingClientRect: () => { left: number; top: number; width: number; height: number }
  offsetWidth: number
  offsetHeight: number
}

const MIN_BOX = 2

export function readNativePreviewSlot(
  el: NativePreviewSlotEl,
  viewport: { width: number; height: number },
): NativePreviewSlotRect | null {
  const box = el.getBoundingClientRect()
  if (box.width < MIN_BOX || box.height < MIN_BOX) return null
  if (el.offsetWidth < MIN_BOX || el.offsetHeight < MIN_BOX) return null
  if (viewport.width < MIN_BOX || viewport.height < MIN_BOX) return null
  return {
    left: box.left,
    top: box.top,
    width: box.width,
    height: box.height,
    cssWidth: el.offsetWidth,
    cssHeight: el.offsetHeight,
    viewportWidth: viewport.width,
    viewportHeight: viewport.height,
  }
}
