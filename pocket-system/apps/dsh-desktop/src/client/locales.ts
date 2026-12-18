/**
 * `sepzok-dsh-desktop` locale dictionaries (zh is the key-set source of truth).
 * Wire/API failure strings shown as raw Error.message stay untranslated by policy;
 * chrome, empty states, and UI-owned errors live here.
 */

export const DESKTOP_LOCALE_NS = 'sepzok-dsh-desktop'

/** Simplified Chinese dictionary. */
export const zh = {
  'product.name': '随造',
  'view.phone': '手机视图',
  'view.desktop': '桌面视图',
  'view.node': '随造节点',
  'view.appRun': '打开应用',
  'view.studio': '进入创作页',
  'view.discover': '发现',
  'view.settings': '设置',
  'view.scope': '应用',
  'node.start': '启动节点',
  'node.stop': '停止节点',

  'menu.root': '随造',
  'menu.phone': '手机视图',
  'menu.desktop': '桌面视图',
  'menu.node': '随造节点',
  'menu.create': '创建',
  'menu.enterStudio': '进入创作页',
  'menu.discover': '发现',
  'menu.settings': '设置',
  'menu.actions': '动作',
  'menu.workspace': '编程工作台',

  'home.back': '返回上一级',
  'home.empty': '还没有项目',
  'home.noSpace': '请先选择空间',
  'home.error': '空间内容加载失败',
  'home.layoutAria': '显示方式',
  'home.layoutGrid': '宫格',
  'home.layoutList': '列表',
  'home.tabsAria': '菜单内容',
  'home.tabChildren': '下级菜单',
  'home.tabView': '视图',
  'home.openView': '打开',

  'folder.mine': '我的',
  'folder.linked': '互联',
  /** @deprecated use folder.mine */
  'folder.local': '我的',
  /** @deprecated use folder.mine */
  'folder.cloud': '我的',

  'tab.run': '运行',
  'tab.mine': '我的',
  'tab.linked': '互联',
  /** @deprecated use tab.mine */
  'tab.cloud': '我的',
  /** @deprecated use tab.linked */
  'tab.devices': '互联',

  'frame.home': '随造主屏',
  'frame.desktop': '随造桌面',
  'frame.mineApps': '我的应用',
  'frame.linkedApps': '互联应用',
  'frame.mineAdmin': '我的 · 管理',
  'frame.linkedAdmin': '互联 · 管理',
  /** @deprecated use frame.mineApps */
  'frame.cloudApps': '我的应用',
  /** @deprecated use frame.mineAdmin */
  'frame.cloudAdmin': '我的 · 管理',
  'frame.studio': '创作',

  'nav.aria': '手机导航',
  'nav.back': '返回',
  'nav.home': '主屏',
  'nav.recent': '最近',
  'nav.reload': '刷新',

  'chrome.newWindow': '新窗口',
  'chrome.close': '关闭',
  'chrome.studio': '创作',
  'chrome.mineHeading': '我的',
  'chrome.linkedHeading': '互联',
  /** @deprecated use chrome.mineHeading */
  'chrome.cloudHeading': '我的',
  /** @deprecated use chrome.linkedHeading */
  'chrome.devicesHeading': '互联',

  'empty.mineApps': '还没有应用',
  /** @deprecated use empty.mineApps */
  'empty.localApps': '还没有应用',
  'empty.runHint': '在左侧主屏打开应用后，运行界面会出现在这里',
  'group.ungrouped': '未分组',

  'chrome.createApp': '新建轻应用',
  'chrome.seatModeAria': '中栏模式',
  'chrome.seatChat': '对话',
  'chrome.seatCreate': '创作',
  /** @deprecated seat segment replaces row enter-create */
  'chrome.enterCreate': '进入创作',
  'chrome.currentApp': '当前：{name}',
  'chrome.currentAppNone': '当前：未选择',
  'chrome.createAppPrompt': '应用名称',
  'chrome.createAppBusy': '正在创建…',
  'error.needAppId': '缺少应用编号',
  'error.needAppName': '请填写应用名称',
  'error.needAppForCreate': '请先选择要创作的轻应用',
  'error.createGuestUnavailable': '创作页中栏不可用；请确认 Session Views 已加载',
  'error.activeAppWrite': '写入当前应用失败',
  'error.createAppFailed': '创建应用失败',
  'error.developSession': '开发会话同步失败：{detail}',
  'error.rightTabOpen': '打开右侧页失败：{detail}',

  'error.hostDown': '本机宿主未启动',
  'chrome.startHost': '启动宿主',
  'chrome.startHostFailed': '宿主启动失败',
  'error.hostStatus': '宿主返回 {status}',
  'error.noDataRootConfig': '宿主未配置数据目录（dataRoot）',
  'error.noDataRoot': '还没有数据目录；请先跑 npm run dev:dsh-desktop',
  'error.homeLoad': '主屏加载失败；请确认已启动随造网页宿主（npm run dev:dsh-desktop）',
  'error.desktopLoad': '桌面加载失败；请确认已启动随造网页宿主（npm run dev:dsh-desktop）',
  'error.railLoad': '列表加载失败；请确认已启动随造网页宿主（npm run dev:dsh-desktop）',
  'error.runLoad': '运行界面加载失败；请确认已启动随造网页宿主（npm run dev:dsh-desktop）',
  'error.adminLoad': '管理页加载失败；请确认已启动随造网页宿主（npm run dev:dsh-desktop）',
  'boot.needSessionView': 'sepzok-dsh-desktop 需要 dsh-session-view（缺少 sessionView）',
  'boot.needSlots': 'sepzok-dsh-desktop 需要 slots（缺少 shell.overlay）',
  'boot.needSidebar': 'sepzok-dsh-desktop 需要 sidebarRightTabs / sidebarRight',
  'boot.needLocale': 'sepzok-dsh-desktop requires locale',
} as const

