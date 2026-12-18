export const PREVIEW_ORIGIN_SELECTOR = '[data-preview-origin]'
export const PREVIEW_ORIGIN_MS = 280

export type PreviewOriginBox = {
  left: number
  top: number
  width: number
  height: number
}

let remembered: PreviewOriginBox | null = null

export function boxFromRect(rect: {
  left: number
  top: number
  width: number
  height: number
}): PreviewOriginBox {
  return {
    left: rect.left,
    top: rect.top,
    width: Math.max(1, rect.width),
    height: Math.max(1, rect.height),
  }
}

export function rememberPreviewOriginFrom(el: Element | null): PreviewOriginBox | null {
  if (!el) return null
  const box = boxFromRect(el.getBoundingClientRect())
  remembered = box
  return box
}

export function readRememberedPreviewOrigin(): PreviewOriginBox | null {
  return remembered
}

export function previewOriginFromSelector(
  root: ParentNode | null = typeof document === 'undefined' ? null : document,
): PreviewOriginBox | null {
  const nodes = root?.querySelectorAll(PREVIEW_ORIGIN_SELECTOR)
  if (!nodes) return null
  for (let i = 0; i < nodes.length; i += 1) {
    const el = nodes.item(i)
    if (!el) continue
    const rect = el.getBoundingClientRect()
    if (rect.width >= 1 && rect.height >= 1) return boxFromRect(rect)
  }
  return null
}

let collapseHandler: (() => void) | null = null

export function registerPreviewOriginCollapse(fn: () => void): () => void {
  collapseHandler = fn
  return () => {
    if (collapseHandler === fn) collapseHandler = null
  }
}

export function requestPreviewOriginCollapse(): boolean {
  if (!collapseHandler) return false
  collapseHandler()
  return true
}

export function resolvePreviewOriginBox(
  root: ParentNode | null = typeof document === 'undefined' ? null : document,
): PreviewOriginBox | null {
  return previewOriginFromSelector(root) ?? remembered
}

export function prefersPreviewMotionReduce(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export function previewOriginKeyframes(
  origin: PreviewOriginBox,
  target: PreviewOriginBox,
  direction: 'in' | 'out',
): Keyframe[] {
  const ox = origin.left + origin.width / 2
  const oy = origin.top + origin.height / 2
  const tx = target.left + target.width / 2
  const ty = target.top + target.height / 2
  const sx = origin.width / Math.max(1, target.width)
  const sy = origin.height / Math.max(1, target.height)
  const from: Keyframe = {
    transform: `translate(${ox - tx}px, ${oy - ty}px) scale(${sx}, ${sy})`,
    opacity: 0.35,
  }
  const to: Keyframe = { transform: 'none', opacity: 1 }
  return direction === 'in' ? [from, to] : [to, from]
}

export type PreviewOriginMotionPhase = 'hide' | 'show'

let activeOriginMotion: Animation | null = null

export function cancelPreviewOriginMotion(el?: HTMLElement | null): void {
  const anim = activeOriginMotion
  activeOriginMotion = null
  if (anim) {
    try {
      anim.cancel()
    } catch {
      /* already finished */
    }
  }
  const listed = typeof el?.getAnimations === 'function' ? el.getAnimations() : []
  for (const extra of listed) {
    try {
      extra.cancel()
    } catch {
      /* already finished */
    }
  }
}

export function animatePreviewOrigin(
  el: HTMLElement | null,
  direction: 'in' | 'out',
  onPhase?: (phase: PreviewOriginMotionPhase) => void,
): Promise<void> {
  onPhase?.('hide')
  const finishIn = () => {
    if (direction === 'in') onPhase?.('show')
  }
  if (!el) {
    cancelPreviewOriginMotion()
    finishIn()
    return Promise.resolve()
  }
  cancelPreviewOriginMotion(el)
  const origin = resolvePreviewOriginBox()
  if (!origin) {
    finishIn()
    return Promise.resolve()
  }
  const target = boxFromRect(el.getBoundingClientRect())
  const anim = el.animate(previewOriginKeyframes(origin, target, direction), {
    duration: prefersPreviewMotionReduce() ? 1 : PREVIEW_ORIGIN_MS,
    easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    fill: direction === 'out' ? 'forwards' : 'none',
  })
  activeOriginMotion = anim
  return anim.finished
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      if (activeOriginMotion !== anim) return
      if (direction === 'in') {
        activeOriginMotion = null
        finishIn()
        return
      }
    })
}

export function resetPreviewOriginForTests(): void {
  remembered = null
  collapseHandler = null
  cancelPreviewOriginMotion()
}
