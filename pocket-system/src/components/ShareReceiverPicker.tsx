import { useT } from '../lib/i18n/react'
import type { ShareCandidate } from '../lib/shareTarget'
import { Button } from './Button'
import { HostModalBackdrop } from './HostModalBackdrop'

interface Props {
  candidates: ShareCandidate[]
  onSelect: (candidate: ShareCandidate) => void
  onCancel: () => void
}

export function ShareReceiverPicker({ candidates, onSelect, onCancel }: Props) {
  const t = useT()
  return (
    <HostModalBackdrop onDismiss={onCancel} label="share-receiver">
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('prompts.shareReceiver.ariaLabel')}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-header">
          <h2>{t('prompts.shareReceiver.title')}</h2>
        </header>
        <div className="modal-body">
        <p style={{ marginTop: 0, opacity: 0.75, lineHeight: 1.45 }}>
          {t('prompts.shareReceiver.body')}
        </p>
        <div className="share-receiver-list" role="list">
          {candidates.map((c) => {
            const key = c.kind === 'hostCompose' ? 'hostCompose' : c.appId
            return (
              <button
                key={key}
                type="button"
                className="share-receiver-item"
                role="listitem"
                onClick={() => onSelect(c)}
              >
                {c.label}
              </button>
            )
          })}
        </div>
        </div>
        <div className="modal-actions">
          <Button variant="ghost" onClick={onCancel}>
            {t('prompts.shareReceiver.cancel')}
          </Button>
        </div>
      </div>
    </HostModalBackdrop>
  )
}
