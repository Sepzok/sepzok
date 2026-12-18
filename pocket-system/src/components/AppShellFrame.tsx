import type { ReactNode } from 'react'
import type { HostStatusBarFillMode } from '../lib/hostStatusBarFill.ts'

export function AppShellFrame({
  immersive,
  settingsImmersed,
  settingsSurface,
  statusBarFill,
  showBottomNavBase,
  nav,
  children,
}: {
  immersive: boolean
  settingsImmersed: boolean
  /** Settings root and subpages share one sheet color. */
  settingsSurface: boolean
  statusBarFill: HostStatusBarFillMode
  showBottomNavBase: boolean
  nav: ReactNode
  children: ReactNode
}) {
  const showNav = showBottomNavBase

  return (
    <div
      className={[
        'app-shell',
        immersive ? 'app-shell-immersive' : '',
        settingsSurface ? 'settings-surface' : '',
        settingsImmersed ? 'settings-immersive' : '',
        showNav ? 'has-bottom-nav' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-status-bar-fill={statusBarFill}
    >
      {children}
      {nav ? (
        <div
          className={`bottom-tab-bar-slot${showNav ? ' is-enter' : ' is-leave'}`}
          hidden={!showNav}
          inert={!showNav ? true : undefined}
        >
          {nav}
        </div>
      ) : null}
    </div>
  )
}
