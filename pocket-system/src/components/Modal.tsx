import { type ReactNode } from 'react'
import { useT } from '../lib/i18n/react'
import { Button } from './Button'
import { HostModalBackdrop } from './HostModalBackdrop'

interface Props {
  title: string
  children: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  busy?: boolean
  /**
   * When true (default), cancel is disabled while busy.
   * Set false to allow cancel during in-progress work (e.g. download).
   */
  lockCancelWhileBusy?: boolean
  /** When false, only the confirm button is shown (e.g. read-only detail). */
  showCancel?: boolean
  /** Optional control(s) on the left of the footer (e.g. “Settings”). */
  footerStart?: ReactNode
  /** Extra footer buttons after cancel / before confirm. */
  actions?: ReactNode
  /** Extra class on the dialog panel (e.g. multi-action layouts). */
  className?: string
  /** Extra class on the dialog body. */
  bodyClassName?: string
  confirmDisabled?: boolean
  /** Stable hook for product e2e (confirm control). */
  confirmTestId?: string
  /** Backdrop layer for dialogs that must sit above another blocking layer. */
  layer?: string
  onConfirm?: () => void
  onCancel: () => void
}

export function Modal({
  title,
  children,
  confirmLabel,
  cancelLabel,
  danger,
  busy,
  lockCancelWhileBusy = true,
  showCancel = true,
  footerStart,
  actions,
  className,
  bodyClassName,
  confirmDisabled,
  confirmTestId,
  layer,
  onConfirm,
  onCancel,
}: Props) {
  const t = useT()
  const resolvedConfirm = confirmLabel ?? t('prompts.modal.confirm')
  const resolvedCancel = cancelLabel ?? t('prompts.modal.cancel')
  const hasStart = footerStart != null
  const panelClass = className ? `modal ${className}` : 'modal'

  const backdropLayer = layer ?? (className?.split(/\s+/).includes('studio-im-process-modal')
    ? 'studio-im-process'
    : className?.split(/\s+/).includes('studio-chat-detail-modal')
      ? 'studio-chat-detail'
      : undefined)

  return (
    <HostModalBackdrop onDismiss={onCancel} label="modal" layer={backdropLayer}>
      <div
        className={panelClass}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-header">
          <h2>{title}</h2>
        </header>
        <div className={bodyClassName ? `modal-body ${bodyClassName}` : 'modal-body'}>{children}</div>
        {hasStart || showCancel || actions != null || onConfirm ? (
          <div className={`modal-actions${hasStart ? ' has-start' : ''}`}>
            {hasStart ? (
              <div className="modal-actions-start">{footerStart}</div>
            ) : null}
            <div className="modal-actions-end">
              {showCancel ? (
                <Button
                  variant="ghost"
                  onClick={onCancel}
                  disabled={busy === true && lockCancelWhileBusy}
                >
                  {resolvedCancel}
                </Button>
              ) : null}
              {actions}
              {onConfirm ? (
                <Button
                  variant={danger ? 'danger' : 'primary'}
                  onClick={onConfirm}
                  loading={busy}
                  disabled={confirmDisabled}
                  data-testid={confirmTestId}
                >
                  {resolvedConfirm}
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </HostModalBackdrop>
  )
}
