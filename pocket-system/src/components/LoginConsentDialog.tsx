import { useId } from 'react'
import { useT } from '../lib/i18n/react'
import type { LegalDocId } from '../lib/legal/docs.ts'
import { Button } from './Button'
import { HostModalBackdrop } from './HostModalBackdrop'
import { LegalDocLinks } from './LegalConsentRow'

type Props = {
  open: boolean
  onAgree: () => void
  onCancel: () => void
  onOpenDoc: (id: LegalDocId) => void
}

/** Bottom sheet confirm. HostModalBackdrop supplies focus trap, Esc, and back. */
export function LoginConsentDialog({ open, onAgree, onCancel, onOpenDoc }: Props) {
  const t = useT()
  const titleId = useId()
  const bodyId = useId()
  if (!open) return null
  return (
    <HostModalBackdrop onDismiss={onCancel} label="login-consent" layer="login-consent">
      <div
        className="login-consent-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        data-testid="login-consent-dialog"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId} className="login-consent-title">
          {t('settings.online.legal.signInConfirmTitle')}
        </h2>
        <div className="login-consent-body">
          <p id={bodyId} className="login-consent-lead">
            {t('settings.online.legal.signInConfirmBody')}
          </p>
          <p className="login-consent-docs">
            <LegalDocLinks onOpenDoc={onOpenDoc} />
          </p>
        </div>
        <div className="login-consent-actions">
          <Button variant="ghost" onClick={onCancel} data-testid="login-consent-cancel">
            {t('prompts.modal.cancel')}
          </Button>
          <Button variant="primary" onClick={onAgree} data-testid="login-consent-agree">
            {t('settings.online.legal.signInConfirmAgree')}
          </Button>
        </div>
      </div>
    </HostModalBackdrop>
  )
}
