import type { ReactNode } from 'react'
import { useT } from '../../lib/i18n/react'
import { formatTokenSpeed } from '../../lib/llm/tokenSpeed.ts'
import {
  formatElapsedClock,
  softProgressPercent,
} from '../../lib/studioWaitProgress'
import type { HudPlainState } from '../../lib/studioHudPlain'

export function StudioCompactHud({
  busy,
  softProgress,
  waitElapsedMs,
  liveTokPerSec = null,
  waitEtaLabel,
  hudPlainState,
  hudMainLine,
  hudCompanionLine,
  keepAliveActive,
  bgTipVisible,
  continueBar,
  onDismissBgTip,
  dense = false,
  children,
}: {
  busy: boolean
  awaitingUser: boolean
  softProgress: number
  waitElapsedMs: number
  liveTokPerSec?: number | null
  waitEtaLabel: string
  hudPlainState: HudPlainState
  hudMainLine: string
  hudCompanionLine: string
  keepAliveActive: boolean
  bgTipVisible: boolean
  continueBar: ReactNode
  onDismissBgTip: () => void
  dense?: boolean
  children?: ReactNode
}) {
  const tr = useT()
  const liveSpeed = formatTokenSpeed(liveTokPerSec)
  const keepForegroundKey = keepAliveActive
    ? 'studio.hud.wait.keepForegroundShell'
    : 'studio.hud.wait.keepForeground'

  return (
    <div
      className={`studio-modify-panel-compact-body${dense ? ' is-dense' : ''}`}
    >
      {busy ? (
        <div
          className="studio-modify-panel-foreground-notice"
          role="status"
          data-testid="studio-hud-keep-foreground"
          aria-live="polite"
        >
          <img
            className="studio-modify-panel-foreground-mark"
            src="/favicon.svg"
            width={22}
            height={22}
            alt=""
          />
          <span className="studio-modify-panel-foreground-text">
            {tr(keepForegroundKey)}
          </span>
        </div>
      ) : null}
      {busy ? (
        <div className="studio-modify-panel-progress">
          <div
            className="studio-modify-panel-progress-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={softProgressPercent(softProgress)}
            aria-label={hudMainLine}
          >
            <div
              className="studio-modify-panel-progress-fill"
              style={{ width: `${softProgressPercent(softProgress)}%` }}
            />
          </div>
          <div className="studio-modify-panel-progress-meta">
            <span>
              {tr('studio.hud.wait.elapsed', {
                time: formatElapsedClock(waitElapsedMs),
              })}
            </span>
            {liveSpeed ? <span>{liveSpeed}</span> : null}
            {waitEtaLabel ? <span>{waitEtaLabel}</span> : null}
          </div>
        </div>
      ) : null}
      <div
        className={`studio-modify-panel-status${
          hudPlainState === 'idle' ? ' is-idle' : ''
        }${!hudMainLine && !busy ? ' is-content-only' : ''}`}
      >
        {hudMainLine || busy ? (
          <div className="studio-modify-panel-primary">
            {busy ? (
              <span className="studio-modify-panel-activity" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            ) : null}
            {hudMainLine ? (
              <span className="studio-modify-panel-mainline">{hudMainLine}</span>
            ) : null}
          </div>
        ) : null}
        {busy && hudCompanionLine ? (
          <div className="studio-modify-panel-companion">{hudCompanionLine}</div>
        ) : null}
        {continueBar}
      </div>
      {!dense && busy && bgTipVisible ? (
        <div
          className="studio-modify-panel-bg-tip"
          role="status"
          data-no-panel-drag=""
        >
          <span>{tr('studio.hud.wait.backgroundTip')}</span>
          <button type="button" onClick={onDismissBgTip}>
            {tr('studio.hud.wait.backgroundTipDismiss')}
          </button>
        </div>
      ) : null}
      {children}
    </div>
  )
}
