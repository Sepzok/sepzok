import type { ChatMessage } from '../../types'
import {
  directionChipLabel,
  directionOfferLabel,
  nextStepsWithoutLegacyDirection,
} from '../../lib/createGuide/ideaDirectionSuggestion.ts'
import { getLocale } from '../../lib/i18n/runtime.ts'
import { useT } from '../../lib/i18n/react'
import { useSuggestionBatches } from '../../hooks/useSuggestionBatches.ts'

export function StudioFinishNextStepsRow({
  message,
  busy,
  onPick,
}: {
  message: ChatMessage
  busy: boolean
  onPick: (text: string, directionOffer?: string) => void
}) {
  const t = useT()
  const offer = directionOfferLabel(message)
  const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
  const offerChip = offer ? directionChipLabel(locale, offer) : ''
  const initialSteps = nextStepsWithoutLegacyDirection(message.nextSteps).filter(
    (step) => step !== offerChip,
  )
  const batch = useSuggestionBatches({
    sourceKey: message.id,
    initialSteps,
    replyText: message.content ?? '',
    surface: 'studio',
  })
  const steps = batch.steps
  if (!offerChip && steps.length === 0) return null
  return (
    <div
      className="studio-finish-next-steps"
      onClick={(event) => event.stopPropagation()}
    >
      <div className="studio-finish-next-steps-bar">
        {offerChip ? (
          <button
            key={`direction:${offer}`}
            type="button"
            className="studio-finish-next-step-btn"
            disabled={busy}
            onClick={() => onPick(offerChip, offer)}
          >
            {offerChip}
          </button>
        ) : null}
        {steps.map((step) => (
          <button
            key={step}
            type="button"
            className="studio-finish-next-step-btn"
            disabled={busy}
            onClick={() => onPick(step)}
          >
            {step}
          </button>
        ))}
        {steps.length > 0 ? (
          <span
            className="studio-finish-next-steps-controls"
            data-testid="studio-finish-next-steps-controls"
          >
            {batch.batchCount > 1 ? (
              <>
                <button
                  type="button"
                  className="studio-finish-next-step-ctrl"
                  data-testid="studio-finish-next-steps-prev"
                  aria-label={t('voiceChat.nextSteps.prevBatch')}
                  disabled={busy || batch.refreshing || !batch.canPrev}
                  onClick={batch.prevBatch}
                >
                  ‹
                </button>
                <span
                  className="studio-finish-next-step-page"
                  data-testid="studio-finish-next-steps-page"
                >
                  {batch.batchIndex + 1}/{batch.batchCount}
                </span>
                <button
                  type="button"
                  className="studio-finish-next-step-ctrl"
                  data-testid="studio-finish-next-steps-next"
                  aria-label={t('voiceChat.nextSteps.nextBatch')}
                  disabled={busy || batch.refreshing || !batch.canNext}
                  onClick={batch.nextBatch}
                >
                  ›
                </button>
              </>
            ) : null}
            <button
              type="button"
              className="studio-finish-next-step-ctrl is-refresh"
              data-testid="studio-finish-next-steps-refresh"
              aria-busy={batch.refreshing || undefined}
              disabled={busy || batch.refreshing}
              onClick={batch.refresh}
            >
              {batch.refreshing
                ? t('voiceChat.nextSteps.refreshing')
                : t('voiceChat.nextSteps.refresh')}
            </button>
          </span>
        ) : null}
      </div>
      {batch.error ? (
        <div
          className="studio-finish-next-steps-error"
          role="status"
          data-testid="studio-finish-next-steps-error"
        >
          {t('voiceChat.nextSteps.refreshFailed')}
        </div>
      ) : null}
    </div>
  )
}
