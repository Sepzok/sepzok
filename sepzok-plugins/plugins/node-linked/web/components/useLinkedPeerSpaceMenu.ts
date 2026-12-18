import { useCallback, useEffect, useRef, useState } from 'react'
import type { LinkedPeerMenuChrome } from '../../../../src/lib/linkedBridge.ts'
import {
  canHistoryPeel,
  readPocketHistoryState,
  replacePocketView,
} from '../../../../src/lib/navHistory.ts'
import { fetchPeerSpaceMenus, fetchPeerSpaceOpen, probePeerSpaceMenuHome, type SpaceMenuRow } from '../../../../src/lib/mineBridge.ts'
import { resolvePeerHostLeaf } from '../../../../src/lib/mineBridge.ts'
import { clearPeerSpaceSurface, setPeerSpaceSurface } from '../../../../src/lib/mineBridge.ts'
import {
  enterSessionViewsMobileContext,
  leaveSessionViewsMobileContext,
  requestOpenConversationSeat,
  requestOpenSurfaceSeat,
} from '../../../../src/lib/sessionViews/mobileSeats.ts'
import { NODE_WORKSPACE_SLOT } from '../../../../src/lib/mobile/nodeScopeChat.ts'
import { publishSvChatScopeForPeerLeaf } from '../../../../src/lib/mobile/svChatScope.ts'
import { useT } from '../../../../src/lib/i18n/react'

/** Mine-node peer space menu (folders, back stack, leaf open) extracted from
 * LinkedHomePanel. Rendering stays in the panel; this hook owns state. */
