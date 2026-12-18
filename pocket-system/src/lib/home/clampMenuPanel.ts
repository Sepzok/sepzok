/**
 * Keep an absolutely positioned menu panel inside a shell (phone / home page).
 * Prefers growing right from the trigger; shifts left if needed.
 */

export function clampMenuPanelInShell(opts: {
  root: HTMLElement
  panel: HTMLElement
  shell: Element
  pad?: number
}): { left: number; maxWidth: number } {
  const pad = opts.pad ?? 12
  const shellRect = opts.shell.getBoundingClientRect()
  const rootRect = opts.root.getBoundingClientRect()
  const avail = Math.max(120, shellRect.width - pad * 2)
  const maxWidth = Math.min(280, avail)
  opts.panel.style.width = `${maxWidth}px`
  opts.panel.style.maxWidth = `${maxWidth}px`
  // Prefer align to trigger start (grow right). Use maxWidth for math —
  // offsetWidth may still be the pre-clamp layout width in the same frame.
  let left = 0
  const panelWidth = maxWidth
  const absLeft = rootRect.left + left
  const overflowRight = absLeft + panelWidth - (shellRect.right - pad)
  if (overflowRight > 0) left -= overflowRight
  const overflowLeft = shellRect.left + pad - (rootRect.left + left)
  if (overflowLeft > 0) left += overflowLeft
  opts.panel.style.left = `${left}px`
  opts.panel.style.right = 'auto'
  return { left, maxWidth }
}

export function resolveHomeDeviceMenuShell(root: HTMLElement): Element {
  return (
    root.closest('.app-shell') ||
    root.closest('.in-use-home') ||
    root.closest('.launcher-dock') ||
    root.closest('.home-pager-chrome') ||
    root.ownerDocument.documentElement
  )
}
