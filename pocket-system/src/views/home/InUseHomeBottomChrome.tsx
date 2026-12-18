import type { Ref } from 'react'
import { HomeChatDock } from '../../components/HomeChatDock'
import { HomePagerChrome } from '../../components/HomePagerChrome'
import { isHomeCustomizeAvailable } from '../../lib/homeCustomize/available.ts'
import { requestHomeCustomize } from '../../lib/homeCustomize/session.ts'
import { loadHomeBrowseMode } from '../../lib/library/homeBrowseMode.ts'
import type { HomeScope } from '../../lib/library/homeScope.ts'

export function InUseHomeBottomChrome(props: {
  appMenuOpen: boolean
  mobileHome: boolean
  mobileSearchRef: Ref<HTMLButtonElement>
  homeScope: HomeScope
  pageMeta: {
    pageCount: number
    pageIndex: number
    setPageIndex: (n: number) => void
  }
  onPageIndex: (pageIndex: number) => void
  searchQuery: string
  setSearchQuery: (q: string) => void
  searchOpen: boolean
  setHomeSearchOpen: (open: boolean) => void
  categoryBrowse: boolean
  setCategoryBrowseMode: (on: boolean) => void
  onHostScan?: () => Promise<void>
  onOpenChat?: () => void
  onEnterHomeManage?: () => void
  homeManage: boolean
  onCreate?: () => void
  onDiscover?: () => void
}) {
  const {
    mobileHome,
    homeScope,
    pageMeta,
    onPageIndex,
    searchQuery,
    setSearchQuery,
    searchOpen,
    setHomeSearchOpen,
    categoryBrowse,
    setCategoryBrowseMode,
    onHostScan,
    onOpenChat,
    onEnterHomeManage,
    homeManage,
    onCreate,
    onDiscover,
  } = props

  return (
    <div
      className={`home-bottom-stack${mobileHome ? ' home-bottom-stack--with-dock' : ''}`}
    >
      <HomePagerChrome
        mobileSearchRef={props.mobileSearchRef}
        scope={homeScope}
        pageCount={pageMeta.pageCount}
        pageIndex={pageMeta.pageIndex}
        onPageIndex={onPageIndex}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        searchOpen={searchOpen}
        onSearchOpenChange={setHomeSearchOpen}
        categoryBrowse={categoryBrowse || loadHomeBrowseMode() === 'category'}
        onCategoryBrowseChange={setCategoryBrowseMode}
        onScan={onHostScan}
        hideToolIcons={mobileHome}
      />
      {mobileHome ? (
        <HomeChatDock
          appMenuOpen={props.appMenuOpen}
          onEnterHomeManage={onEnterHomeManage}
          hideManageApps={homeManage}
          onOrganizeApps={
            homeManage && isHomeCustomizeAvailable()
              ? () => requestHomeCustomize({ surface: 'home' })
              : undefined
          }
          onCreateApp={onCreate}
          onDiscover={onDiscover}
          onScan={onHostScan}
          onOpenChat={onOpenChat}
          searchOpen={searchOpen}
          onSearchOpenChange={setHomeSearchOpen}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          categoryBrowse={categoryBrowse || loadHomeBrowseMode() === 'category'}
          onCategoryBrowseChange={setCategoryBrowseMode}
        />
      ) : null}
    </div>
  )
}
