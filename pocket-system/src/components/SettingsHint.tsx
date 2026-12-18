import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useT } from '../lib/i18n/react'
import { resolveHostUiKind } from '../lib/hostUiKind.ts'
import { HostModalBackdrop } from './HostModalBackdrop'

interface Props {
  /** Dialog heading. The trigger stays a short mark beside this heading's row. */
  label: string
  children: ReactNode
}

/**
 * On-demand explanation. The trigger is a text button; a native tooltip is not
 * the exit (touch cannot reach it). Presentation follows the host kind:
 * - desktop: a centered dialog (own close button, Escape);
 * - mobile: a bottom sheet (tap outside or system back).
 */
export function SettingsHint({ label, children }: Props) {
  const t = useT()
  const titleId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const mobile = resolveHostUiKind() === 'mobile'
  const triggerLabel = t('settings.hint.open')

  useEffect(() => {
    if (!open) return
    if (!mobile) closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, mobile])

  if (children == null || children === false || children === '') return null
  const heading = label.trim() || t('settings.hint.open')

  return (
    <>
      <button
        type="button"
        className="settings-hint-button"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={triggerLabel}
        onClick={() => setOpen(true)}
      >
        <span className="settings-hint-button-icon" aria-hidden="true">
          ⓘ
        </span>
      </button>
      {open && mobile ? (
        <HostModalBackdrop
          onDismiss={() => setOpen(false)}
          label="settings-hint"
          layer="hint-sheet"
        >
          <div
            className="settings-hint-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onClick={(event) => event.stopPropagation()}
          >
            <span className="settings-hint-grabber" aria-hidden="true" />
            <h2 id={titleId} className="settings-hint-sheet-title">
              {heading}
            </h2>
            <div className="settings-hint-sheet-body">
              {typeof children === 'string' ? <p>{children}</p> : children}
            </div>
          </div>
        </HostModalBackdrop>
      ) : null}
      {open && !mobile ? (
        <HostModalBackdrop onDismiss={() => setOpen(false)} label="settings-hint">
          <div
            className="modal settings-hint-layer"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onClick={(event) => event.stopPropagation()}
          >
            <header className="modal-header settings-hint-header">
              <h2 id={titleId}>{heading}</h2>
              <button
                ref={closeRef}
                type="button"
                className="settings-hint-close"
                onClick={() => setOpen(false)}
              >
                {t('settings.hint.close')}
              </button>
            </header>
            <div className="modal-body settings-hint-body">
              {typeof children === 'string' ? <p>{children}</p> : children}
            </div>
          </div>
        </HostModalBackdrop>
      ) : null}
    </>
  )
}
