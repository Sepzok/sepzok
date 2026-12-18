import { SHOWCASE_MORPH_MS } from './companionShowcase.ts'

function prefersReducedMotion(explicit?: boolean): boolean {
  if (explicit === true) return true
  return (
    typeof matchMedia === 'function' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * Collapse a companion panel into an anchor (bubble / chrome button).
 * Pass a live element or a frozen rect — callers that unmount first should
 * freeze getBoundingClientRect before closing the page.
 */
export function morphCollapseToAnchor(
  from: HTMLElement | DOMRect | null,
  toEl: HTMLElement | null,
  opts?: { ms?: number; reducedMotion?: boolean },
): Promise<void> {
  const ms = opts?.ms ?? SHOWCASE_MORPH_MS
  const reduced = prefersReducedMotion(opts?.reducedMotion)

  if (!from || typeof document === 'undefined') {
    return Promise.resolve()
  }

  const box =
    from instanceof DOMRect
      ? from
      : from.getBoundingClientRect()

  if (reduced || !toEl || box.width < 2 || box.height < 2) {
    return new Promise((resolve) => {
      window.setTimeout(resolve, reduced ? Math.min(ms, 120) : 0)
    })
  }

  const to = toEl.getBoundingClientRect()
  const ghost = document.createElement('div')
  ghost.className = 'studio-collapse-ghost companion-showcase-ghost'
  ghost.setAttribute('aria-hidden', 'true')
  ghost.style.left = `${box.left}px`
  ghost.style.top = `${box.top}px`
  ghost.style.width = `${box.width}px`
  ghost.style.height = `${Math.min(box.height, 280)}px`
  document.body.appendChild(ghost)

  const dx = to.left + to.width / 2 - (box.left + box.width / 2)
  const dy =
    to.top + to.height / 2 - (box.top + Math.min(box.height, 280) / 2)

  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      ghost.style.transform = `translate(${dx}px, ${dy}px) scale(0.12)`
      ghost.style.opacity = '0'
    })
    window.setTimeout(() => {
      ghost.remove()
      resolve()
    }, ms)
  })
}
