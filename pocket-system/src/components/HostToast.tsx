import { useEffect, useRef } from 'react'
import {
  HOST_TOAST_AUTO_DISMISS_MS,
  HOST_TOAST_CLASS,
  HOST_TOAST_ERROR_AUTO_DISMISS_MS,
  HOST_TOAST_ERROR_CLASS,
  HOST_TOAST_OVER_APP_CLASS,
  type HostToastTone,
} from '../lib/hostToast'

interface Props {
  message: string
  onDismiss: () => void
  /** Default ok (neutral ink). Use error for failure feedback. */
  tone?: HostToastTone
  /** Paint above Studio / run chrome so the reminder stays visible. */
  overApp?: boolean
}

/**
 * Fixed-layer toast. Does not occupy document flow (unlike `Notice`).
 * Auto-dismisses after {@link HOST_TOAST_AUTO_DISMISS_MS}.
 */
export function HostToast({
  message,
  onDismiss,
  tone = 'ok',
  overApp = false,
}: Props) {
  const onDismissRef = useRef(onDismiss)
  onDismissRef.current = onDismiss

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(
      () => onDismissRef.current(),
      tone === 'error'
        ? HOST_TOAST_ERROR_AUTO_DISMISS_MS
        : HOST_TOAST_AUTO_DISMISS_MS,
    )
    return () => window.clearTimeout(timer)
  }, [message, tone])

  if (!message) return null

  const className = [
    HOST_TOAST_CLASS,
    tone === 'error' ? HOST_TOAST_ERROR_CLASS : '',
    overApp ? HOST_TOAST_OVER_APP_CLASS : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div
      className={className}
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
    >
      {message}
    </div>
  )
}
