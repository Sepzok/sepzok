/**
 * Host bottom-tab navigation declared by skins (optional).
 * Missing nav → DEFAULT_SHELL_TABS.
 *
 * Default tab labels resolve via i18n at display time (see resolveShellTabLabel).
 * Custom skin/user labels are kept as provided and not re-translated.
 */

import { t } from './i18n/runtime.ts'

export type ShellHostTabType =
  | 'home'
  | 'library'
  | 'discover'
  | 'settings'
  | 'studio'

export type ShellTab =
  | {
      type: ShellHostTabType
      label?: string
      iconKey?: string
    }
  | {
      type: 'app'
      appId: string
      label?: string
      iconKey?: string
    }

export interface ShellNavConfig {
  tabs: ShellTab[]
}

export const DEFAULT_SHELL_TABS: readonly ShellTab[] = [
  { type: 'library', iconKey: 'apps' },
  { type: 'discover', iconKey: 'discover' },
  { type: 'settings', iconKey: 'settings' },
] as const

const REQUIRED_HOST_TAB_TYPES: readonly ShellHostTabType[] = [
  'library',
  'discover',
  'settings',
]

const HOST_TAB_TYPES = new Set<string>([
  'home',
  'library',
  'discover',
  'settings',
  'studio',
])

const DEFAULT_LABEL_KEYS: Record<string, string> = {
  home: 'chrome.tab.home',
  library: 'chrome.tab.library',
  discover: 'chrome.tab.discover',
  settings: 'chrome.tab.settings',
  studio: 'chrome.tab.studio',
  'app:today-workbench': 'chrome.tab.workbench',
}

/** Resolve default (non-custom) label for a tab key via i18n. */
export function defaultShellTabLabel(tab: ShellTab): string {
  const key = tabKey(tab)
  const msgKey = DEFAULT_LABEL_KEYS[key]
  if (msgKey) return t(msgKey)
  return tab.type === 'app' ? tab.appId : tab.type
}

const DEFAULT_ICONS: Record<string, string> = {
  home: 'home',
  library: 'apps',
  discover: 'discover',
  settings: 'settings',
  studio: 'studio',
  'app:today-workbench': 'workbench',
}

/** Layouts cannot drop 管理 / 发现 / 设置 host apps. Home is the launcher, not a tab. */
export function ensureRequiredHostTabs(tabs: ShellTab[]): ShellTab[] {
  const have = new Set(
    tabs.filter((t) => t.type !== 'app').map((t) => t.type),
  )
  const out = tabs.map((t) => ({ ...t }))
  for (const type of REQUIRED_HOST_TAB_TYPES) {
    if (!have.has(type)) {
      out.push({ type, iconKey: DEFAULT_ICONS[type] })
    }
  }
  return out
}

function tabKey(tab: ShellTab): string {
  return tab.type === 'app' ? `app:${tab.appId}` : tab.type
}

/** Validate and normalize a nav.tabs array. Throws on invalid input. */
export function validateShellTabs(raw: unknown): ShellTab[] {
  if (!Array.isArray(raw)) {
    throw new Error(t('errors.shellNav.tabsMustBeArray'))
  }
  if (raw.length < 1) {
    throw new Error(t('errors.shellNav.tabsMinOne'))
  }
  if (raw.length > 6) {
    throw new Error(t('errors.shellNav.tabsMaxSix'))
  }

  const seen = new Set<string>()
  const out: ShellTab[] = []

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i]
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(t('errors.shellNav.tabMustBeObject', { index: i }))
    }
    const rec = item as Record<string, unknown>
    const type = rec.type
    if (typeof type !== 'string') {
      throw new Error(t('errors.shellNav.tabTypeInvalid', { index: i }))
    }

    const label =
      typeof rec.label === 'string' && rec.label.trim()
        ? rec.label.trim()
        : undefined
    const iconKey =
      typeof rec.iconKey === 'string' && rec.iconKey.trim()
        ? rec.iconKey.trim()
        : undefined

    if (type === 'app') {
      const appId = typeof rec.appId === 'string' ? rec.appId.trim() : ''
      if (!appId) {
        throw new Error(t('errors.shellNav.appTabNeedsAppId', { index: i }))
      }
      const key = `app:${appId}`
      if (seen.has(key)) {
        throw new Error(t('errors.shellNav.duplicateTabKey', { key }))
      }
      seen.add(key)
      out.push({ type: 'app', appId, label, iconKey })
      continue
    }

    if (!HOST_TAB_TYPES.has(type)) {
      throw new Error(
        t('errors.shellNav.unknownTabType', { index: i, type }),
      )
    }
    if (seen.has(type)) {
      throw new Error(t('errors.shellNav.duplicateTabType', { type }))
    }
    seen.add(type)
    out.push({ type: type as ShellHostTabType, label, iconKey })
  }

  return out
}

