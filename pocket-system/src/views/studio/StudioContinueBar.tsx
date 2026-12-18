import { Button } from '../../components/Button'
import {
  continueHintKey,
  shouldOfferContinueBar,
  type PendingContinue,
} from '../../lib/agent/continueResume'
import { useT } from '../../lib/i18n/react'

export function StudioContinueBar({
  pending,
  onContinue,
  onDismiss,
}: {
  pending?: PendingContinue | null
  onContinue: () => void
  onDismiss: () => void
}) {
  const tr = useT()
  if (pending && !shouldOfferContinueBar(pending.reason)) return null
  const hint = pending
    ? tr(continueHintKey(pending.reason))
    : tr('studio.continue.hint')
  const note = pending?.lastAssistant?.trim()
  return (
    <div className="studio-continue-bar" data-no-panel-drag="">
      <p className="studio-continue-hint">{hint}</p>
      {note ? <p className="studio-continue-hint">{note}</p> : null}
      <div className="host-action-bar">
        <Button size="sm" variant="primary" onClick={onContinue}>
          {tr('studio.continue.action')}
        </Button>
        <Button size="sm" variant="ghost" onClick={onDismiss}>
          {tr('studio.continue.dismiss')}
        </Button>
      </div>
    </div>
  )
}
