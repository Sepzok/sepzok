import { useRef, type ReactNode } from 'react'
import { studioAgentWaitLiveText } from '../../lib/agent/llmLivePreview.ts'
import { planItemLiveDisplayText } from '../../lib/studio/planItemLive.ts'
import { speakAssistantDisplay } from '../../lib/chat/userSpeakDisplay.ts'
import { useT } from '../../lib/i18n/react'
import { ProcessLiveLine } from './StudioImProcessLive.tsx'
import { useStudioLlmLive } from './useStudioLlmLive.ts'
import {
  latestAssistantMarqueeSource,
  technicalLogMarqueeText,
  type ProcessTechnicalLogMessage,
} from './processTechnicalLog.ts'

export function StudioProcessTechnicalLog({
  busy,
  messages,
  children,
}: {
  busy: boolean
  messages: readonly ProcessTechnicalLogMessage[]
  children?: ReactNode
}) {
  const tr = useT()
  const { liveLine, liveKind } = useStudioLlmLive()
  const waitText = studioAgentWaitLiveText(tr)
  const stickyLast = useRef('')
  const fresh = planItemLiveDisplayText(liveLine, liveKind, waitText)
  if (fresh) stickyLast.current = fresh

  const source = latestAssistantMarqueeSource(messages)
  let idleLine = ''
  if (source) {
    idleLine = speakAssistantDisplay('assistant', source, tr)
  }
  const emptyLine = tr('studio.createIm.processEmpty')
  const text = technicalLogMarqueeText({
    busy,
    liveLine,
    liveKind,
    waitText,
    stickyLast: stickyLast.current,
    idleLine,
    emptyLine,
  })

  return (
    <details
      className="studio-create-process-technical"
      data-testid="create-process-technical"
    >
      {children ? (
        <div className="studio-create-process-technical-body">{children}</div>
      ) : null}
      <summary className="studio-create-process-technical-summary">
        <ProcessLiveLine text={text} pending={busy} />
        <span className="studio-create-process-technical-label">
          <span className="is-closed">{tr('studio.createIm.expandMessage')}</span>
          <span className="is-open">{tr('studio.createIm.collapseMessage')}</span>
        </span>
      </summary>
    </details>
  )
}
