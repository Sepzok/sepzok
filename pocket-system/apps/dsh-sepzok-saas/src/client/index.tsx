import { createElement, type ComponentType, type ReactElement } from 'react'
import { SaasView } from './SaasView.tsx'
import { NODE_HOME_VIEW_ID } from './SpaceNodeSection.tsx'
import { NodeHomeView } from './NodeHomeView.tsx'
import { PairInboxOverlay } from './PairInboxOverlay.tsx'
import { startPairInbox } from './pairInboxStore.ts'
import { en, LOCALE_NS, zh } from './locales.ts'
import cssText from './styles.css'

export const name = 'sepzok-dsh-saas'
/**
 * Cordis throws on `ctx.locale` unless `locale` is listed here.
 * Match sepzok-dsh-desktop so the same service graph resolves.
 */
export const inject = [
  'sessionView',
  'slots',
  'sidebarRightTabs',
  'sidebarRight',
  'locale',
]

/** Parallel desk space for SaaS services (not the light-app desk space). */
export const SAAS_PROJECT_ID = 'sepzok:saas'
export const SAAS_VIEW_ID = 'sepzok-saas'
export { NODE_HOME_VIEW_ID }

let styleMounted = false
function ensureStyles() {
  if (styleMounted || typeof document === 'undefined') return
  if (document.getElementById('sepzok-dsh-saas-style')) {
    styleMounted = true
    return
  }
  const style = document.createElement('style')
  style.id = 'sepzok-dsh-saas-style'
  style.textContent = String(cssText)
  document.head.appendChild(style)
  styleMounted = true
}

type LocaleApi = {
  register: (
    ns: string,
    dict: { zh: Record<string, string>; en: Record<string, string> },
  ) => () => void
  bind?: (ns: string) => (key: string) => string
  subscribe?: (listener: () => void) => () => void
  t?: (ns: string, key: string) => string
}

type SessionViewApi = {
  registerFolderContributor: (contributor: {
    id: string
    foldersForProject: (projectId: string) => unknown[]
    rootProjects?: () => Array<{
      id: string
      title: string
      locked?: boolean
      availableViewIds?: string[]
      defaultViewId?: string
    }>
  }) => () => void
  registerView: (descriptor: {
    id: string
    title: string
    order?: number
    Component: unknown
    supportsNarrow?: boolean
    usesGroupBy?: boolean
    shellFilters?: boolean
    defaultEnabled?: boolean
  }) => () => void
  registerViewTitleLocales?: (
    viewId: string,
    titles: { zh: string; en: string },
  ) => (() => void) | void
  registerSpaceDashboardSection?: (descriptor: {
    id: string
    order?: number
    Component: unknown
  }) => () => void
  registerProjectAddonView?: (viewId: string) => () => void
  refreshContributors?: () => void
}

type SlotsApi = {
  inject: (name: string, factory: () => (() => void) | void) => void
  register: (
    key: { name: string; id: string; order?: number },
    component: ComponentType<Record<string, unknown>>,
  ) => () => void
}

export const PAIR_OVERLAY_ID = 'sepzok-saas-pair-door'

type Ctx = {
  sessionView?: SessionViewApi
  locale?: LocaleApi
  slots?: SlotsApi
  sidebarRightTabs?: unknown
  sidebarRight?: unknown
  effect: (fn: () => (() => void) | void, name?: string) => void
}

let currentLocale: LocaleApi | null = null
let boundT: ((key: string) => string) | null = null

function t(key: string): string {
  if (boundT) {
    const v = boundT(key)
    if (v && v !== key) return v
  }
  if (currentLocale?.t) {
    const v = currentLocale.t(LOCALE_NS, key)
    if (v && v !== key) return v
  }
  return zh[key as keyof typeof zh] || key
}

function PairOverlayHost(): ReactElement {
  return createElement(PairInboxOverlay, { t })
}

/** Host component — registerView requires a Component, not a render factory. */
function SaasViewHost(): ReactElement {
  return createElement(SaasView, { t })
}

