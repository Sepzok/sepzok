import { useEffect, type MutableRefObject } from 'react'
import type { DshPhoneNavApi } from '../../dsh/dshPhoneNav.ts'
import type { HomeManageSessionApi } from './HomeManageSession.tsx'
import type { HomeNodeSnapController } from '../../lib/home/homeNodeSnapScroll.ts'
import { dismissTopOverlay } from '../../lib/overlayBack.ts'
import { exitHomeManage, readHomeManage } from '../../lib/library/homeManage.ts'
import { saveHomeScope } from '../../lib/library/homeScope.ts'

export function useInUseHomePhoneNav(opts: {
  bindPhoneNav: PropsBindPhoneNav
  searchOpen: boolean
  searchQuery: string
  categoryBrowse: boolean
  recentOpen: boolean
  manage: HomeManageSessionApi | null
  homeScope: string
  minePeerOrigin: string
  mineSnapRef: MutableRefObject<HomeNodeSnapController | null>
  pageMeta: {
    pageIndex: number
    setPageIndex: (n: number) => void
  }
  setSearchOpen: (open: boolean) => void
  setSearchQuery: (q: string) => void
  setCategoryBrowse: (on: boolean) => void
  setRecentOpen: (open: boolean) => void
  setSelectedMinePeerOrigin: (origin: string) => void
}) {
  const {
    bindPhoneNav,
    searchOpen,
    searchQuery,
    categoryBrowse,
    recentOpen,
    manage,
    homeScope,
    minePeerOrigin,
    mineSnapRef,
    pageMeta,
    setSearchOpen,
    setSearchQuery,
    setCategoryBrowse,
    setRecentOpen,
    setSelectedMinePeerOrigin,
  } = opts

  useEffect(() => {
    if (!bindPhoneNav) return
    const api: DshPhoneNavApi = {
      back() {
        if (dismissTopOverlay()) return true
        if (searchOpen || searchQuery) {
          setSearchOpen(false)
          setSearchQuery('')
          return true
        }
        if (categoryBrowse) {
          setCategoryBrowse(false)
          return true
        }
        if (recentOpen) {
          setRecentOpen(false)
          return true
        }
        if (manage?.sheetOpen) {
          manage.closeSheet()
          return true
        }
        if (manage?.selectMode) {
          manage.exitSelectMode()
          return true
        }
        if (readHomeManage()) {
          exitHomeManage()
          return true
        }
        // Linked volume is a home layer — soft-key back returns to mine.
        if (homeScope !== 'mine') {
          saveHomeScope('mine')
          return true
        }
        if (minePeerOrigin) {
          setSelectedMinePeerOrigin('')
          mineSnapRef.current?.scrollToIndex(0)
          return true
        }
        if (pageMeta.pageIndex > 0) {
          pageMeta.setPageIndex(pageMeta.pageIndex - 1)
          return true
        }
        return false
      },
      home() {
        // Close discover/connect (or confirm) before flipping the home device.
        if (dismissTopOverlay()) return
        setSearchOpen(false)
        setSearchQuery('')
        setCategoryBrowse(false)
        setRecentOpen(false)
        manage?.closeSheet()
        if (homeScope !== 'mine') saveHomeScope('mine')
        if (minePeerOrigin) {
          setSelectedMinePeerOrigin('')
          mineSnapRef.current?.scrollToIndex(0, { instant: true })
        }
        if (pageMeta.pageIndex !== 0) pageMeta.setPageIndex(0)
      },
      recent() {
        manage?.closeSheet()
        setSearchOpen(false)
        setSearchQuery('')
        // Recent apps live on the mine launcher.
        if (homeScope !== 'mine') saveHomeScope('mine')
        setRecentOpen(true)
      },
    }
    bindPhoneNav(api)
    return () => bindPhoneNav(null)
  }, [
    bindPhoneNav,
    searchOpen,
    searchQuery,
    categoryBrowse,
    recentOpen,
    manage?.sheetOpen,
    manage?.closeSheet,
    homeScope,
    minePeerOrigin,
    pageMeta.pageIndex,
    pageMeta.setPageIndex,
    mineSnapRef,
    pageMeta,
    setCategoryBrowse,
    setSelectedMinePeerOrigin,
    setRecentOpen,
    setSearchOpen,
    setSearchQuery,
    manage,
  ])
}

type PropsBindPhoneNav = ((api: DshPhoneNavApi | null) => void) | undefined