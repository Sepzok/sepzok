/** Stable ir.ui.menu / action ids seeded by modules/sepzok. */

export const SEPZOK_MODULE_ID = 'sepzok'

export const SEPZOK_MENU = {
  root: 'sepzok.menu_root',
  phone: 'sepzok.menu_phone',
  desktop: 'sepzok.menu_desktop',
  node: 'sepzok.menu_node',
  create: 'sepzok.menu_create',
  enterStudio: 'sepzok.menu_enter_studio',
  discover: 'sepzok.menu_discover',
  settings: 'sepzok.menu_settings',
  actions: 'sepzok.menu_actions',
} as const

export const SEPZOK_ACTION = {
  phone: 'sepzok.action_phone',
  desktop: 'sepzok.action_desktop',
  node: 'sepzok.action_node',
  enterStudio: 'sepzok.action_enter_studio',
  discover: 'sepzok.action_discover',
  settings: 'sepzok.action_settings',
} as const

export const SEPZOK_VIEW = {
  phone: 'sepzok-phone',
  desktop: 'sepzok-desktop',
  node: 'sepzok-node',
  /** Light-app leaf menus open this view → run tab. */
  appRun: 'sepzok-app-run',
  studio: 'sepzok-studio',
  discover: 'sepzok-discover',
  settings: 'sepzok-settings',
} as const

/** Locale keys for seeded menu / action titles (override stored single-language title). */
export const SEPZOK_TITLE_KEYS: Record<string, string> = {
  [SEPZOK_MENU.root]: 'menu.root',
  [SEPZOK_MENU.phone]: 'menu.phone',
  [SEPZOK_MENU.desktop]: 'menu.desktop',
  [SEPZOK_MENU.node]: 'menu.node',
  [SEPZOK_MENU.create]: 'menu.create',
  [SEPZOK_MENU.enterStudio]: 'menu.enterStudio',
  [SEPZOK_MENU.discover]: 'menu.discover',
  [SEPZOK_MENU.settings]: 'menu.settings',
  [SEPZOK_MENU.actions]: 'menu.actions',
}
