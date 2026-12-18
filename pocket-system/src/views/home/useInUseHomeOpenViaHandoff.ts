import { useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import type { AppScreenCell } from '../../lib/library/appScreenPager.ts'
import type { PocketApp } from '../../types'
import {
  clearOpenViaHome,
  openViaHomeDelayMs,
  openViaHomePage,
  peekOpenViaHome,
  shouldKeepOpenViaHomeTimer,
  subscribeOpenViaHome,
  takeOpenViaHome,
} from '../../lib/studio/openViaHome.ts'
import { saveHomeScope, type HomeScope } from '../../lib/library/homeScope.ts'

export function useInUseHomeOpenViaHandoff(opts: {
  paneActive: boolean
  paneActiveRef: MutableRefObject<boolean>
  homeScope: HomeScope
  categoryBrowse: boolean
  setCategoryBrowse: Dispatch<SetStateAction<boolean>>
  searchOpen: boolean
  setSearchOpen: Dispatch<SetStateAction<boolean>>
  searchQuery: string
  setSearchQuery: Dispatch<SetStateAction<string>>
  handoffId: string | null
  setHandoffId: Dispatch<SetStateAction<string | null>>
  visibleCells: AppScreenCell<PocketApp>[]
  cellKey: string
  pageMeta: {
    pageIndex: number
    pageSize: number
    setPageIndex: (n: number) => void
  }
  onOpenApp: (id: string) => void
  onOpenAppRef: MutableRefObject<(id: string) => void>
  handoffTimerRef: MutableRefObject<number | null>
  handoffArmedForRef: MutableRefObject<string | null>
  handoffArmedFoundRef: MutableRefObject<boolean>
}) {
  const {
    paneActive,
    paneActiveRef,
    homeScope,
    categoryBrowse,
    setCategoryBrowse,
    searchOpen,
    setSearchOpen,
    searchQuery,
    setSearchQuery,
    handoffId,
    setHandoffId,
    visibleCells,
    cellKey,
    pageMeta,
    onOpenApp,
    onOpenAppRef,
    handoffTimerRef,
    handoffArmedForRef,
    handoffArmedFoundRef,
  } = opts

  const clearHandoffTimer = () => {
    if (handoffTimerRef.current == null) return
    window.clearTimeout(handoffTimerRef.current)
    handoffTimerRef.current = null
    handoffArmedForRef.current = null
    handoffArmedFoundRef.current = false
  }

  const openAppDuringHandoff = (id: string) => {
    if (handoffId === id) {
      clearHandoffTimer()
      takeOpenViaHome()
    }
    onOpenApp(id)
  }

  useEffect(() => {
    const arm = (id: string, found: boolean) => {
      handoffArmedForRef.current = id
      handoffArmedFoundRef.current = found
      if (handoffTimerRef.current != null) {
        window.clearTimeout(handoffTimerRef.current)
      }
      handoffTimerRef.current = window.setTimeout(() => {
        handoffTimerRef.current = null
        handoffArmedForRef.current = null
        handoffArmedFoundRef.current = false
        if (!paneActiveRef.current) {
          clearOpenViaHome()
          return
        }
        const taken = takeOpenViaHome()
        if (taken) onOpenAppRef.current(taken)
      }, openViaHomeDelayMs(found))
    }
    const tick = () => {
      const id = peekOpenViaHome()
      if (!id) {
        setHandoffId(null)
        clearHandoffTimer()
        return
      }
      if (!paneActive) {
        clearHandoffTimer()
        clearOpenViaHome()
        setHandoffId(null)
        return
      }
      if (homeScope !== 'mine') saveHomeScope('mine')
      setSearchQuery((query) => (query ? '' : query))
      setSearchOpen(false)
      setHandoffId(id)
      if (homeScope === 'mine' && categoryBrowse) setCategoryBrowse(false)
      const page = openViaHomePage(visibleCells, id, pageMeta.pageSize)
      if (homeScope === 'mine' && page != null) pageMeta.setPageIndex(page)
      const node =
        homeScope === 'mine' && typeof document !== 'undefined'
          ? document.querySelector(
              `.in-use-home--launcher:not(.in-use-home--linked) [data-app-id="${CSS.escape(id)}"]`,
            )
          : null
      const found = Boolean(node)
      node?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      if (
        shouldKeepOpenViaHomeTimer({
          pendingId: id,
          armedFor: handoffArmedForRef.current,
          armedFound: handoffArmedFoundRef.current,
          nowFound: found,
        })
      ) {
        return
      }
      arm(id, found)
    }
    tick()
    return subscribeOpenViaHome(tick)
  }, [
    categoryBrowse,
    cellKey,
    handoffId,
    homeScope,
    paneActive,
    pageMeta.pageIndex,
    pageMeta.pageSize,
    searchOpen,
    searchQuery,
    handoffArmedForRef,
    handoffArmedFoundRef,
    handoffTimerRef,
    onOpenAppRef,
    pageMeta,
    paneActiveRef,
    setCategoryBrowse,
    setHandoffId,
    setSearchOpen,
    setSearchQuery,
    visibleCells,
  ])

  return { clearHandoffTimer, openAppDuringHandoff }
}