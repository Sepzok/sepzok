import type { Context } from '@deepseek-ai/cordis'
import { createElement, type ComponentType } from 'react'
import {
  migrateGlobalAppsToSepzokSpace,
  ensureSepzokModuleInstalled,
  migratePhoneAppActionsToAppRun,
  LEGACY_SEPZOK_SPACE_ID,
  registerCreatedAppMenu,
} from './appMenus.ts'
import { CloudAdminTabBody } from './CloudAdminTabBody.tsx'
import { LinkedAdminTabBody } from './LinkedAdminTabBody.tsx'
import {
  createLightAppsContributor,
  LIGHT_APPS_PROJECT_ID,
  LIGHT_APP_VIEW_ID,
  MINE_FOLDER_ID,
  SEPZOK_DESKTOP_VIEW_ID,
  SEPZOK_NODE_VIEW_ID,
  SEPZOK_SCOPE_VIEW_ID,
  prefetchLightAppsDataRoot,
} from './lightAppsContributor.ts'
import {
  LIGHT_APP_STUDIO_OVERLAY_ID,
  LightAppStudioDialog,
} from './LightAppStudioDialog.tsx'
import { LightAppRunTabBody } from './LightAppRunTabBody.tsx'
import { LightAppView, type LightAppViewProps } from './LightAppView.tsx'
import { SepzokDesktopView } from './SepzokDesktopView.tsx'
import { SepzokAppRunView } from './SepzokAppRunView.tsx'
import { SepzokHostSurfaceView } from './SepzokHostSurfaceView.tsx'
import { SepzokNodeView } from './SepzokNodeView.tsx'
import { startModuleNodeLifecycle } from './moduleNodeLifecycle.ts'
import { SEPZOK_VIEW } from './spaceHome/menuIds.ts'
import { SepzokScopeView, type SepzokScopeViewProps } from './SepzokScopeView.tsx'
import {
  setSepzokSessionView,
  syncSepzokScopeFromSelection,
} from './sepzokScopeBind.ts'
import { setCreateSeatMineOpener } from './createSeatRequest.ts'
import { setCreateStudioGuestApi } from './enterCreateStudio.ts'
import { setMineCloudSurfaceOpener } from './mineSurface.ts'
import { setMineSelectAppOpener } from './mineSelectApp.ts'
import { en as desktopEn, zh as desktopZh } from './locales.ts'
import {
  installDesktopLocale,
  subscribeLocale,
  t,
} from './i18n.ts'
import {
  sepzokDesktopViewTitle,
  sepzokPhoneViewTitle,
  sepzokScopeViewTitle,
} from './productTitle.ts'
import {
  CLOUD_ADMIN_TAB_ID,
  CLOUD_ADMIN_TAB_KIND,
  LINKED_ADMIN_TAB_ID,
  LINKED_ADMIN_TAB_KIND,
  cloudAdminTabDefinition,
  linkedAdminTabDefinition,
  setCloudAdminTabOpener,
  setLinkedAdminTabOpener,
} from './scopeAdminTabs.ts'
import {
  LIGHT_APP_RUN_TAB_ID,
  LIGHT_APP_RUN_TAB_KIND,
  lightAppRunTabDefinition,
  openLightAppRunTab,
  setLightAppRunTabOpener,
} from './runTab.ts'
import { safeOpenRightTab } from './safeOpenRightTab.ts'
import { disposeSepzokEmbedPool } from './sepzokEmbedPool.ts'
import cssText from './styles.css'

export const name = 'sepzok-dsh-desktop'
export const inject = [
  'sessionView',
  'slots',
  'sidebarRightTabs',
  'sidebarRight',
  'locale',
]

export { openLightAppStudio, closeLightAppStudio } from './studioDialogStore.ts'
export { openLightAppRunTab } from './runTab.ts'
export { openMineCloudSurface } from './mineSurface.ts'

let styleMounted = false

