import { useCallback, useEffect, useMemo, useState } from 'react'

type TFn = (key: string) => string

type MenuNode = {
  id: string
  title: string
  parent: string | null
  actionId: string | null
  sequence?: number
}

type Props = {
  t: TFn
  selectionProjectId?: string | null
  /** DEV / e2e lab: skip data fetch and show these menus. */
  fixtureMenus?: MenuNode[] | null
  openDetail?: (target: {
    surface: string
    projectId?: string
    actionId?: string
  }) => void
  switchView?: (viewId: string) => void
}

function resolveDataBase(): string {
  try {
    const raw = String(
      localStorage.getItem('dsh-session-view.dataBase') || '',
    ).trim()
    if (raw) return raw.replace(/\/+$/, '')
  } catch {
    /* ignore */
  }
  return 'http://127.0.0.1:4531'
}

function tileLabel(title: string): string {
  const t = String(title || '').trim()
  if (!t) return '?'
  return t.slice(0, 1)
}

function hueFor(id: string): string {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return `hsl(${h % 360} 42% 42%)`
}

/**
 * Space home for a claimed node: grid + multi-level list on the same menu tree.
 */
export function NodeHomeView({
  t,
  selectionProjectId,
  fixtureMenus,
  openDetail,
  switchView,
}: Props) {
  const spaceId = String(selectionProjectId || '').trim()
  const [menus, setMenus] = useState<MenuNode[]>(() =>
    Array.isArray(fixtureMenus) ? fixtureMenus : [],
  )
  const [error, setError] = useState('')
  const [stack, setStack] = useState<string[]>([])
  const [layout, setLayout] = useState<'grid' | 'list'>('grid')

  const reload = useCallback(async () => {
    if (Array.isArray(fixtureMenus)) {
      setMenus(fixtureMenus)
      setError('')
      return
    }
    if (!spaceId) {
      setMenus([])
      return
    }
    setError('')
    try {
      const res = await fetch(`${resolveDataBase()}/v1/menus`, {
        headers: { 'x-space-id': spaceId, Accept: 'application/json' },
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(
          (body && (body.title || body.error)) || `HTTP ${res.status}`,
        )
      }
      const list = Array.isArray(body.menus)
        ? body.menus
        : Array.isArray(body)
          ? body
          : []
      setMenus(
        list.map((m: Record<string, unknown>) => ({
          id: String(m.id || ''),
          title: String(m.title || m.name || m.id || ''),
          parent:
            m.parent == null || m.parent === ''
              ? null
              : String(m.parent).trim() || null,
          actionId: m.actionId
            ? String(m.actionId)
            : m.action_id
              ? String(m.action_id)
              : null,
          sequence: Number(m.sequence) || 0,
        })),
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setMenus([])
    }
  }, [fixtureMenus, spaceId])

  useEffect(() => {
    void reload()
  }, [reload])

  useEffect(() => {
    setStack([])
  }, [spaceId])

  const parent = stack.length ? stack[stack.length - 1] : null
  const children = useMemo(
    () =>
      menus
        .filter((m) => (m.parent || null) === parent)
        .slice()
        .sort(
          (a, b) =>
            (a.sequence || 0) - (b.sequence || 0) || a.id.localeCompare(b.id),
        ),
    [menus, parent],
  )

  function onOpen(m: MenuNode) {
    const hasKids = menus.some((x) => x.parent === m.id)
    if (hasKids || !m.actionId) {
      setStack((s) => [...s, m.id])
      return
    }
    if (
      m.actionId === 'sepzok.action_phone' ||
      m.id === 'sepzok.menu_phone'
    ) {
      switchView?.('sepzok-phone')
      setStack([])
      return
    }
    if (
      m.actionId === 'sepzok.action_desktop' ||
      m.id === 'sepzok.menu_desktop'
    ) {
      switchView?.('sepzok-desktop')
      setStack([])
      return
    }
    openDetail?.({
      surface: 'menu',
      projectId: spaceId,
      actionId: m.actionId,
    })
  }

  return (
    <div
      className="sepzok-node-home"
      data-testid="sepzok-node-home"
      data-layout={layout}
      data-space={spaceId}
    >
      <header className="sepzok-node-home-bar">
        <button
          type="button"
          data-testid="sepzok-node-home-back"
          disabled={stack.length === 0}
          onClick={() => setStack((s) => s.slice(0, -1))}
        >
          {t('home.back')}
        </button>
        <div
          className="sepzok-node-home-layout"
          role="group"
          aria-label={t('home.layoutAria')}
          data-testid="sepzok-node-home-layout"
        >
          <button
            type="button"
            className="sepzok-node-home-layout-btn"
            aria-pressed={layout === 'grid'}
            data-testid="sepzok-node-home-layout-grid"
            onClick={() => setLayout('grid')}
          >
            {t('home.layoutGrid')}
          </button>
          <button
            type="button"
            className="sepzok-node-home-layout-btn"
            aria-pressed={layout === 'list'}
            data-testid="sepzok-node-home-layout-list"
            onClick={() => setLayout('list')}
          >
            {t('home.layoutList')}
          </button>
        </div>
      </header>
      {error ? (
        <p role="alert" data-testid="sepzok-node-home-error">
          {error}
        </p>
      ) : null}
      {!error && children.length === 0 ? (
        <p data-testid="sepzok-node-home-empty">{t('home.empty')}</p>
      ) : layout === 'list' ? (
        <ul className="sepzok-node-home-list" data-testid="sepzok-node-home-list">
          {children.map((m) => {
            const drill = menus.some((x) => x.parent === m.id) || !m.actionId
            return (
              <li key={m.id}>
                <button
                  type="button"
                  className="sepzok-node-home-list-row"
                  data-testid="sepzok-node-home-item"
                  data-menu-id={m.id}
                  data-drill={drill ? 'true' : 'false'}
                  onClick={() => onOpen(m)}
                >
                  <span className="sepzok-node-home-list-label">{m.title}</span>
                  {drill ? (
                    <span className="sepzok-node-home-list-chevron" aria-hidden="true">
                      ›
                    </span>
                  ) : null}
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <ul className="sepzok-node-home-grid" data-testid="sepzok-node-home-grid">
          {children.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                className="sepzok-node-home-tile"
                data-testid="sepzok-node-home-item"
                data-menu-id={m.id}
                onClick={() => onOpen(m)}
              >
                <span
                  className="sepzok-node-home-glyph"
                  aria-hidden="true"
                  style={{ background: hueFor(m.id) }}
                >
                  {tileLabel(m.title)}
                </span>
                <span className="sepzok-node-home-label">{m.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
