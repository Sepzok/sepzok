import type { RefObject } from 'react'
import { LibraryAppsSearchPanel } from '../../components/LibraryAppsSearch'

/** Inline search bar over the library shelf (apps and chats). Does not replace the list. */
export function LibraryViewAppsSearchOverlay({
  paneActive = true,
  searchOpen,
  showingDetail,
  showingPermissions,
  searchQuery,
  setSearchQuery,
  closeSearch,
  searchInputRef,
}: {
  paneActive?: boolean
  searchOpen: boolean
  showingDetail: boolean
  showingPermissions: boolean
  searchQuery: string
  setSearchQuery: (q: string) => void
  closeSearch: () => void
  searchInputRef: RefObject<HTMLInputElement | null>
}) {
  if (!searchOpen || showingDetail || showingPermissions) return null

  return (
    <LibraryAppsSearchPanel
      open={searchOpen}
      active={paneActive}
      query={searchQuery}
      onQueryChange={setSearchQuery}
      onClose={closeSearch}
      inputRef={searchInputRef}
    />
  )
}
