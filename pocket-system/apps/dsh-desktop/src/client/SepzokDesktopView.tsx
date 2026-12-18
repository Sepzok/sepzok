import { SpaceHomeShell } from './SpaceHomeShell.tsx'

export type SepzokDesktopViewProps = {
  selectionProjectId?: string | null
  switchView?: (viewId: string) => void
  openSession?: (sessionId: string) => void
  openDetail?: (target: {
    surface: string
    projectId?: string
    actionId?: string
    sessionId?: string
  }) => void
  rows?: ReadonlyArray<{ id: string; displayTitle?: string; title?: string }>
}

/**
 * Desktop shell: same space rail home as phone (grid / list), immersive chrome.
 */
export function SepzokDesktopView({
  selectionProjectId,
  switchView,
  openSession,
  openDetail,
  rows,
}: SepzokDesktopViewProps) {
  return (
    <div
      className="sepzok-dsh-desktop-home"
      data-testid="sepzok-dsh-desktop-home"
      data-view="sepzok-desktop"
      style={{ height: '100%', minHeight: 0, display: 'flex', flexDirection: 'column' }}
    >
      <SpaceHomeShell
        shell="desktop"
        selectionProjectId={selectionProjectId}
        switchView={switchView}
        openSession={openSession}
        openDetail={openDetail}
        rows={rows}
      />
    </div>
  )
}
