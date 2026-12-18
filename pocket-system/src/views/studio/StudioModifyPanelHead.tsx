import { PageBackButton } from '../../components/PageBackButton'
import { useT } from '../../lib/i18n/react'
import { formatTokenSpeed } from '../../lib/llm/tokenSpeed.ts'

export function StudioModifyPanelHead({
  busy,
  liveTokPerSec = null,
  onShrink,
  onStow,
  onLeaveStudio,
}: {
  busy: boolean
  liveTokPerSec?: number | null
  onShrink: () => void
  onStow: () => void
  onLeaveStudio?: () => void
}) {
  const tr = useT()
  const liveSpeed = formatTokenSpeed(liveTokPerSec)
  return (
    <div
      className={`studio-dock-sheet-head${onLeaveStudio ? ' has-leave' : ''}`}
    >
      {onLeaveStudio ? (
        <PageBackButton
          label={tr('studio.nav.back')}
          onClick={onLeaveStudio}
        />
      ) : null}
      <button
        type="button"
        className="studio-dock-grabber"
        aria-label={tr('studio.aria.collapseChat')}
        onClick={onShrink}
      >
        <span className="studio-dock-grabber-handle" aria-hidden="true" />
        {busy ? (
          <span className="studio-chat-busy" role="status">
            <span className="studio-tab-dot" aria-hidden="true" />
            {tr('studio.chat.generating')}
            {liveSpeed ? ` · ${liveSpeed}` : ''}
          </span>
        ) : null}
      </button>
      <button
        type="button"
        className="studio-dock-close"
        aria-label={tr('studio.aria.closeChat')}
        onClick={onStow}
      >
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        >
          <path d="M7 7l10 10M17 7 7 17" />
        </svg>
      </button>
    </div>
  )
}
