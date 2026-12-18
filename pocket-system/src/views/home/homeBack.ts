/**
 * System back handler for the home (`scene`) surface.
 * Runs after `dismissTopOverlay()` in `useAppNavigation.ts`, so open modals /
 * action sheets / context sheets still dismiss first.
 */

export type HomeSystemBackState = {
  searchOpen: boolean
  searchQuery: string
  categoryBrowse: boolean
  homeManage: boolean
  manageSelectMode: boolean
  closeSearch: () => void
  closeCategoryBrowse: () => void
  exitManageSelectMode: () => void
  exitManage: () => void
}

export function handleHomeSystemBack(state: HomeSystemBackState): boolean {
  if (state.searchOpen || Boolean(state.searchQuery)) {
    state.closeSearch()
    return true
  }
  if (state.categoryBrowse) {
    state.closeCategoryBrowse()
    return true
  }
  if (state.homeManage && state.manageSelectMode) {
    state.exitManageSelectMode()
    return true
  }
  if (state.homeManage) {
    state.exitManage()
    return true
  }
  return false
}

type HomeBackWindow = Window & {
  __sepzokHomeBack?: () => boolean
}

export function registerHomeBackHandler(
  handler: () => boolean,
  target: HomeBackWindow | undefined = typeof window !== 'undefined'
    ? (window as HomeBackWindow)
    : undefined,
): () => void {
  if (!target) return () => {}
  target.__sepzokHomeBack = handler
  return () => {
    if (target.__sepzokHomeBack === handler) {
      delete target.__sepzokHomeBack
    }
  }
}