function ensureStyles() {
  if (styleMounted || typeof document === 'undefined') return
  if (document.getElementById('sepzok-dsh-desktop-style')) {
    styleMounted = true
    return
  }
  const style = document.createElement('style')
  style.id = 'sepzok-dsh-desktop-style'
  style.textContent = String(cssText)
  document.head.appendChild(style)
  styleMounted = true
}

type SessionViewRenderProps = (
  | LightAppViewProps
  | SepzokScopeViewProps
) &
  Record<string, unknown>

type SessionViewDescriptor = {
  id: string
  title: string
  order?: number
  chrome?: 'standard' | 'immersive'
  supportsNarrow?: boolean
  usesGroupBy?: boolean
  fallbackGroupBy?: string
  defaultEnabled?: boolean
  /** @deprecated Prefer surfaceColumns / preferFocus; mapped once at registerView. */
  layoutMode?: 'two-pane' | 'three-pane'
  surfaceColumns?: 1 | 2
  preferFocus?: boolean
  narrowRailSelf?: boolean
  shellFilters?: boolean
  Component: ComponentType<SessionViewRenderProps>
}

type SessionViewApi = {
  registerView: (descriptor: SessionViewDescriptor) => () => void
  registerViewTitleLocales?: (
    viewId: string,
    titles: { zh: string; en: string },
  ) => () => void
  registerMenuTitleLocales?: (
    menuId: string,
    titles: { zh: string; en: string },
  ) => () => void
  registerFolderContributor: (contributor: {
    id: string
    foldersForProject: (projectId: string, project?: unknown) => unknown[]
    rootProjects?: () => unknown[]
    itemsForFolder?: (
      projectId: string,
      folderId: string,
      project?: unknown,
    ) => unknown[] | Promise<unknown[]>
  }) => () => void
  refreshContributors?: (workspaces?: readonly unknown[]) => void
  activateRootProject?: (projectId: string) => void
  activateFolder?: (projectId: string, folderId: string) => void
  subscribeSelection?: (listener: () => void) => () => void
  getSelection?: () => unknown
  setMainGuest?: (spec: { url: string; label?: string }) => void
  clearMainGuest?: () => void
  getMainGuest?: () => { url: string; label: string } | null
  subscribeMainGuest?: (listener: () => void) => () => void
}

type SlotsApi = {
  inject: (name: string, factory: () => () => void) => void
  register: (
    meta: { name: string; id?: string; key?: string; order?: number; [key: string]: unknown },
    component: ComponentType<Record<string, unknown>>,
  ) => () => void
}

type SidebarRightApi = {
  openTab: (kind: string, options?: { params?: Record<string, string> }) => void
}

type SidebarRightTabsApi = {
  register: (
    definition:
      | ReturnType<typeof lightAppRunTabDefinition>
      | ReturnType<typeof cloudAdminTabDefinition>
      | ReturnType<typeof linkedAdminTabDefinition>,
  ) => () => void
}

type LocaleApi = {
  register: (
    ns: string,
    dicts: { zh: Record<string, string>; en: Record<string, string> },
  ) => () => void
  bind: (
    ns: string,
  ) => (
    key: string,
    params?: Record<string, string | number | undefined>,
  ) => string
  subscribe: (listener: () => void) => () => void
  getSnapshot: () => { revision: number; active?: string }
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    sessionView: SessionViewApi
    slots: SlotsApi
    sidebarRight: SidebarRightApi
    sidebarRightTabs: SidebarRightTabsApi
    locale: LocaleApi
  }
}

function LightAppViewHost(props: SessionViewRenderProps) {
  return createElement(LightAppView, {
    rows: (props.rows || []) as LightAppViewProps['rows'],
    narrow: Boolean(props.narrow),
    viewLocal: props.viewLocal || {},
    setViewLocal: props.setViewLocal,
    emptyHint: props.emptyHint,
    selectionProjectId:
      (props.selectionProjectId as string | null | undefined) ?? null,
    switchView: props.switchView as ((viewId: string) => void) | undefined,
    openSession: props.openSession as ((sessionId: string) => void) | undefined,
    openDetail: props.openDetail as LightAppViewProps['openDetail'],
  })
}

