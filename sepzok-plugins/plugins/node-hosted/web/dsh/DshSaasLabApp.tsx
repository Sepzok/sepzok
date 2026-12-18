/**
 * DEV / e2e lab: mount the same「随造节点」SaasView as DSH plugin sepzok:saas
 * without requiring Session Views. Query: ?pocket-saas-lab=1
 *
 * Continuous lab path (buttons, not only query flags):
 * fleet → 启用为本节点 → 打开节点首页 → 打开节点菜单
 */
import { useMemo, useState } from 'react'
import {
  NODE_HOME_VIEW_ID,
  SpaceNodeSection,
} from '../../../../apps/dsh-sepzok-saas/src/client/SpaceNodeSection.tsx'
import { SaasView } from '../../../../apps/dsh-sepzok-saas/src/client/SaasView.tsx'
import { NodeHomeView } from '../../../../apps/dsh-sepzok-saas/src/client/NodeHomeView.tsx'
import {
  en,
  zh,
} from '../../../../apps/dsh-sepzok-saas/src/client/locales.ts'
import '../../../../apps/dsh-sepzok-saas/src/client/styles.css'
import { MinePeerMenuGrid } from '../../../../src/lib/hostNodeSurfaces.ts'
import type { SpaceMenuRow } from '../../../../src/lib/mineBridge.ts'
import { useLocale } from '../../../../src/lib/i18n/react.tsx'
import '../../../../src/styles/in-use-home-entry.css'

const LAB_SPACE_ID = 'lab-e2e-space'

function fixtureMenus(locale: string): SpaceMenuRow[] {
  const en = locale === 'en'
  return [
    {
      id: 'lab-home',
      title: en ? 'Home' : '首页',
      parent: null,
      actionId: 'lab.home',
      sequence: 0,
    },
    {
      id: 'lab-apps',
      title: en ? 'Apps' : '应用',
      parent: null,
      actionId: 'lab.apps',
      sequence: 1,
    },
    {
      id: 'lab-tools',
      title: en ? 'Tools' : '工具',
      parent: null,
      actionId: null,
      sequence: 2,
    },
  ]
}

type LabPanel = 'fleet' | 'node-home' | 'mine-menu'

function initialPanel(): LabPanel {
  if (typeof window === 'undefined') return 'fleet'
  const q = new URLSearchParams(window.location.search)
  if (q.get('pocket-saas-node-home') === '1') return 'node-home'
  if (q.get('pocket-saas-mine-menu') === '1') return 'mine-menu'
  return 'fleet'
}

export function DshSaasLabApp() {
  const locale = useLocale()
  const t = useMemo(() => {
    const dict = locale === 'en' ? en : zh
    return (key: string) => dict[key as keyof typeof zh] || key
  }, [locale])
  const [panel, setPanel] = useState<LabPanel>(initialPanel)
  const [menuStack, setMenuStack] = useState<string[]>([])
  const [menuLayout, setMenuLayout] = useState<'grid' | 'list'>('grid')
  const menus = useMemo(() => fixtureMenus(locale), [locale])

  if (panel === 'node-home') {
    return (
      <div
        className="page apps-page dsh-saas-lab"
        data-testid="dsh-saas-lab-root"
        data-lab="node-home"
        style={{
          display: 'flex',
          flexDirection: 'column',
          minHeight: '100%',
          background: '#f7f8f7',
        }}
      >
        <div style={{ padding: '8px 20px 0', display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="sepzok-saas-btn"
            data-testid="lab-back-fleet"
            onClick={() => setPanel('fleet')}
          >
            {locale === 'en' ? 'Back to nodes' : '返回节点列表'}
          </button>
          <button
            type="button"
            className="sepzok-saas-btn"
            data-testid="lab-open-mine-menu"
            onClick={() => {
              setMenuStack([])
              setPanel('mine-menu')
            }}
          >
            {locale === 'en' ? 'Open node menus' : '打开节点菜单'}
          </button>
        </div>
        <NodeHomeView
          t={t}
          selectionProjectId={LAB_SPACE_ID}
          fixtureMenus={menus}
        />
      </div>
    )
  }

  if (panel === 'mine-menu') {
    return (
      <div
        className="page apps-page dsh-saas-lab"
        data-testid="dsh-saas-lab-root"
        data-lab="mine-menu"
        style={{
          display: 'flex',
          flexDirection: 'column',
          minHeight: '100%',
          background: '#f7f8f7',
          padding: 16,
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button
            type="button"
            className="sepzok-saas-btn"
            data-testid="lab-back-fleet"
            onClick={() => setPanel('fleet')}
          >
            {locale === 'en' ? 'Back to nodes' : '返回节点列表'}
          </button>
          {menuStack.length > 0 ? (
            <button
              type="button"
              className="sepzok-saas-btn"
              data-testid="lab-menu-up"
              onClick={() => setMenuStack((s) => s.slice(0, -1))}
            >
              {locale === 'en' ? 'Up' : '上一级'}
            </button>
          ) : null}
          <button
            type="button"
            className="sepzok-saas-btn"
            data-testid="lab-menu-layout"
            onClick={() =>
              setMenuLayout((prev) => (prev === 'grid' ? 'list' : 'grid'))
            }
          >
            {menuLayout === 'grid'
              ? locale === 'en'
                ? 'List'
                : '列表'
              : locale === 'en'
                ? 'Grid'
                : '宫格'}
          </button>
        </div>
        <MinePeerMenuGrid
          menus={menus}
          menuStack={menuStack}
          layout={menuLayout}
          emptyLabel={locale === 'en' ? 'No menus yet' : '还没有菜单'}
          onOpenFolder={(id) => setMenuStack((s) => [...s, id])}
        />
      </div>
    )
  }

  return (
    <div
      className="page apps-page dsh-saas-lab"
      data-testid="dsh-saas-lab-root"
      data-lab="fleet"
      style={{
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100%',
        background: '#f7f8f7',
      }}
    >
      <header
        style={{
          padding: '12px 20px 0',
          fontSize: 18,
          fontWeight: 600,
        }}
        data-testid="dsh-saas-lab-title"
      >
        {t('space.title')}
      </header>
      <SaasView t={t} />
      <div style={{ padding: '0 20px 24px' }}>
        <SpaceNodeSection
          projectId={LAB_SPACE_ID}
          title="lab-space"
          t={t}
          openHomeOnEnable={false}
          switchView={(viewId) => {
            if (viewId === NODE_HOME_VIEW_ID) setPanel('node-home')
          }}
        />
      </div>
    </div>
  )
}
