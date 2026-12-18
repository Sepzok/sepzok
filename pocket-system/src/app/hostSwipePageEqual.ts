import type { AppView } from '../types.ts'
import type { AppRouterProps } from './AppRouter.tsx'

export type HostSwipePageProps = {
  props: AppRouterProps
  view: AppView
  appId?: string | null
  active?: boolean
}

function livePropsEqual(p: AppRouterProps, n: AppRouterProps): boolean {
  if (p.apps !== n.apps) return false
  if (p.recentAppsForBar !== n.recentAppsForBar) return false
  if (p.settings !== n.settings) return false
  if (p.librarySurface !== n.librarySurface) return false
  if (p.libraryPane !== n.libraryPane) return false
  if (p.libraryDetailAppId !== n.libraryDetailAppId) return false
  if (p.libraryPermissionAppId !== n.libraryPermissionAppId) return false
  if (p.bootMessage !== n.bootMessage) return false
  if (p.bootError !== n.bootError) return false
  if (p.pendingCreateId !== n.pendingCreateId) return false
  if (p.pendingDraftApp !== n.pendingDraftApp) return false
  if (p.appPresentation !== n.appPresentation) return false
  if (p.runReloadToken !== n.runReloadToken) return false
  return true
}

/**
 * Parked pages skip App-root churn entirely. Catalog updates apply on the
 * next active flip (unpark), when props are read fresh.
 */
export function hostSwipePagePropsEqual(
  prev: HostSwipePageProps,
  next: HostSwipePageProps,
): boolean {
  if (Boolean(prev.active) !== Boolean(next.active)) return false
  if (!next.active) {
    return prev.view === next.view
  }
  if (prev.view !== next.view) return false
  if ((prev.appId ?? null) !== (next.appId ?? null)) return false
  const p = prev.props
  const n = next.props
  if (!livePropsEqual(p, n)) return false
  if ((p.activeId ?? null) !== (n.activeId ?? null) && next.view === 'run') {
    return false
  }
  return true
}
