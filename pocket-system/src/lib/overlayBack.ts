/** Host overlay dismiss stack for Android system back / edge swipe. */

type DismissFn = () => boolean

export type OverlayBackOpts = {
  /**
   * Cover the installed preview phone (shell + screen) as one unit.
   * Default true so a new dialog cannot sit between host chrome and native glass.
   * Opt out only for the preview window's own back handler.
   */
  occludeNativePreview?: boolean
}

type OverlayBackEntry = {
  dismiss: DismissFn
  label: string
  occludeNativePreview: boolean
}

const stack: OverlayBackEntry[] = []
const listeners = new Set<() => void>()
let lastDismissed: string | null = null
let lastSkipped: string[] = []

function notifyOverlayBack(): void {
  for (const fn of listeners) fn()
}

export function subscribeOverlayBack(onChange: () => void): () => void {
  listeners.add(onChange)
  return () => {
    listeners.delete(onChange)
  }
}

export function overlayOccludesNativePreview(): boolean {
  return stack.some((entry) => entry.occludeNativePreview)
}

export function pushOverlayBack(
  dismiss: DismissFn,
  label = 'overlay',
  opts?: OverlayBackOpts,
): () => void {
  const entry: OverlayBackEntry = {
    dismiss,
    label: label.trim() || 'overlay',
    occludeNativePreview: opts?.occludeNativePreview !== false,
  }
  stack.push(entry)
  notifyOverlayBack()
  return () => {
    const i = stack.lastIndexOf(entry)
    if (i >= 0) stack.splice(i, 1)
    notifyOverlayBack()
  }
}

export function overlayBackLabels(): string[] {
  return stack.map((entry) => entry.label)
}

export function lastOverlayDismissed(): string | null {
  return lastDismissed
}

export function lastOverlaySkipped(): string[] {
  return lastSkipped.slice()
}

/** Close the top overlay. True when something handled the back. */
export function dismissTopOverlay(): boolean {
  lastDismissed = null
  lastSkipped = []
  while (stack.length) {
    const entry = stack.pop()
    if (!entry) {
      notifyOverlayBack()
      return false
    }
    try {
      if (entry.dismiss()) {
        lastDismissed = entry.label
        notifyOverlayBack()
        return true
      }
      lastSkipped.push(entry.label)
    } catch {
      lastSkipped.push(entry.label)
    }
  }
  notifyOverlayBack()
  return false
}

export function overlayBackDepth(): number {
  return stack.length
}

/** Test hook. */
export function __resetOverlayBackForTests(): void {
  stack.length = 0
  lastDismissed = null
  lastSkipped = []
  notifyOverlayBack()
}
