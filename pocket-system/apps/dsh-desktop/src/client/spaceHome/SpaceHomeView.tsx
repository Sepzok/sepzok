import { useCallback, useEffect, useMemo, useState } from 'react'
import { SEPZOK_ACTION, SEPZOK_MENU, SEPZOK_VIEW } from './menuIds.ts'
import {
  fetchSpaceTree,
  itemsForStack,
  pruneStack,
  stackMenuLayerMeta,
  type SpaceHomeItem,
  type SpaceLayerStackFrame,
  type SpaceTreeSnapshot,
} from './spaceLayer.ts'
import {
  buildSpaceHomeLayerTabs,
  defaultSpaceHomeLayerTab,
} from './spaceHomeContentTabs.mjs'

export type SpaceHomeT = (key: string, params?: Record<string, string>) => string

export type SpaceHomeViewProps = {
  t: SpaceHomeT
  selectionProjectId?: string | null
  /** phone | desktop chrome hint for test ids */
  shell?: 'phone' | 'desktop'
  switchView?: (viewId: string) => void
  openDetail?: (target: {
    surface: string
    projectId?: string
    actionId?: string
    sessionId?: string
  }) => void
  /** Open a DSH chat session when a chat tile is clicked. */
  openSession?: (sessionId: string) => void
  listQuickActions?: () => Promise<
    Array<{
      id: string
      title: string
      appId: string
      actionId: string
      appName: string
    }>
  >
  listChatTitles?: () => Promise<Array<{ id: string; title: string }>>
  /** Host surfaces for create / discover / settings / studio. */
  onHostSurface?: (
    kind: 'studio' | 'discover' | 'settings' | 'node',
  ) => void
  titleForSepzok?: (menuId: string, fallback: string) => string
}

type LayoutMode = 'grid' | 'list'

function glyph(title: string): string {
  const t = String(title || '').trim()
  return t ? t.slice(0, 1) : '?'
}

function hueFor(id: string): string {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return `hsl(${h % 360} 42% 42%)`
}

/**
 * Space home: rail layers as grid or multi-level list.
 * Stack frames: space → group|menu → …
 * Menu layers with kids + own action show「下级菜单」/「视图」tabs.
 */
