/** Selector for create-guide UI that must not dismiss dock panels. */
export const CREATE_GUIDE_OUTSIDE_CLICK_IGNORE =
  '.studio-create-im-actions, .create-guide-picker, .remember-ask-card'

export function elementInCreateGuideOverlay(
  el: { closest(selectors: string): unknown } | null | undefined,
): boolean {
  return Boolean(el?.closest(CREATE_GUIDE_OUTSIDE_CLICK_IGNORE))
}

/**
 * The dock closes its switch panel on document outside-click.
 * Create-guide overlay/bubble live outside the bar; ignore those targets
 * so Next/Skip mousedown does not collapse the panel before click fires.
 */
export function shouldIgnorePanelOutsideClick(
  target: EventTarget | null,
  barRoot: Node | null,
): boolean {
  if (!barRoot || !(target instanceof Node)) return true
  if (barRoot.contains(target)) return true
  const el = target instanceof Element ? target : target.parentElement
  return elementInCreateGuideOverlay(el)
}
