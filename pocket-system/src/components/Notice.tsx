import type { ReactNode } from 'react'
import {
  noticeClassName,
  type NoticeLayout,
  type NoticeTone,
} from '../lib/notice'
import { useT } from '../lib/i18n/react'
import { Button } from './Button'

interface Props {
  children: ReactNode
  tone?: NoticeTone
  layout?: NoticeLayout
  /** Opt-in stickiness for long-scrolling transcripts (composer / assistant). */
  sticky?: boolean
  compact?: boolean
  /** Drop the default bottom margin. */
  flush?: boolean
  title?: ReactNode
  onDismiss?: () => void
  dismissLabel?: string
  actions?: ReactNode
  className?: string
}

/**
 * Embedded host notice. Use {@link HostToast} for floating auto-dismiss.
 * `layout="callout"` is the titled “please act” variant.
 */
export function Notice({
  children,
  tone = 'neutral',
  layout = 'inset',
  sticky,
  compact,
  flush,
  title,
  onDismiss,
  dismissLabel,
  actions,
  className = '',
}: Props) {
  const t = useT()
  const structured = Boolean(title || actions || onDismiss)
  const role = tone === 'error' ? 'alert' : 'status'
  const body =
    typeof children === 'string' || typeof children === 'number' ? (
      <p className="notice__body">{children}</p>
    ) : (
      <div className="notice__body">{children}</div>
    )

  const hasActions = Boolean(actions || onDismiss)
  return (
    <div
      className={noticeClassName({
        tone,
        layout,
        sticky,
        compact,
        flush,
        className: [hasActions ? 'notice--has-actions' : '', className]
          .filter(Boolean)
          .join(' '),
      })}
      role={role}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
    >
      {structured ? (
        <>
          <div className="notice__main">
            {title ? <strong className="notice__title">{title}</strong> : null}
            {body}
          </div>
          {actions || onDismiss ? (
            <div className="notice__actions">
              {actions}
              {onDismiss ? (
                <Button variant="ghost" size="sm" onClick={onDismiss}>
                  {dismissLabel ?? t('chrome.common.close')}
                </Button>
              ) : null}
            </div>
          ) : null}
        </>
      ) : (
        children
      )}
    </div>
  )
}
