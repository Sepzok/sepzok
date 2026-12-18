import { useSyncExternalStore } from 'react'
import { readHostKeyboardOpen } from '../hostIme.ts'

/**
 * Host soft-keyboard state, read from the `keyboard-open` class that
 * viewport.ts keeps on the root element. Layout that must not be squeezed by
 * the keyboard (a card above the input) reacts to this one signal instead of
 * measuring heights itself.
 */
function subscribe(onChange: () => void): () => void {
  if (typeof MutationObserver === 'undefined') return () => {}
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  })
  return () => observer.disconnect()
}

export function useHostKeyboardOpen(): boolean {
  return useSyncExternalStore(subscribe, readHostKeyboardOpen, () => false)
}