function SepzokDesktopViewHost(props: SessionViewRenderProps) {
  return createElement(SepzokDesktopView, {
    selectionProjectId:
      (props.selectionProjectId as string | null | undefined) ?? null,
    switchView: props.switchView as ((viewId: string) => void) | undefined,
    openSession: props.openSession as ((sessionId: string) => void) | undefined,
    openDetail: props.openDetail as LightAppViewProps['openDetail'],
    rows: (props.rows || []) as LightAppViewProps['rows'],
  })
}

function SepzokNodeViewHost(props: SessionViewRenderProps) {
  return createElement(SepzokNodeView, {
    selectionProjectId:
      (props.selectionProjectId as string | null | undefined) ?? null,
    switchView: props.switchView as ((viewId: string) => void) | undefined,
    sessionView: props.sessionView as
      | {
          setDefaultViewForProject?: (
            projectId: string,
            viewId: string,
          ) => { ok: true } | { ok: false; error: string }
        }
      | undefined,
  })
}

function SepzokAppRunViewHost(props: SessionViewRenderProps) {
  return createElement(SepzokAppRunView, {
    actionId: (props.actionId as string | null | undefined) ?? null,
    action: (props.action as { id?: string } | null | undefined) ?? null,
  })
}

function SepzokScopeViewHost(props: SessionViewRenderProps) {
  return createElement(SepzokScopeView, {
    rows: (props.rows || []) as SepzokScopeViewProps['rows'],
    narrow: Boolean(props.narrow),
    groupBy: typeof props.groupBy === 'string' ? props.groupBy : 'none',
    viewLocal: props.viewLocal || {},
    setViewLocal: props.setViewLocal,
    emptyHint: props.emptyHint,
    selectionFolderId: props.selectionFolderId ?? null,
    selectionProjectId: props.selectionProjectId ?? null,
  })
}

