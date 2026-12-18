import { useEffect, useRef, type ReactNode } from 'react'
import { pushOverlayBack } from '../lib/overlayBack.ts'
import { Button } from './Button'

export function RememberAskCard({
  title,
  children,
  remember,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  placement = 'inline',
  dismissOnOutside = placement === 'host',
}: {
  title: string
  children: ReactNode
  remember?: {
    checked: boolean
    label: string
    onChange: (next: boolean) => void
  }
  confirmLabel: string
  cancelLabel?: string
  onConfirm: () => void
  onCancel?: () => void
  placement?: 'inline' | 'host'
  /** Host cards: tap outside cancels. Off for teaching steps the user should answer. */
  dismissOnOutside?: boolean
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const onCancelRef = useRef(onCancel)
  onCancelRef.current = onCancel
  useEffect(() => {
    if (placement !== 'host' || !onCancelRef.current) return
    const unback = pushOverlayBack(() => {
      onCancelRef.current?.()
      return true
    }, 'remember-ask')
    if (!dismissOnOutside) return unback
    const onPointerDown = (event: PointerEvent) => {
      const root = rootRef.current
      if (!root || root.contains(event.target as Node)) return
      onCancelRef.current?.()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      unback()
      document.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [placement, dismissOnOutside])

  const showTitle = placement === 'host'
  return (
    <div
      ref={rootRef}
      className={`remember-ask-card remember-ask-card--${placement}`}
      role={placement === 'host' ? 'dialog' : 'region'}
      aria-modal={placement === 'host' ? false : undefined}
      aria-label={title}
    >
      {showTitle ? <h2 className="remember-ask-card-title">{title}</h2> : null}
      <div className="remember-ask-card-body">{children}</div>
        {remember ? (
          <div className="remember-ask-card-row">
            <label className="settings-check-row">
              <input
                type="checkbox"
                checked={remember.checked}
                onChange={(e) => remember.onChange(e.target.checked)}
              />
              <span>{remember.label}</span>
            </label>
          </div>
        ) : null}
        <div className="host-action-bar remember-ask-card-actions">
          {cancelLabel && onCancel ? (
            <Button size="sm" variant="ghost" onClick={onCancel}>
              {cancelLabel}
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
    </div>
  )
}