export function SpaceHomeView({
  t,
  selectionProjectId,
  shell = 'phone',
  switchView,
  openDetail,
  openSession,
  listQuickActions,
  listChatTitles,
  onHostSurface,
  titleForSepzok,
}: SpaceHomeViewProps) {
  const spaceId = String(selectionProjectId || '').trim()
  const [tree, setTree] = useState<SpaceTreeSnapshot | null>(null)
  const [error, setError] = useState('')
  const [stack, setStack] = useState<SpaceLayerStackFrame[]>([{ kind: 'space' }])
  const [layout, setLayout] = useState<LayoutMode>('grid')
  const [layerTab, setLayerTab] = useState('children')

  const reload = useCallback(async () => {
    if (!spaceId) {
      setTree(null)
      return
    }
    setError('')
    try {
      const next = await fetchSpaceTree(spaceId, {
        titleForSepzok,
        listQuickActions,
        listChatTitles,
      })
      setTree(next)
      setStack((prev) => pruneStack(next, prev))
    } catch (e) {
      setError(e instanceof Error ? e.message : t('home.error'))
      setTree(null)
    }
  }, [spaceId, t, titleForSepzok, listQuickActions, listChatTitles])

  useEffect(() => {
    void reload()
  }, [reload])

  useEffect(() => {
    setStack([{ kind: 'space' }])
  }, [spaceId])

  const layerMeta = useMemo(() => {
    if (!tree) return null
    return stackMenuLayerMeta(tree, stack)
  }, [tree, stack])

  const layerTabs = useMemo(() => {
    if (!layerMeta) return []
    return buildSpaceHomeLayerTabs({
      hasKids: layerMeta.hasKids,
      hasAction: layerMeta.hasAction,
    })
  }, [layerMeta])

  const showLayerTabs = layerTabs.length > 1

  useEffect(() => {
    if (!layerMeta) {
      setLayerTab('children')
      return
    }
    setLayerTab(
      defaultSpaceHomeLayerTab(
        buildSpaceHomeLayerTabs({
          hasKids: layerMeta.hasKids,
          hasAction: layerMeta.hasAction,
        }),
      ),
    )
  }, [layerMeta?.id, layerMeta?.hasKids, layerMeta?.hasAction])

  const activeLayerTab = layerTabs.some((tab) => tab.id === layerTab)
    ? layerTab
    : defaultSpaceHomeLayerTab(layerTabs)

  const items = useMemo(() => {
    if (!tree) return []
    return itemsForStack(tree, stack)
  }, [tree, stack])

  function onBack() {
    setStack((s) => (s.length <= 1 ? s : s.slice(0, -1)))
  }

  function openMenuAction(actionIdRaw: string) {
    const actionId = String(actionIdRaw || '').trim()
    if (!actionId) return
    if (actionId === SEPZOK_ACTION.node) {
      onHostSurface?.('node')
      switchView?.(SEPZOK_VIEW.node)
      return
    }
    if (actionId === SEPZOK_ACTION.enterStudio) {
      onHostSurface?.('studio')
      return
    }
    if (actionId === SEPZOK_ACTION.discover) {
      onHostSurface?.('discover')
      return
    }
    if (actionId === SEPZOK_ACTION.settings) {
      onHostSurface?.('settings')
      return
    }
    if (actionId === SEPZOK_ACTION.phone) {
      switchView?.(SEPZOK_VIEW.phone)
      setStack([{ kind: 'space' }])
      return
    }
    if (actionId === SEPZOK_ACTION.desktop) {
      switchView?.(SEPZOK_VIEW.desktop)
      setStack([{ kind: 'space' }])
      return
    }
    openDetail?.({
      surface: 'menu',
      projectId: spaceId,
      actionId,
    })
  }

  function onOpen(item: SpaceHomeItem) {
    if (item.kind === 'shell' && item.shellViewId) {
      switchView?.(item.shellViewId)
      setStack([{ kind: 'space' }])
      return
    }
    if (item.kind === 'group') {
      setStack((s) => [...s, { kind: 'group', id: item.id }])
      return
    }
    if (item.kind === 'chat') {
      openSession?.(item.id)
      openDetail?.({
        surface: 'session',
        sessionId: item.id,
        projectId: spaceId,
      })
      return
    }
    if (item.kind === 'quick' && item.appId && item.quickActionId) {
      openDetail?.({
        surface: 'menu',
        projectId: spaceId,
        actionId: `sepzok.quick:${item.appId}:${item.quickActionId}`,
      })
      return
    }
    if (item.drill || item.kind === 'folder') {
      setStack((s) => [...s, { kind: 'menu', id: item.id }])
      return
    }
    const actionId = String(item.actionId || '').trim()
    if (actionId) openMenuAction(actionId)
  }

  function onOpenLayerView() {
    const actionId = String(layerMeta?.actionId || '').trim()
    if (actionId) openMenuAction(actionId)
  }

  if (!spaceId) {
    return (
      <div className="sepzok-space-home" data-testid="sepzok-space-home">
        <p className="sepzok-space-home-empty">{t('home.noSpace')}</p>
      </div>
    )
  }

  const showChildren =
    !showLayerTabs || activeLayerTab === 'children' || !layerMeta?.hasAction
  const showViewPanel = showLayerTabs && activeLayerTab === 'view'

  function renderItems() {
    if (error) return null
    if (showViewPanel) {
      return (
        <div
          className="sepzok-space-home-view-panel"
          data-testid="sepzok-space-home-view-panel"
        >
          <p className="sepzok-space-home-view-title">{layerMeta?.title || ''}</p>
          <button
            type="button"
            className="sepzok-space-home-view-open"
            data-testid="sepzok-space-home-view-open"
            onClick={onOpenLayerView}
          >
            {t('home.openView')}
          </button>
        </div>
      )
    }
    if (!showChildren) return null
    if (items.length === 0) {
      return (
        <p className="sepzok-space-home-empty" data-testid="sepzok-space-home-empty">
          {t('home.empty')}
        </p>
      )
    }
    if (layout === 'list') {
      return (
        <ul className="sepzok-space-home-list" data-testid="sepzok-space-home-list">
          {items.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                className="sepzok-space-home-list-row"
                data-testid="sepzok-space-home-item"
                data-key={item.key}
                data-kind={item.kind}
                data-drill={item.drill ? 'true' : 'false'}
                onClick={() => onOpen(item)}
              >
                <span className="sepzok-space-home-list-label">{item.title}</span>
                {item.drill ? (
                  <span className="sepzok-space-home-list-chevron" aria-hidden="true">
                    ›
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      )
    }
    return (
      <ul className="sepzok-space-home-grid" data-testid="sepzok-space-home-grid">
        {items.map((item) => (
          <li key={item.key}>
            <button
              type="button"
              className="sepzok-space-home-tile"
              data-testid="sepzok-space-home-item"
              data-key={item.key}
              data-kind={item.kind}
              data-drill={item.drill ? 'true' : 'false'}
              onClick={() => onOpen(item)}
            >
              <span
                className="sepzok-space-home-glyph"
                style={{ background: hueFor(item.id) }}
                aria-hidden="true"
              >
                {glyph(item.title)}
              </span>
              <span className="sepzok-space-home-label">{item.title}</span>
            </button>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div
      className="sepzok-space-home"
      data-testid="sepzok-space-home"
      data-shell={shell}
      data-layout={layout}
      data-space={spaceId}
      data-layer-tab={showLayerTabs ? activeLayerTab : undefined}
    >
      <header className="sepzok-space-home-bar">
        <button
          type="button"
          className="sepzok-space-home-back"
          data-testid="sepzok-space-home-back"
          disabled={stack.length <= 1}
          onClick={onBack}
        >
          {t('home.back')}
        </button>
        <div
          className="sepzok-space-home-layout"
          role="group"
          aria-label={t('home.layoutAria')}
          data-testid="sepzok-space-home-layout"
        >
          <button
            type="button"
            className="sepzok-space-home-layout-btn"
            data-testid="sepzok-space-home-layout-grid"
            aria-pressed={layout === 'grid'}
            onClick={() => setLayout('grid')}
          >
            {t('home.layoutGrid')}
          </button>
          <button
            type="button"
            className="sepzok-space-home-layout-btn"
            data-testid="sepzok-space-home-layout-list"
            aria-pressed={layout === 'list'}
            onClick={() => setLayout('list')}
          >
            {t('home.layoutList')}
          </button>
        </div>
      </header>
      {showLayerTabs ? (
        <div
          className="sepzok-space-home-tabs"
          role="tablist"
          aria-label={t('home.tabsAria')}
          data-testid="sepzok-space-home-tabs"
        >
          {layerTabs.map((tab) => {
            const selected = tab.id === activeLayerTab
            const label =
              tab.kind === 'children' ? t('home.tabChildren') : t('home.tabView')
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                className="sepzok-space-home-tab"
                data-testid={`sepzok-space-home-tab-${tab.id}`}
                data-tab={tab.id}
                aria-selected={selected}
                onClick={() => setLayerTab(tab.id)}
              >
                {label}
              </button>
            )
          })}
        </div>
      ) : null}
      {error ? (
        <p
          className="sepzok-space-home-error"
          role="alert"
          data-testid="sepzok-space-home-error"
        >
          {error}
        </p>
      ) : null}
      {renderItems()}
    </div>
  )
}

/** Re-export for callers that need to know actions folder id. */
export { SEPZOK_MENU }
