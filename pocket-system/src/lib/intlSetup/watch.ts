import { isAndroidShell } from '../a2hs.ts'
import { readInjectedDistribution } from './gate.ts'

export { isIntlFullAndroidShell, readInjectedDistribution } from './gate.ts'

export type IntlFullAndroidTopSlot = 'absent' | 'reserved' | 'ready'

/**
 * AI-page top block for an international full install.
 * Android + locale gate `full` is known without the native distribution label.
 * Until that label is injected the block stays reserved at the same height.
 */
export function intlFullAndroidTopSlot(input: {
  androidShell: boolean
  localeGate: string
  injected: boolean
}): IntlFullAndroidTopSlot {
  if (!input.androidShell || input.localeGate !== 'full') return 'absent'
  if (!input.injected) return 'reserved'
  return 'ready'
}

const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | null = null

function notify(): void {
  for (const listener of listeners) listener()
}

function stop(): void {
  if (timer == null) return
  clearInterval(timer)
  timer = null
}

/** Re-render when native sets `__sepzokDistribution` after boot. */
export function subscribeInjectedDistribution(
  listener: () => void,
): () => void {
  listeners.add(listener)
  let android = false
  try {
    android = isAndroidShell()
  } catch {
    android = false
  }
  if (
    android &&
    readInjectedDistribution() == null &&
    timer == null &&
    typeof window !== 'undefined'
  ) {
    timer = setInterval(() => {
      if (readInjectedDistribution() == null) return
      stop()
      notify()
    }, 50)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) stop()
  }
}