function NodeHomeHost(props: {
  selectionProjectId?: string | null
  openDetail?: (target: {
    surface: string
    projectId?: string
    actionId?: string
  }) => void
  switchView?: (viewId: string) => void
}): ReactElement {
  return createElement(NodeHomeView, {
    t,
    selectionProjectId: props.selectionProjectId,
    openDetail: props.openDetail,
    switchView: props.switchView,
  })
}

export function apply(ctx: Ctx) {
  try {
    ensureStyles()

    if (!ctx.locale) {
      throw new Error('sepzok-dsh-saas: missing locale inject')
    }
    if (!ctx.sessionView) {
      throw new Error('sepzok-dsh-saas: missing sessionView inject')
    }

    const sessionView = ctx.sessionView
    const locale = ctx.locale

    ctx.effect(() => {
      currentLocale = locale
      const disposeLocale = locale.register(LOCALE_NS, {
        zh: { ...zh },
        en: { ...en },
      })
      boundT = locale.bind?.(LOCALE_NS) ?? null

      const unbind = locale.subscribe?.(() => {
        sessionView.refreshContributors?.()
      })

      const titleDispose = sessionView.registerViewTitleLocales?.(SAAS_VIEW_ID, {
        zh: zh['view.title'],
        en: en['view.title'],
      })
      const homeTitleDispose = sessionView.registerViewTitleLocales?.(
        NODE_HOME_VIEW_ID,
        {
          zh: zh['home.title'],
          en: en['home.title'],
        },
      )

      const disposeContributor = sessionView.registerFolderContributor({
        id: 'sepzok-saas',
        foldersForProject(projectId) {
          if (projectId !== SAAS_PROJECT_ID) return []
          return []
        },
        rootProjects() {
          return [
            {
              id: SAAS_PROJECT_ID,
              title: t('space.title'),
              locked: true,
              availableViewIds: [SAAS_VIEW_ID],
              defaultViewId: SAAS_VIEW_ID,
            },
          ]
        },
      })

      const disposeView = sessionView.registerView({
        id: SAAS_VIEW_ID,
        title: t('view.title'),
        order: 40,
        supportsNarrow: false,
        usesGroupBy: false,
        shellFilters: false,
        defaultEnabled: false,
        Component: SaasViewHost,
      })

      const disposeHome = sessionView.registerView({
        id: NODE_HOME_VIEW_ID,
        title: t('home.title'),
        order: 41,
        supportsNarrow: true,
        usesGroupBy: false,
        shellFilters: false,
        defaultEnabled: false,
        Component: NodeHomeHost,
      })

      const disposeAddon = sessionView.registerProjectAddonView?.(NODE_HOME_VIEW_ID)

      // Enable/start lives under「随造 → 随造节点」(sepzok module menu), not dashboard.

      sessionView.refreshContributors?.()

      // Pair door + inbox poller live with the plugin, not with any one view.
      const stopInbox = startPairInbox()

      return () => {
        stopInbox()
        disposeHome()
        disposeView()
        disposeContributor()
        disposeAddon?.()
        if (typeof homeTitleDispose === 'function') homeTitleDispose()
        if (typeof titleDispose === 'function') titleDispose()
        unbind?.()
        disposeLocale()
        boundT = null
        currentLocale = null
      }
    }, 'sepzok-dsh-saas: register')

    const slots = ctx.slots
    if (slots) {
      slots.inject('shell.overlay', () =>
        slots.register(
          { name: 'shell.overlay', id: PAIR_OVERLAY_ID, order: 90 },
          PairOverlayHost as ComponentType<Record<string, unknown>>,
        ),
      )
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    const stack = err instanceof Error ? err.stack : ''
    try {
      ;(window as unknown as { __SEPZOK_SAAS_APPLY_ERR?: string }).__SEPZOK_SAAS_APPLY_ERR =
        `${message}\n${stack || ''}`
    } catch {
      /* ignore */
    }
    console.error('sepzok-dsh-saas apply failed', err)
    throw err
  }
}