export function validateShellNav(raw: unknown): ShellNavConfig | undefined {
  if (raw === undefined || raw === null) return undefined
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(t('errors.shellNav.navMustBeObject'))
  }
  const tabs = validateShellTabs((raw as { tabs?: unknown }).tabs)
  return { tabs }
}

/** Resolve tabs for a skin meta / record; missing → defaults. */
export function resolveShellTabs(
  nav?: ShellNavConfig | { tabs?: ShellTab[] } | null,
): ShellTab[] {
  if (!nav?.tabs?.length) {
    return DEFAULT_SHELL_TABS.map((t) => ({ ...t }))
  }
  return ensureRequiredHostTabs(validateShellTabs(nav.tabs))
}

export function normalizeShellTab(tab: ShellTab): Required<
  Pick<ShellTab, 'label' | 'iconKey'>
> &
  ShellTab {
  const key = tabKey(tab)
  const label =
    (tab.label && tab.label.trim()) || defaultShellTabLabel(tab)
  const iconKey =
    (tab.iconKey && tab.iconKey.trim()) ||
    DEFAULT_ICONS[key] ||
    tab.type
  if (tab.type === 'app') {
    return { type: 'app', appId: tab.appId, label, iconKey }
  }
  return { type: tab.type, label, iconKey }
}

export function shellTabsSame(a: readonly ShellTab[], b: readonly ShellTab[]): boolean {
  return (
    a.length === b.length &&
    a.every((tab, i) => shellTabId(tab) === shellTabId(b[i]!))
  )
}

export function shellTabId(tab: ShellTab): string {
  return tabKey(tab)
}

/**
 * Host pages the pager can actually paint. Launcher home is the only dock
 * page; library / discover / settings open as apps (no left/right cycle).
 */
export function isDockCycleTab(tab: ShellTab): boolean {
  return tab.type === 'home'
}

/** Wrap to the next / previous real bottom-bar page. */
export function cycleShellTab(
  tabs: readonly ShellTab[],
  activeKey: ShellActiveKey,
  dir: 1 | -1,
): ShellTab | null {
  const dock = tabs.filter(isDockCycleTab)
  if (dock.length < 2) return null
  const ids = tabs.map((tab) => shellTabId(tab))
  let i = activeKey ? ids.indexOf(activeKey) : -1
  if (i < 0) {
    return dir === 1 ? (dock[0] ?? null) : (dock[dock.length - 1] ?? null)
  }
  const n = tabs.length
  for (let step = 1; step <= n; step++) {
    const tab = tabs[((i + dir * step) % n + n) % n]
    if (tab && isDockCycleTab(tab)) return tab
  }
  return dock[0] ?? null
}

/**
 * True when the running app matches a declared shell app tab.
 * `tab.appId` may be a PocketApp id or a builtin `presetId` (e.g. today-workbench).
 */
export type ShellAppTab = Extract<ShellTab, { type: 'app' }>