export function apply(ctx: Context): void {
  ensureStyles()

  if (!ctx.locale) {
    throw new Error(desktopEn['boot.needLocale'])
  }
  const disposeLocale = installDesktopLocale(ctx.locale)

  const sessionView = ctx.sessionView
  if (!sessionView) {
    disposeLocale()
    throw new Error(t('boot.needSessionView'))
  }
  if (!ctx.slots) {
    disposeLocale()
    throw new Error(t('boot.needSlots'))
  }
  if (!ctx.sidebarRightTabs || !ctx.sidebarRight) {
    disposeLocale()
    throw new Error(t('boot.needSidebar'))
  }

  sessionView.registerFolderContributor(createLightAppsContributor())
  setSepzokSessionView(sessionView)
  setCreateStudioGuestApi({
    setMainGuest: sessionView.setMainGuest?.bind(sessionView),
    clearMainGuest: sessionView.clearMainGuest?.bind(sessionView),
    getMainGuest: sessionView.getMainGuest?.bind(sessionView),
    subscribeMainGuest: sessionView.subscribeMainGuest?.bind(sessionView),
  })
  if (typeof window !== 'undefined') {
    ctx.effect(() => startModuleNodeLifecycle(), 'sepzok-dsh-desktop: node-lifecycle')
  }
  void prefetchLightAppsDataRoot().then(() => {
    sessionView.refreshContributors?.()
  })
  const bootKey = (name: string) => `sepzok.dsh.bootFlags.v1:${name}`
  const bootDone = (name: string) => {
    try {
      return localStorage.getItem(bootKey(name)) === '1'
    } catch {
      return false
    }
  }
  const markBoot = (name: string) => {
    try {
      localStorage.setItem(bootKey(name), '1')
    } catch {
      /* ignore */
    }
  }
  if (!bootDone('migrate-global')) {
    void migrateGlobalAppsToSepzokSpace()
      .then(() => markBoot('migrate-global'))
      .catch(() => {
        /* migration waits until data + host are up */
      })
  }
  if (!bootDone('migrate-phone')) {
    void migratePhoneAppActionsToAppRun()
      .then(() => markBoot('migrate-phone'))
      .catch((err) => {
        console.error('[dsh-desktop] migrate sepozok-phone app actions failed', err)
      })
  }
  // Contrib spaces must keep sepzok installed so app-run leaves resolve immersive.
  for (const sid of [LEGACY_SEPZOK_SPACE_ID, 'sepzok:saas'] as const) {
    const flag = `ensure-module:${sid}`
    if (bootDone(flag)) continue
    void ensureSepzokModuleInstalled(sid)
      .then(() => markBoot(flag))
      .catch((err) => {
        console.error(`[dsh-desktop] ensure sepzok on ${sid} failed`, err)
      })
  }

  if (typeof sessionView.subscribeSelection === 'function') {
    const unsubSel = sessionView.subscribeSelection(() => {
      const sel = sessionView.getSelection?.() || null
      void syncSepzokScopeFromSelection(sel).catch(() => {
        /* selection sync errors surface on next send */
      })
    })
    ctx.effect(
      () => () => {
        unsubSel()
        setSepzokSessionView(null)
        setCreateStudioGuestApi(null)
      },
      'sepzok-dsh-desktop: scope-selection',
    )
  } else {
    ctx.effect(
      () => () => {
        setCreateStudioGuestApi(null)
      },
      'sepzok-dsh-desktop: create-guest-api',
    )
  }
  if (typeof window !== 'undefined') {
    const onAppsChanged = () => {
      sessionView.refreshContributors?.()
      void migrateGlobalAppsToSepzokSpace().catch(() => {})
    }
    window.addEventListener('sepzok-dsh-apps-changed', onAppsChanged)
    const onAppCreated = (ev: Event) => {
      const detail = (ev as CustomEvent).detail as
        | { id?: string; name?: string; spaceId?: string }
        | undefined
      if (!detail?.id) return
      void registerCreatedAppMenu(
        { id: detail.id, name: detail.name || detail.id },
        detail.spaceId || LEGACY_SEPZOK_SPACE_ID,
      ).catch(() => {})
    }
    window.addEventListener('sepzok-dsh-app-created', onAppCreated)
    ctx.effect(
      () => () => {
        window.removeEventListener('sepzok-dsh-apps-changed', onAppsChanged)
        window.removeEventListener('sepzok-dsh-app-created', onAppCreated)
      },
      'sepzok-dsh-desktop: apps-changed',
    )
  }

  ctx.effect(() => {
    const menuTitles: Array<[string, 'menu.root' | 'menu.phone' | 'menu.desktop' | 'menu.node' | 'menu.create' | 'menu.enterStudio' | 'menu.discover' | 'menu.settings' | 'menu.workspace' | 'menu.actions']> = [
      ['sepzok.menu_root', 'menu.root'],
      ['sepzok.menu_phone', 'menu.phone'],
      ['sepzok.menu_desktop', 'menu.desktop'],
      ['sepzok.menu_node', 'menu.node'],
      ['sepzok.menu_create', 'menu.create'],
      ['sepzok.menu_enter_studio', 'menu.enterStudio'],
      ['sepzok.menu_discover', 'menu.discover'],
      ['sepzok.menu_settings', 'menu.settings'],
      ['sepzok.menu_workspace', 'menu.workspace'],
      ['sepzok.menu_actions', 'menu.actions'],
    ]
    const menuDisposes = menuTitles.map(([id, key]) =>
      sessionView.registerMenuTitleLocales?.(id, {
        zh: desktopZh[key],
        en: desktopEn[key],
      }),
    )
    const titleDisposes = [
      sessionView.registerViewTitleLocales?.(LIGHT_APP_VIEW_ID, {
        zh: desktopZh['view.phone'],
        en: desktopEn['view.phone'],
      }),
      sessionView.registerViewTitleLocales?.(SEPZOK_DESKTOP_VIEW_ID, {
        zh: desktopZh['view.desktop'],
        en: desktopEn['view.desktop'],
      }),
      sessionView.registerViewTitleLocales?.(SEPZOK_NODE_VIEW_ID, {
        zh: desktopZh['view.node'],
        en: desktopEn['view.node'],
      }),
      sessionView.registerViewTitleLocales?.(SEPZOK_VIEW.appRun, {
        zh: desktopZh['view.appRun'],
        en: desktopEn['view.appRun'],
      }),
      sessionView.registerViewTitleLocales?.(SEPZOK_VIEW.studio, {
        zh: desktopZh['view.studio'],
        en: desktopEn['view.studio'],
      }),
      sessionView.registerViewTitleLocales?.(SEPZOK_VIEW.discover, {
        zh: desktopZh['view.discover'],
        en: desktopEn['view.discover'],
      }),
      sessionView.registerViewTitleLocales?.(SEPZOK_VIEW.settings, {
        zh: desktopZh['view.settings'],
        en: desktopEn['view.settings'],
      }),
      sessionView.registerViewTitleLocales?.(SEPZOK_SCOPE_VIEW_ID, {
        zh: desktopZh['view.scope'],
        en: desktopEn['view.scope'],
      }),
    ].filter((fn): fn is () => void => typeof fn === 'function')

    const viewDisposes = [
      sessionView.registerView({
        id: LIGHT_APP_VIEW_ID,
        title: sepzokPhoneViewTitle(),
        order: 25,
        supportsNarrow: false,
        usesGroupBy: false,
        surfaceColumns: 2,
        shellFilters: false,
        defaultEnabled: false,
        Component: LightAppViewHost,
      }),
      sessionView.registerView({
        id: SEPZOK_DESKTOP_VIEW_ID,
        title: sepzokDesktopViewTitle(),
        order: 26,
        chrome: 'immersive',
        supportsNarrow: false,
        usesGroupBy: false,
        shellFilters: false,
        defaultEnabled: false,
        Component: SepzokDesktopViewHost,
      }),
      sessionView.registerView({
        id: SEPZOK_NODE_VIEW_ID,
        title: t('view.node'),
        order: 28,
        supportsNarrow: false,
        usesGroupBy: false,
        shellFilters: false,
        defaultEnabled: false,
        Component: SepzokNodeViewHost,
      }),
      sessionView.registerView({
        id: SEPZOK_VIEW.appRun,
        title: t('view.appRun'),
        order: 29,
        supportsNarrow: false,
        usesGroupBy: false,
        shellFilters: false,
        defaultEnabled: false,
        Component: SepzokAppRunViewHost,
      }),
      sessionView.registerView({
        id: SEPZOK_VIEW.studio,
        title: t('view.studio'),
        order: 30,
        chrome: 'immersive',
        supportsNarrow: false,
        usesGroupBy: false,
        shellFilters: false,
        defaultEnabled: false,
        Component: function SepzokStudioViewHost() {
          return createElement(SepzokHostSurfaceView, { kind: 'studio' })
        },
      }),
      sessionView.registerView({
        id: SEPZOK_VIEW.discover,
        title: t('view.discover'),
        order: 31,
        chrome: 'immersive',
        supportsNarrow: false,
        usesGroupBy: false,
        shellFilters: false,
        defaultEnabled: false,
        Component: function SepzokDiscoverViewHost() {
          return createElement(SepzokHostSurfaceView, { kind: 'discover' })
        },
      }),
      sessionView.registerView({
        id: SEPZOK_VIEW.settings,
        title: t('view.settings'),
        order: 32,
        chrome: 'immersive',
        supportsNarrow: false,
        usesGroupBy: false,
        shellFilters: false,
        defaultEnabled: false,
        Component: function SepzokSettingsViewHost() {
          return createElement(SepzokHostSurfaceView, { kind: 'settings' })
        },
      }),
      sessionView.registerView({
        id: SEPZOK_SCOPE_VIEW_ID,
        title: sepzokScopeViewTitle(),
        order: 27,
        supportsNarrow: true,
        usesGroupBy: true,
        fallbackGroupBy: 'group',
        surfaceColumns: 1,
        preferFocus: true,
        narrowRailSelf: true,
        shellFilters: false,
        defaultEnabled: false,
        Component: SepzokScopeViewHost,
      }),
    ]

    const unsubLocale = subscribeLocale(() => {
      sessionView.refreshContributors?.()
    })

    const disposeRunTab = ctx.sidebarRightTabs.register(lightAppRunTabDefinition())
    const disposeCloudTab = ctx.sidebarRightTabs.register(cloudAdminTabDefinition())
    const disposeLinkedTab = ctx.sidebarRightTabs.register(linkedAdminTabDefinition())
    const openRight = (
      kind: string,
      params?: Record<string, string>,
    ) =>
      safeOpenRightTab(
        { openTab: (k, opts) => ctx.sidebarRight.openTab(k, opts) },
        kind,
        params ? { params } : undefined,
      )
    setLightAppRunTabOpener((appId, title) => {
      const params: Record<string, string> = { appId }
      if (title) params.title = title
      return openRight(LIGHT_APP_RUN_TAB_KIND, params)
    })
    setCloudAdminTabOpener(() => openRight(CLOUD_ADMIN_TAB_KIND))
    setLinkedAdminTabOpener(() => openRight(LINKED_ADMIN_TAB_KIND))
    setMineCloudSurfaceOpener(() => {
      sessionView.activateRootProject?.(LIGHT_APPS_PROJECT_ID)
      void openRight(CLOUD_ADMIN_TAB_KIND)
    })
    setMineSelectAppOpener((appId, title) => {
      sessionView.activateRootProject?.(LIGHT_APPS_PROJECT_ID)
      void openLightAppRunTab(appId, title)
    })
    setCreateSeatMineOpener(() => {
      sessionView.activateRootProject?.(LIGHT_APPS_PROJECT_ID)
      sessionView.activateFolder?.(LIGHT_APPS_PROJECT_ID, MINE_FOLDER_ID)
    })
    return () => {
      setLightAppRunTabOpener(null)
      setCloudAdminTabOpener(null)
      setLinkedAdminTabOpener(null)
      setMineCloudSurfaceOpener(null)
      setMineSelectAppOpener(null)
      setCreateSeatMineOpener(null)
      disposeRunTab()
      disposeCloudTab()
      disposeLinkedTab()
      unsubLocale()
      for (const dispose of viewDisposes) dispose()
      for (const dispose of titleDisposes) dispose()
      for (const dispose of menuDisposes) dispose?.()
      disposeSepzokEmbedPool()
      disposeLocale()
    }
  }, 'sepzok-dsh-desktop: locale + views + tabs')

  ctx.slots.inject('sidebar.right.pane.tab', () =>
    ctx.slots.register(
      {
        name: 'sidebar.right.pane.tab',
        key: LIGHT_APP_RUN_TAB_ID,
      },
      LightAppRunTabBody as ComponentType<Record<string, unknown>>,
    ),
  )

  ctx.slots.inject('sidebar.right.pane.tab', () =>
    ctx.slots.register(
      {
        name: 'sidebar.right.pane.tab',
        key: CLOUD_ADMIN_TAB_ID,
      },
      CloudAdminTabBody as ComponentType<Record<string, unknown>>,
    ),
  )

  ctx.slots.inject('sidebar.right.pane.tab', () =>
    ctx.slots.register(
      {
        name: 'sidebar.right.pane.tab',
        key: LINKED_ADMIN_TAB_ID,
      },
      LinkedAdminTabBody as ComponentType<Record<string, unknown>>,
    ),
  )

  ctx.slots.inject('shell.overlay', () =>
    ctx.slots.register(
      {
        name: 'shell.overlay',
        id: LIGHT_APP_STUDIO_OVERLAY_ID,
        order: 80,
      },
      LightAppStudioDialog as ComponentType<Record<string, unknown>>,
    ),
  )
}