export type DesktopLocaleKey = keyof typeof zh

export const en: Record<DesktopLocaleKey, string> = {
  'product.name': 'Sepzok',
  'view.phone': 'Phone',
  'view.desktop': 'Desktop',
  'view.node': 'Sepzok node',
  'view.appRun': 'Open app',
  'view.studio': 'Enter create page',
  'view.discover': 'Discover',
  'view.settings': 'Settings',
  'view.scope': 'Apps',
  'node.start': 'Start node',
  'node.stop': 'Stop node',

  'menu.root': 'Sepzok',
  'menu.phone': 'Phone',
  'menu.desktop': 'Desktop',
  'menu.node': 'Sepzok node',
  'menu.create': 'Create',
  'menu.enterStudio': 'Enter create page',
  'menu.discover': 'Discover',
  'menu.settings': 'Settings',
  'menu.actions': 'Actions',
  'menu.workspace': 'Coding workbench',

  'home.back': 'Back',
  'home.empty': 'Nothing here yet',
  'home.noSpace': 'Select a space first',
  'home.error': 'Failed to load space contents',
  'home.layoutAria': 'Layout',
  'home.layoutGrid': 'Grid',
  'home.layoutList': 'List',
  'home.tabsAria': 'Menu content',
  'home.tabChildren': 'Child menus',
  'home.tabView': 'View',
  'home.openView': 'Open',

  'folder.mine': 'Mine',
  'folder.linked': 'Linked',
  /** @deprecated use folder.mine */
  'folder.local': 'Mine',
  /** @deprecated use folder.mine */
  'folder.cloud': 'Mine',

  'tab.run': 'Run',
  'tab.mine': 'Mine',
  'tab.linked': 'Linked',
  /** @deprecated use tab.mine */
  'tab.cloud': 'Mine',
  /** @deprecated use tab.linked */
  'tab.devices': 'Linked',

  'frame.home': 'Sepzok home',
  'frame.desktop': 'Sepzok desktop',
  'frame.mineApps': 'My apps',
  'frame.linkedApps': 'Linked apps',
  'frame.mineAdmin': 'Mine · Admin',
  'frame.linkedAdmin': 'Linked · Admin',
  /** @deprecated use frame.mineApps */
  'frame.cloudApps': 'My apps',
  /** @deprecated use frame.mineAdmin */
  'frame.cloudAdmin': 'Mine · Admin',
  'frame.studio': 'Studio',

  'nav.aria': 'Phone navigation',
  'nav.back': 'Back',
  'nav.home': 'Home',
  'nav.recent': 'Recents',
  'nav.reload': 'Reload',

  'chrome.newWindow': 'New window',
  'chrome.close': 'Close',
  'chrome.studio': 'Studio',
  'chrome.mineHeading': 'Mine',
  'chrome.linkedHeading': 'Linked',
  /** @deprecated use chrome.mineHeading */
  'chrome.cloudHeading': 'Mine',
  /** @deprecated use chrome.linkedHeading */
  'chrome.devicesHeading': 'Linked',

  'empty.mineApps': 'No apps yet',
  /** @deprecated use empty.mineApps */
  'empty.localApps': 'No apps yet',
  'empty.runHint': 'Open an app on the home screen; the run view appears here',
  'group.ungrouped': 'Ungrouped',

  'chrome.createApp': 'New app',
  'chrome.seatModeAria': 'Middle column mode',
  'chrome.seatChat': 'Chat',
  'chrome.seatCreate': 'Create',
  /** @deprecated seat segment replaces row enter-create */
  'chrome.enterCreate': 'Enter create',
  'chrome.currentApp': 'Current: {name}',
  'chrome.currentAppNone': 'Current: none',
  'chrome.createAppPrompt': 'App name',
  'chrome.createAppBusy': 'Creating…',
  'error.needAppId': 'App id is required',
  'error.needAppName': 'Enter an app name',
  'error.needAppForCreate': 'Select a light app before opening create',
  'error.createGuestUnavailable':
    'Create column is unavailable; confirm Session Views is loaded',
  'error.activeAppWrite': 'Failed to save the current app',
  'error.createAppFailed': 'Failed to create the app',
  'error.developSession': 'Develop session sync failed: {detail}',
  'error.rightTabOpen': 'Could not open the right panel: {detail}',

  'error.hostDown': 'Local host is not running',
  'chrome.startHost': 'Start host',
  'chrome.startHostFailed': 'Host start failed',
  'error.hostStatus': 'Host returned {status}',
  'error.noDataRootConfig': 'Host has no data directory (dataRoot)',
  'error.noDataRoot': 'No data directory yet; run npm run dev:dsh-desktop first',
  'error.homeLoad':
    'Home failed to load; confirm the Sepzok web host is running (npm run dev:dsh-desktop)',
  'error.desktopLoad':
    'Desktop failed to load; confirm the Sepzok web host is running (npm run dev:dsh-desktop)',
  'error.railLoad':
    'List failed to load; confirm the Sepzok web host is running (npm run dev:dsh-desktop)',
  'error.runLoad':
    'Run view failed to load; confirm the Sepzok web host is running (npm run dev:dsh-desktop)',
  'error.adminLoad':
    'Admin page failed to load; confirm the Sepzok web host is running (npm run dev:dsh-desktop)',
  'boot.needSessionView':
    'sepzok-dsh-desktop requires dsh-session-view (missing sessionView)',
  'boot.needSlots': 'sepzok-dsh-desktop requires slots (missing shell.overlay)',
  'boot.needSidebar': 'sepzok-dsh-desktop requires sidebarRightTabs / sidebarRight',
  'boot.needLocale': 'sepzok-dsh-desktop requires locale',
}
