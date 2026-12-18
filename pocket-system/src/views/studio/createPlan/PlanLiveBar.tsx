import { useRef } from 'react'
import { studioAgentWaitLiveText } from '../../../lib/agent/llmLivePreview.ts'
import {
  planItemLiveBarText,
  planItemLiveDisplayText,
} from '../../../lib/studio/planItemLive.ts'
import { useT } from '../../../lib/i18n/react'
import { Button } from '../../../components/Button'
import { ProcessLiveLine } from '../StudioImProcessLive.tsx'
import { useStudioLlmLive } from '../useStudioLlmLive.ts'

export function PlanLiveBar({
  onStop,
  onOpenChat,
}: {
  onStop: () => void
  onOpenChat: () => void
}) {
  const tr = useT()
  const { liveLine, liveKind } = useStudioLlmLive()
  const waitText = studioAgentWaitLiveText(tr)
  const stickyLast = useRef('')
  const fresh = planItemLiveDisplayText(liveLine, liveKind, waitText)
  if (fresh) stickyLast.current = fresh
  const text = planItemLiveBarText(
    liveLine,
    liveKind,
    waitText,
    stickyLast.current,
  )

  return (
    <div
      className="studio-create-plan-live-bar"
      data-testid="create-plan-live-bar"
    >
      <button
        type="button"
        className="studio-create-plan-live-bar-open"
        data-testid="create-plan-live-open"
        aria-label={tr('studio.chat.open')}
        onClick={onOpenChat}
      >
        <ProcessLiveLine text={text} />
      </button>
      <div className="studio-create-foot-stop studio-create-plan-live-bar-stop">
        <Button
          variant="danger"
          size="sm"
          data-testid="create-foot-stop"
          onClick={(event) => {
            event.stopPropagation()
            onStop()
          }}
        >
          {tr('studio.menu.stop')}
        </Button>
      </div>
    </div>
  )
}