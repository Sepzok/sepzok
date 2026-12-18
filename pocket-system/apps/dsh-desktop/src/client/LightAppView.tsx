import { useMemo } from 'react'
import { PhoneNavBar } from './PhoneNavBar.tsx'
import { SpaceHomeShell } from './SpaceHomeShell.tsx'

export type LightAppSessionRow = {
  id: string
  displayTitle?: string
  title?: string
  projectPath?: string
}

export type LightAppViewProps = {
  rows: readonly LightAppSessionRow[]
  narrow: boolean
  viewLocal: Record<string, unknown>
  setViewLocal: (patch: Record<string, unknown>) => void
  emptyHint?: string
  selectionProjectId?: string | null
  switchView?: (viewId: string) => void
  openSession?: (sessionId: string) => void
  openDetail?: (target: {
    surface: string
    projectId?: string
    actionId?: string
    sessionId?: string
  }) => void
}

/**
 * Phone shell: space rail home (grid / list) inside the phone frame.
 */
export function LightAppView({
  rows,
  selectionProjectId,
  switchView,
  openSession,
  openDetail,
}: LightAppViewProps) {
  const spaceId = useMemo(
    () => String(selectionProjectId || '').trim() || null,
    [selectionProjectId],
  )

  return (
    <div
      className="sepzok-dsh-split"
      data-testid="sepzok-dsh-phone-home"
      data-view="sepzok-phone"
    >
      <div className="sepzok-dsh-split-list-pane">
        <div className="sepzok-dsh-phone-stack">
          <div className="sepzok-dsh-phone-frame" data-testid="sepzok-dsh-phone-frame">
            <div className="sepzok-dsh-phone-screen">
              <SpaceHomeShell
                shell="phone"
                selectionProjectId={spaceId}
                switchView={switchView}
                openSession={openSession}
                openDetail={openDetail}
                rows={rows}
              />
            </div>
          </div>
          <PhoneNavBar />
        </div>
      </div>
    </div>
  )
}
