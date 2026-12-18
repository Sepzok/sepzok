import { AppIconBadge, DEFAULT_APP_PLACEHOLDER_ICON } from '../components/AppIconBadge'
import { useT } from '../lib/i18n/react'
import type { AppIcon } from '../types'
import type { DesktopSlot } from './desktopSlots.ts'

export type DesktopRunAppMeta = {
  name: string
  icon?: AppIcon | null
}

export type DesktopRunRailProps = {
  slots: DesktopSlot[]
  /** Slot id currently focused on the phone grid; empty when shell is showing. */
  focusId: string
  /** Host catalog lookup for title + icon; missing → id as label. */
  resolveRunApp?: (appId: string) => DesktopRunAppMeta | null
  onActivate: (slotId: string, appId: string) => void
}

function runSlotsOnly(slots: DesktopSlot[]): Array<DesktopSlot & { view: { kind: 'run'; appId: string } }> {
  return slots.filter(
    (s): s is DesktopSlot & { view: { kind: 'run'; appId: string } } =>
      s.view.kind === 'run',
  )
}

export function DesktopRunRail({
  slots,
  focusId,
  resolveRunApp,
  onActivate,
}: DesktopRunRailProps) {
  const t = useT()
  const runs = runSlotsOnly(slots)
  if (runs.length === 0) return null

  return (
    <nav
      className="mac-desktop-run-rail launcher-dock"
      aria-label={t('chrome.desktop.runningApps')}
      data-testid="mac-desktop-run-rail"
    >
      {runs.map((slot) => {
        const appId = slot.view.appId
        const meta = resolveRunApp?.(appId) ?? null
        const label = (meta?.name && meta.name.trim()) || appId
        const icon = meta?.icon ?? DEFAULT_APP_PLACEHOLDER_ICON
        const focused = slot.id === focusId
        return (
          <button
            key={slot.id}
            type="button"
            className={`launcher-dock-slot mac-desktop-run-rail-slot${
              focused ? ' is-focused' : ''
            }`}
            data-testid={`mac-desktop-run-rail-${appId}`}
            data-app-id={appId}
            aria-label={label}
            aria-current={focused ? 'true' : undefined}
            onClick={() => onActivate(slot.id, appId)}
          >
            <span className="launcher-dock-icon-wrap">
              <AppIconBadge
                icon={icon}
                name={label}
                size={36}
                label={label}
                glass
                forceGlass
              />
            </span>
            <span className="launcher-dock-label">{label}</span>
          </button>
        )
      })}
    </nav>
  )
}
