/** Swipe-up distance (px) to dismiss the plan shade, like a system drop sheet. */
export const PLAN_SHADE_DISMISS_DY = 40

export function shouldDismissPlanShade(startY: number, endY: number): boolean {
  return startY - endY >= PLAN_SHADE_DISMISS_DY
}