/** First declared `type: 'app'` tab — the switchable primary app slot. */
export function getPrimaryAppSlot(
  tabs: readonly ShellTab[],
): ShellAppTab | undefined {
  return tabs.find((t): t is ShellAppTab => t.type === 'app')
}

export function matchShellAppTab(
  tabs: readonly ShellTab[],
  app: { id: string; presetId?: string | null } | null | undefined,
): ShellTab | undefined {
  if (!app) return undefined
  return tabs.find(
    (t) =>
      t.type === 'app' &&
      (t.appId === app.id || (app.presetId != null && t.appId === app.presetId)),
  )
}

/** @deprecated prefer matchShellAppTab — kept for simple id/preset equality checks */
export function isShellPinnedApp(
  tabs: readonly ShellTab[],
  appIdOrPreset: string,
  presetId?: string | null,
): boolean {
  return tabs.some(
    (t) =>
      t.type === 'app' &&
      (t.appId === appIdOrPreset ||
        (presetId != null && t.appId === presetId) ||
        t.appId === appIdOrPreset),
  )
}

export type ShellActiveKey =
  | 'home'
  | 'library'
  | 'discover'
  | 'settings'
  | 'studio'
  | `app:${string}`
  | null

export function resolveActiveShellTabKey(options: {
  view: string
  activeAppId?: string | null
  activePresetId?: string | null
  /** Declared tab.appId while a pinned shell app tab is active. */
  shellTabRef?: string | null
  shellTabAppId?: string | null
  tabs: readonly ShellTab[]
}): ShellActiveKey {
  const { view, activeAppId, activePresetId, shellTabRef, shellTabAppId, tabs } =
    options
  if (view === 'home' || view === 'scene') {
    return 'home'
  }
  if (view === 'library') return 'library'
  if (view === 'discover') return 'discover'
  if (view === 'settings') return 'settings'
  if (view === 'studio' && tabs.some((t) => t.type === 'studio')) {
    return 'studio'
  }
  if (view === 'run') {
    if (shellTabRef) {
      const hit = tabs.find((t) => t.type === 'app' && t.appId === shellTabRef)
      if (hit && hit.type === 'app') return `app:${hit.appId}`
      // Slot mounted with a dynamic app: highlight primary app slot.
      const slot = getPrimaryAppSlot(tabs)
      if (slot && shellTabAppId) return `app:${slot.appId}`
    }
    if (shellTabAppId) {
      const slot = getPrimaryAppSlot(tabs)
      if (slot) return `app:${slot.appId}`
    }
    const app = {
      id: shellTabAppId || activeAppId || '',
      presetId: activePresetId,
    }
    if (!app.id) return null
    const tab = matchShellAppTab(tabs, app)
    if (tab && tab.type === 'app') return `app:${tab.appId}`
    const slot = getPrimaryAppSlot(tabs)
    if (slot && activeAppId) return `app:${slot.appId}`
  }
  return null
}

export function shouldShowBottomNav(options: {
  view: string
  activeAppId?: string | null
  activePresetId?: string | null
  shellTabRef?: string | null
  shellTabAppId?: string | null
  tabs: readonly ShellTab[]
  /** Immersive run from shortcut / 单独打开 — hide bottom nav. */
  presentation?: 'workbench' | 'standalone' | null
}): boolean {
  const { view, tabs } = options
  if (view === 'onboarding' || view === 'ondevice-setup') return false
  if (view === 'draw' || view === 'voxel') return false
  if (
    view === 'studio' ||
    view === 'project' ||
    view === 'library' ||
    view === 'discover' ||
    view === 'settings'
  ) {
    return false
  }
  if (view === 'home' || view === 'scene') return true
  if (view === 'run') {
    if (options.presentation === 'standalone') return false
    if (options.shellTabRef || options.shellTabAppId) return true
    const id = options.activeAppId
    if (!id) return false
    return Boolean(
      matchShellAppTab(tabs, { id, presetId: options.activePresetId }),
    )
  }
  return false
}
