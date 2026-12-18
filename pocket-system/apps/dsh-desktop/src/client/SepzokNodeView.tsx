import { useEffect } from 'react'
import {
  SpaceNodeSection,
} from '../../../dsh-sepzok-saas/src/client/SpaceNodeSection.tsx'
import {
  en as saasEn,
  LOCALE_NS as SAAS_NS,
  zh as saasZh,
} from '../../../dsh-sepzok-saas/src/client/locales.ts'
import saasCss from '../../../dsh-sepzok-saas/src/client/styles.css'
import { useT } from './i18n.ts'

type Props = {
  selectionProjectId?: string | null
  switchView?: (viewId: string) => void
  sessionView?: {
    setDefaultViewForProject?: (
      projectId: string,
      viewId: string,
    ) => { ok: true } | { ok: false; error: string }
  }
}

let saasStyleMounted = false
function ensureSaasStyles() {
  if (saasStyleMounted || typeof document === 'undefined') return
  if (document.getElementById('sepzok-dsh-saas-style')) {
    saasStyleMounted = true
    return
  }
  const style = document.createElement('style')
  style.id = 'sepzok-dsh-saas-style'
  style.textContent = String(saasCss)
  document.head.appendChild(style)
  saasStyleMounted = true
}

/**
 * 「随造 → 随造节点」: one surface for enable / start / stop / pair code.
 * Requires the sepzok module installed on this space (menus come from seed).
 */
export function SepzokNodeView({
  selectionProjectId,
  switchView,
  sessionView,
}: Props) {
  const hostT = useT()
  const spaceId = String(selectionProjectId || '').trim()

  useEffect(() => {
    ensureSaasStyles()
  }, [])

  function t(key: string): string {
    const fromHost = hostT(key)
    if (fromHost && fromHost !== key) return fromHost
    return (
      saasZh[key as keyof typeof saasZh] ||
      saasEn[key as keyof typeof saasEn] ||
      key
    )
  }

  if (!spaceId) {
    return (
      <div className="sepzok-node-view" data-testid="sepzok-node-view">
        <p>{hostT('home.noSpace')}</p>
      </div>
    )
  }

  return (
    <div
      className="sepzok-node-view"
      data-testid="sepzok-node-view"
      data-space={spaceId}
      data-locale-ns={SAAS_NS}
    >
      <SpaceNodeSection
        projectId={spaceId}
        sessionView={sessionView}
        switchView={switchView}
        openHomeOnEnable={false}
        t={t}
      />
    </div>
  )
}
