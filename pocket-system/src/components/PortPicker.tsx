import { useT } from '../lib/i18n/react'
import type { PortCandidate } from '../lib/scene/types'
import { Button } from './Button'
import { HostModalBackdrop } from './HostModalBackdrop'

interface Props {
  candidates: PortCandidate[]
  onSelect: (candidate: PortCandidate) => void
  onCancel: () => void
}

export function PortPicker({ candidates, onSelect, onCancel }: Props) {
  const t = useT()
  return (
    <HostModalBackdrop onDismiss={onCancel} label="port-picker">
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('prompts.portPicker.ariaLabel')}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="modal-header">
          <h2>{t('prompts.portPicker.title')}</h2>
        </header>
        <div className="modal-body">
        <p style={{ marginTop: 0, opacity: 0.75, lineHeight: 1.45 }}>
          {t('prompts.portPicker.body')}
        </p>
        <div className="share-receiver-list" role="list">
          {candidates.map((c) => (
            <button
              key={`${c.appId}:${c.portId}`}
              type="button"
              className="share-receiver-item"
              role="listitem"
              onClick={() => onSelect(c)}
            >
              {c.label}
            </button>
          ))}
        </div>
        </div>
        <div className="modal-actions">
          <Button variant="ghost" onClick={onCancel}>
            {t('prompts.portPicker.cancel')}
          </Button>
        </div>
      </div>
    </HostModalBackdrop>
  )
}
