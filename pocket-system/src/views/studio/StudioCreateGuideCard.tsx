import { Button } from '../../components/Button'
import { useT } from '../../lib/i18n/react'
import type { StudioCreateGuideCardProps } from './studioModifyTypes'

export function StudioCreateGuideCard({
  busy,
  draft,
  draftImageCount,
  modifyCardRef,
  onSend,
  onCreateGuideModifyNext,
  onCreateGuideSkip,
}: StudioCreateGuideCardProps) {
  const tr = useT()
  return (
    <div ref={modifyCardRef} className="create-guide-modify-card" role="region">
      <strong>{tr('chrome.createGuide.modify.title')}</strong>
      <p>{tr('chrome.createGuide.modify.body')}</p>
      <p>{tr('chrome.firstRun.bound')}</p>
      <div className="create-guide-modify-actions">
        <Button
          variant="primary"
          size="sm"
          disabled={busy || (!draft.trim() && !draftImageCount)}
          onClick={onSend}
        >
          {tr('chrome.createGuide.modify.send')}
        </Button>
        {onCreateGuideModifyNext ? (
          <Button variant="ghost" size="sm" onClick={onCreateGuideModifyNext}>
            {tr('chrome.createGuide.modify.nextTour')}
          </Button>
        ) : null}
        {onCreateGuideSkip ? (
          <Button variant="ghost" size="sm" onClick={onCreateGuideSkip}>
            {tr('chrome.createGuide.skip')}
          </Button>
        ) : null}
      </div>
    </div>
  )
}