export function useLinkedPeerSpaceMenu({
  mineNode,
  pinnedOrigin,
  active,
  chromeOnly,
  onCreate,
  onDiscover,
  onGoSettings,
  onPeerMenuLayout,
  reportError,
}: {
  mineNode: boolean
  pinnedOrigin: string
  active: boolean
  chromeOnly: boolean
  onCreate?: () => void
  onDiscover?: () => void
  onGoSettings?: () => void
  onPeerMenuLayout?: (chrome: LinkedPeerMenuChrome | null) => void
  reportError: (msg: string) => void
}) {
  const t = useT()
  const [spaceMenuHome, setSpaceMenuHome] = useState(false)
  const [spaceMenus, setSpaceMenus] = useState<SpaceMenuRow[]>([])
  const [spaceMenuSpaceId, setSpaceMenuSpaceId] = useState<string | null>(null)
  const [spaceMenuSpacePath, setSpaceMenuSpacePath] = useState<string | null>(
    null,
  )
  const [menuStack, setMenuStack] = useState<string[]>([])
  const [menuLayout, setMenuLayout] = useState<'grid' | 'list'>('grid')
  const menuStackRef = useRef(menuStack)
  menuStackRef.current = menuStack

  // Folder up via system back / edge-swipe (History). No in-grid back button.
  const suppressFolderPopRef = useRef(false)

  const resetMenuStack = useCallback((next: string[] = []) => {
    const prevLen = menuStackRef.current.length
    const drop = prevLen - next.length
    setMenuStack(next)
    if (drop > 0) {
      suppressFolderPopRef.current = true
      history.go(-drop)
    } else if (prevLen === 0 && next.length === 0) {
      const cur = readPocketHistoryState()
      if (cur?.homeFolderDepth) replacePocketView('scene')
    }
  }, [])

  useEffect(() => {
    if (!mineNode || !pinnedOrigin) {
      setSpaceMenuHome(false)
      setSpaceMenus([])
      setSpaceMenuSpaceId(null)
      setSpaceMenuSpacePath(null)
      resetMenuStack([])
      return
    }
    let cancelled = false
    void (async () => {
      const advertised = await probePeerSpaceMenuHome(pinnedOrigin)
      if (cancelled) return
      if (!advertised) {
        setSpaceMenuHome(false)
        setSpaceMenus([])
        setSpaceMenuSpaceId(null)
        setSpaceMenuSpacePath(null)
        resetMenuStack([])
        return
      }
      const payload = await fetchPeerSpaceMenus(pinnedOrigin)
      if (cancelled) return
      if (!payload) {
        setSpaceMenuHome(false)
        setSpaceMenus([])
        setSpaceMenuSpaceId(null)
        setSpaceMenuSpacePath(null)
        return
      }
      setSpaceMenuHome(true)
      setSpaceMenus(payload.menus)
      setSpaceMenuSpaceId(payload.spaceId)
      setSpaceMenuSpacePath(payload.spacePath)
      resetMenuStack([])
    })()
    return () => {
      cancelled = true
    }
  }, [mineNode, pinnedOrigin, resetMenuStack])

  // Space-menu node → Session Views three seats (导航 / 对话 / 运行).
  useEffect(() => {
    if (!mineNode || !spaceMenuHome || !active) return
    enterSessionViewsMobileContext('nav')
  }, [mineNode, spaceMenuHome, active, pinnedOrigin])

  useEffect(() => {
    if (!mineNode || !spaceMenuHome || !active || chromeOnly) return
    const w = window as Window & { __sepzokHomeBack?: () => boolean }
    const handler = () => {
      if (menuStackRef.current.length === 0) return false
      // Peel History so Android edge-swipe / WebView.goBack share one path.
      if (canHistoryPeel()) {
        history.back()
        return true
      }
      setMenuStack((s) => s.slice(0, -1))
      return true
    }
    w.__sepzokHomeBack = handler
    const onPop = () => {
      if (suppressFolderPopRef.current) {
        const depth = readPocketHistoryState()?.homeFolderDepth ?? 0
        if (depth <= menuStackRef.current.length) {
          suppressFolderPopRef.current = false
        }
        return
      }
      const depth = readPocketHistoryState()?.homeFolderDepth ?? 0
      setMenuStack((s) => {
        if (depth >= s.length) return s
        return s.slice(0, depth)
      })
    }
    window.addEventListener('popstate', onPop)
    // After settings / remount, History may still claim folder depth while
    // React stack is empty — peel orphans so system back does not exit.
    const orphan =
      (readPocketHistoryState()?.homeFolderDepth ?? 0) -
      menuStackRef.current.length
    if (orphan > 0) {
      suppressFolderPopRef.current = true
      history.go(-orphan)
    }
    return () => {
      if (w.__sepzokHomeBack === handler) delete w.__sepzokHomeBack
      window.removeEventListener('popstate', onPop)
    }
  }, [mineNode, spaceMenuHome, active, chromeOnly])

  useEffect(() => {
    if (!onPeerMenuLayout) return
    if (!mineNode || !spaceMenuHome || !active || chromeOnly) {
      onPeerMenuLayout(null)
      return () => onPeerMenuLayout(null)
    }
    onPeerMenuLayout({
      layout: menuLayout,
      onLayoutChange: setMenuLayout,
    })
    return () => onPeerMenuLayout(null)
  }, [
    mineNode,
    spaceMenuHome,
    active,
    chromeOnly,
    menuLayout,
    onPeerMenuLayout,
  ])

  /** Host opens chats / run when a leaf resolves (wired from InUseHome → App). */
  const openSpaceMenuLeaf = useCallback(
    async (menuId: string) => {
      const row = spaceMenus.find((m) => m.id === menuId)
      const actionId = String(row?.actionId || '').trim()
      if (!pinnedOrigin) {
        reportError(t('chrome.home.peerMenuOpenFailed'))
        return
      }
      if (!actionId) {
        reportError(t('chrome.home.peerMenuOpenNoAction'))
        return
      }
      const opened = await fetchPeerSpaceOpen(pinnedOrigin, actionId)
      if (opened.ok === false) {
        reportError(
          opened.reason === 'unreachable'
            ? t('chrome.home.peerMenuOpenUnreachable')
            : opened.reason === 'rejected'
              ? t('chrome.home.peerMenuOpenRejected', { detail: opened.error })
              : opened.reason === 'no_action'
                ? t('chrome.home.peerMenuOpenNoAction')
                : t('chrome.home.peerMenuOpenInvalid'),
        )
        return
      }
      const hostLeaf = resolvePeerHostLeaf({
        actionId: opened.actionId,
        viewMode: opened.kind === 'surface' ? opened.viewMode : null,
      })
      if (hostLeaf) {
        clearPeerSpaceSurface()
        leaveSessionViewsMobileContext()
        if (hostLeaf.kind === 'home') return
        if (hostLeaf.kind === 'create') {
          onCreate?.()
          return
        }
        if (hostLeaf.kind === 'discover') {
          onDiscover?.()
          return
        }
        if (hostLeaf.kind === 'settings') {
          onGoSettings?.()
          return
        }
      }
      const spacePath = spaceMenuSpacePath
      const spaceId = opened.spaceId ?? spaceMenuSpaceId
      // Coding / node chat always keyed to this leaf — 对话席 reuses it.
      publishSvChatScopeForPeerLeaf({
        peerOrigin: pinnedOrigin,
        spaceId,
        spacePath,
        actionId: opened.actionId,
        title: opened.title,
        workspaceSlot:
          opened.kind === 'remote' && opened.slot
            ? opened.slot
            : NODE_WORKSPACE_SLOT,
      })
      // Workspace remote is the coding agent — open 对话席 (VoiceChat), not a
      // second chat panel on 运行席. Drop any prior run surface so 运行席
      // cannot show a stale webpage from the previous leaf.
      if (
        opened.kind === 'remote' &&
        String(opened.slot || '').trim() === NODE_WORKSPACE_SLOT
      ) {
        clearPeerSpaceSurface()
        requestOpenConversationSeat()
        return
      }
      // webpage / other remote / surface → 运行席；模式开关切对话走同一 scope
      if (opened.kind === 'remote') {
        setPeerSpaceSurface({
          peerOrigin: pinnedOrigin,
          actionId: opened.actionId,
          title: opened.title,
          url: '',
          kind: 'remote',
          slot: opened.slot,
          spaceId: spaceId ?? null,
          spacePath: spacePath ?? null,
          viewMode: opened.viewMode ?? null,
        })
      } else if (opened.kind === 'unavailable') {
        setPeerSpaceSurface({
          peerOrigin: pinnedOrigin,
          actionId: opened.actionId,
          title: opened.title,
          url: '',
          kind: 'unavailable',
          reason: opened.reason ?? 'no_run_surface',
          spaceId: spaceId ?? null,
          spacePath: spacePath ?? null,
          viewMode: opened.viewMode ?? null,
        })
      } else {
        setPeerSpaceSurface({
          peerOrigin: pinnedOrigin,
          actionId: opened.actionId,
          title: opened.title,
          url: opened.kind === 'webpage' ? opened.url : '',
          kind: opened.kind === 'webpage' ? 'webpage' : 'surface',
          viewMode:
            opened.kind === 'surface' ? opened.viewMode ?? null : null,
          spaceId: spaceId ?? null,
          spacePath: spacePath ?? null,
        })
      }
      requestOpenSurfaceSeat()
    },
    [
      onCreate,
      onDiscover,
      onGoSettings,
      pinnedOrigin,
      reportError,
      spaceMenuSpaceId,
      spaceMenuSpacePath,
      spaceMenus,
      t,
    ],
  )

  return {
    spaceMenuHome,
    spaceMenus,
    spaceMenuSpaceId,
    spaceMenuSpacePath,
    menuStack,
    setMenuStack,
    menuLayout,
    openSpaceMenuLeaf,
  }
}
