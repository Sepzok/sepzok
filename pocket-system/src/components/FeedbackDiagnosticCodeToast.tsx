import { useId, useState } from 'react'
import { useT } from '../lib/i18n/react'
import { Button } from './Button'
import { HostModalBackdrop } from './HostModalBackdrop'
import './feedback-diagnostic-code-dialog.css'

interface Props {
  message: string
  diagnosticCode: string
  onDismiss: () => void
}

export function FeedbackDiagnosticCodeToast({
  message,
  diagnosticCode,
  onDismiss,
}: Props) {
  const t = useT()
  const messageId = useId()
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(diagnosticCode)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  if (!message) return null

  return (
    <HostModalBackdrop onDismiss={onDismiss} label="feedback-diagnostic">
      <div
        className="modal feedback-diagnostic-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={messageId}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-body feedback-diagnostic-dialog-body">
          <p id={messageId} className="feedback-diagnostic-dialog-message">
            {message}
          </p>
          <div className="feedback-diagnostic-dialog-code-block">
            <code className="feedback-diagnostic-dialog-code">{diagnosticCode}</code>
            <Button type="button" variant="default" onClick={() => void copy()}>
              {copied
                ? t('settings.userFeedback.diagnosticCode.copied')
                : t('settings.userFeedback.diagnosticCode.copy')}
            </Button>
          </div>
          <p className="feedback-diagnostic-dialog-hint">
            {t('settings.userFeedback.diagnosticCode.hint')}
          </p>
        </div>
        <div className="modal-actions">
          <div className="modal-actions-end">
            <Button type="button" variant="ghost" onClick={onDismiss}>
              {t('chrome.common.close')}
            </Button>
          </div>
        </div>
      </div>
    </HostModalBackdrop>
  )
}