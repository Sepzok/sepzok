import type { AppIcon } from '../../types.ts'
import { t } from '../i18n/runtime.ts'

export type LauncherDockSlotId =
  | 'home'
  | 'project'
  | 'manage'
  | 'dictation'
  | 'discover'
  | 'settings'
  | 'devices'

export type LauncherDockSlot = {
  id: LauncherDockSlotId
  labelKey: string
  icon: AppIcon
  guideTarget: string
  /** Stable e2e / perf hook; skins cannot replace these product slots. */
  shellTab: string
}

/**
 * Desktop-only leading slot (Mac / pocket-desktop-grid). Not in the phone dock.
 */
export const DESKTOP_HOME_DOCK_SLOT: LauncherDockSlot = {
  id: 'home',
  labelKey: 'chrome.tab.home',
  icon: { kind: 'catalog', id: 'home', background: '#1d3a2d', color: '#0f172a' },
  guideTarget: 'desktop-home-tab',
  shellTab: 'home',
}

/**
 * Home-only trailing seat (device switcher). Not in the fixed product dock;
 * LauncherDock appends when InUseHome publishes the menu.
 */
export const LAUNCHER_DOCK_DEVICES_SLOT: LauncherDockSlot = {
  id: 'devices',
  labelKey: 'chrome.home.deviceMenu',
  icon: {
    kind: 'catalog',
    id: 'smartphone',
    background: '#0ea5e9',
    color: '#0f172a',
  },
  guideTarget: 'dock-devices',
  shellTab: 'devices',
}

/**
 * Product-fixed launcher dock. Skins cannot replace these slots.
 * Always glass (`forceGlass`): tinted plates from each slot's background.
 * Settings icon-background toggle only affects the home grid.
 */
/** Product dock: 项目 · 长按说话 · 管理 · 发现 · 设置（无 create；创作走包包/空态等入口）. */
export const LAUNCHER_DOCK_SLOTS: readonly LauncherDockSlot[] = [
  {
    id: 'project',
    labelKey: 'chrome.dock.project',
    icon: {
      kind: 'catalog',
      id: 'folder',
      background: '#0f766e',
      color: '#0f172a',
    },
    guideTarget: 'dock-project',
    shellTab: 'project',
  },
  {
    id: 'dictation',
    labelKey: 'chrome.dock.holdToTalk',
    icon: { kind: 'catalog', id: 'mic', background: '#334155', color: '#0f172a' },
    guideTarget: 'dock-dictation',
    shellTab: 'dictation',
  },
  {
    id: 'manage',
    labelKey: 'chrome.tab.library',
    icon: { kind: 'catalog', id: 'chat', background: '#0ea5e9', color: '#0f172a' },
    guideTarget: 'library-tab',
    shellTab: 'library',
  },
  {
    id: 'discover',
    labelKey: 'chrome.tab.discover',
    icon: { kind: 'catalog', id: 'compass', background: '#7c3aed', color: '#0f172a' },
    guideTarget: 'discover-tab',
    shellTab: 'discover',
  },
  {
    id: 'settings',
    labelKey: 'chrome.tab.settings',
    icon: {
      kind: 'catalog',
      id: 'settings',
      background: '#475569',
      color: '#0f172a',
    },
    guideTarget: 'settings-tab',
    shellTab: 'settings',
  },
] as const

export function launcherDockSlotLabel(slot: LauncherDockSlot): string {
  return t(slot.labelKey)
}

export function dictationDockSlot(): LauncherDockSlot {
  const slot = LAUNCHER_DOCK_SLOTS.find((row) => row.id === 'dictation')
  if (!slot) throw new Error('dictation dock slot missing')
  return slot
}
