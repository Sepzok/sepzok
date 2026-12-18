import { createElement, useCallback } from 'react'
import { fetchActiveLightApp, fetchLightApps } from './bridgeClient.ts'
import { requestCreateSeatFromMenu } from './createSeatRequest.ts'
import { useT } from './i18n.ts'
import { openLightAppRunTab } from './runTab.ts'
import { openSepzokHostSurface } from './SepzokHostSurfaceView.tsx'
import { SEPZOK_TITLE_KEYS, SEPZOK_VIEW } from './spaceHome/menuIds.ts'
import {
  SpaceHomeView,
  type SpaceHomeViewProps,
} from './spaceHome/SpaceHomeView.tsx'
import spaceHomeCss from './spaceHome/spaceHome.css'

let spaceHomeStyleMounted = false

function ensureSpaceHomeStyles() {
  if (spaceHomeStyleMounted || typeof document === 'undefined') return
  if (document.getElementById('sepzok-space-home-style')) {
    spaceHomeStyleMounted = true
    return
  }
  const style = document.createElement('style')
  style.id = 'sepzok-space-home-style'
  style.textContent = String(spaceHomeCss)
  document.head.appendChild(style)
  spaceHomeStyleMounted = true
}

export type SpaceHomeShellProps = {
  shell?: 'phone' | 'desktop'
  selectionProjectId?: string | null
  switchView?: (viewId: string) => void
  openSession?: (sessionId: string) => void
  openDetail?: SpaceHomeViewProps['openDetail']
  /** Rows from Session Views (chat titles). */
  rows?: ReadonlyArray<{ id: string; displayTitle?: string; title?: string }>
  onNode?: () => void
}

/**
 * Space home wired to desktop host bridges (quick actions, studio, titles).
 * 进入创作走 requestCreateSeatFromMenu（范围列表席位）；不切 studio 占位页。
 */
export function SpaceHomeShell({
  shell = 'phone',
  selectionProjectId,
  switchView,
  openSession,
  openDetail,
  rows,
  onNode,
}: SpaceHomeShellProps) {
  ensureSpaceHomeStyles()
  const t = useT()

  const titleForSepzok = useCallback(
    (menuId: string, fallback: string) => {
      const key = SEPZOK_TITLE_KEYS[menuId]
      if (!key) return fallback
      const translated = t(key as Parameters<typeof t>[0])
      return translated && translated !== key ? translated : fallback
    },
    [t],
  )

  const listQuickActions = useCallback(async () => {
    const apps = await fetchLightApps()
    const spaceId = String(selectionProjectId || '').trim()
    const out: Array<{
      id: string
      title: string
      appId: string
      actionId: string
      appName: string
    }> = []
    for (const app of apps) {
      const metaSpace = String(app.spaceId || '').trim()
      if (metaSpace && spaceId && metaSpace !== spaceId) continue
      if (!metaSpace && spaceId && spaceId !== 'sepzok:light-apps') continue
      const actions = Array.isArray(app.quickActions) ? app.quickActions : []
      if (actions.length === 0) continue
      for (const qa of actions) {
        out.push({
          id: `qa:${app.id}:${qa.id}`,
          title: qa.label || `${app.name} · ${qa.id}`,
          appId: app.id,
          actionId: qa.id,
          appName: app.name,
        })
      }
    }
    return out
  }, [selectionProjectId])

  const listChatTitles = useCallback(async () => {
    return (rows || []).map((r) => ({
      id: r.id,
      title: String(r.displayTitle || r.title || r.id),
    }))
  }, [rows])

  const onHostSurface = useCallback(
    (kind: 'studio' | 'discover' | 'settings' | 'node') => {
      if (kind === 'node') {
        onNode?.()
        switchView?.(SEPZOK_VIEW.node)
        return
      }
      if (kind === 'studio') {
        void fetchActiveLightApp()
          .then((active) => {
            const id = String(active?.appId || '').trim()
            requestCreateSeatFromMenu(id || null)
          })
          .catch(() => {
            requestCreateSeatFromMenu(null)
          })
        return
      }
      openSepzokHostSurface(kind)
    },
    [onNode, switchView],
  )

  const openDetailWrapped = useCallback(
    (target: {
      surface: string
      projectId?: string
      actionId?: string
      sessionId?: string
    }) => {
      const actionId = String(target.actionId || '')
      if (actionId.startsWith('sepzok.quick:')) {
        const parts = actionId.split(':')
        const appId = parts[1] || ''
        if (appId) void openLightAppRunTab(appId)
        return
      }
      if (actionId.startsWith('sepzok.app.')) {
        const appId = actionId.slice('sepzok.app.'.length)
        if (appId) void openLightAppRunTab(appId)
        return
      }
      openDetail?.(target)
    },
    [openDetail],
  )

  return createElement(SpaceHomeView, {
    t: (key, params) => t(key as Parameters<typeof t>[0], params),
    selectionProjectId,
    shell,
    switchView,
    openDetail: openDetailWrapped,
    openSession,
    listQuickActions,
    listChatTitles,
    onHostSurface,
    titleForSepzok,
  })
}
