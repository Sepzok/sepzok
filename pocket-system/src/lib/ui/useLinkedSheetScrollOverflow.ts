import { useEffect, type RefObject } from 'react'
import { syncLinkedSheetScrollOverflowClass } from './linkedSheetScrollOverflow.ts'

/**
 * Observe a linked-sheet scroll body and toggle `is-overflowing` when needed.
 * Prefer wrapping variable content in `.linked-home-sheet-scroll-inner` so
 * ResizeObserver sees content height changes (peer list / QR), not only the
 * viewport box.
 */
export function useLinkedSheetScrollOverflow(
  ref: RefObject<HTMLElement | null>,
  /** Re-attach when a conditionally mounted scroll body appears. */
  active = true,
): void {
  useEffect(() => {
    if (!active) return
    const el = ref.current
    if (!el) return
    const sync = () => {
      syncLinkedSheetScrollOverflowClass(el)
    }
    sync()
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            sync()
          })
        : null
    ro?.observe(el)
    const inner = el.querySelector('.linked-home-sheet-scroll-inner')
    if (inner instanceof Element) {
      ro?.observe(inner)
    } else {
      for (const child of Array.from(el.children)) {
        if (child instanceof Element) ro?.observe(child)
      }
    }
    const mo =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            sync()
            if (!(inner instanceof Element)) {
              for (const child of Array.from(el.children)) {
                if (child instanceof Element) ro?.observe(child)
              }
            }
          })
        : null
    mo?.observe(el, { childList: true, subtree: true })
    el.addEventListener('scroll', sync, { passive: true })
    return () => {
      ro?.disconnect()
      mo?.disconnect()
      el.removeEventListener('scroll', sync)
      el.classList.remove('is-overflowing')
    }
  }, [active, ref])
}
