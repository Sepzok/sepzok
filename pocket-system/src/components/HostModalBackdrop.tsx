import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { pushOverlayBack } from '../lib/overlayBack'

const FOCUSABLE =
  'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

/** Open backdrops, oldest first; only the top one reacts to the keyboard. */
const openStack: object[] = []

type Props = {
  children: ReactNode
  onDismiss: () => void
  label?: string
  /** Ignore backdrop dismiss for this many ms after mount. */
  dismissGuardMs?: number
  /** Marks a backdrop whose dialog needs a higher layer. */
  layer?: string
}

/**
 * Host covering overlay. Portals to document.body and occludes the installed
 * preview phone so a new dialog cannot sit between shell and screen.
 */
export function HostModalBackdrop({
  children,
  onDismiss,
  label = 'modal',
  dismissGuardMs = 0,
  layer,
}: Props) {
  const onDismissRef = useRef(onDismiss)
  onDismissRef.current = onDismiss
  const openedAtRef = useRef(Date.now())
  useEffect(
    () =>
      pushOverlayBack(() => {
        onDismissRef.current()
        return true
      }, label),
    [label],
  )
  const backdropRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = backdropRef.current
    const previous = document.activeElement as HTMLElement | null
    const dialog = root?.querySelector<HTMLElement>('[role="dialog"]') ?? null
    const focusables = () =>
      Array.from(
        (dialog ?? root)?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [],
      ).filter((el) => !el.hasAttribute('disabled'))
    if (!root?.contains(document.activeElement)) {
      if (dialog && !dialog.hasAttribute('tabindex')) {
        dialog.setAttribute('tabindex', '-1')
      }
      ;(focusables()[0] ?? dialog)?.focus({ preventScroll: true })
    }
    const token = {}
    openStack.push(token)
    const onKey = (event: KeyboardEvent) => {
      if (openStack[openStack.length - 1] !== token) return
      if (event.key === 'Escape') {
        event.stopPropagation()
        onDismissRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const list = focusables()
      if (list.length === 0) {
        event.preventDefault()
        return
      }
      const first = list[0]
      const last = list[list.length - 1]
      const active = document.activeElement
      if (event.shiftKey && (active === first || !root?.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || !root?.contains(active))) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      const at = openStack.indexOf(token)
      if (at >= 0) openStack.splice(at, 1)
      if (previous && previous.isConnected) previous.focus({ preventScroll: true })
    }
  }, [])
  return createPortal(
    <div
      ref={backdropRef}
      className="modal-backdrop"
      data-layer={layer}
      role="presentation"
      onClick={() => {
        if (dismissGuardMs > 0 && Date.now() - openedAtRef.current < dismissGuardMs) {
          return
        }
        onDismiss()
      }}
    >
      {children}
    </div>,
    document.body,
  )
}
