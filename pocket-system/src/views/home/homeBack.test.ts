import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  handleHomeSystemBack,
  registerHomeBackHandler,
  type HomeSystemBackState,
} from './homeBack.ts'

function baseState(
  overrides: Partial<HomeSystemBackState> = {},
): HomeSystemBackState {
  return {
    searchOpen: false,
    searchQuery: '',
    categoryBrowse: false,
    homeManage: false,
    manageSelectMode: false,
    closeSearch: () => {},
    closeCategoryBrowse: () => {},
    exitManageSelectMode: () => {},
    exitManage: () => {},
    ...overrides,
  }
}

describe('homeBack', () => {
  it('closes search when searchOpen is true instead of exiting host', () => {
    let closed = 0
    let exited = 0
    const handled = handleHomeSystemBack(
      baseState({
        searchOpen: true,
        closeSearch: () => {
          closed += 1
        },
        exitManage: () => {
          exited += 1
        },
      }),
    )
    assert.equal(handled, true)
    assert.equal(closed, 1)
    assert.equal(exited, 0)
  })

  it('closes search when searchQuery is non-empty', () => {
    let closed = 0
    const handled = handleHomeSystemBack(
      baseState({
        searchQuery: '记账',
        closeSearch: () => {
          closed += 1
        },
      }),
    )
    assert.equal(handled, true)
    assert.equal(closed, 1)
  })

  it('exits category browse mode when categoryBrowse is true', () => {
    let closedCategory = 0
    const handled = handleHomeSystemBack(
      baseState({
        categoryBrowse: true,
        closeCategoryBrowse: () => {
          closedCategory += 1
        },
      }),
    )
    assert.equal(handled, true)
    assert.equal(closedCategory, 1)
  })

  it('exits manage multi-select before exiting manage apps', () => {
    let homeManage = true
    let manageSelectMode = true
    const run = () =>
      handleHomeSystemBack(
        baseState({
          homeManage,
          manageSelectMode,
          exitManageSelectMode: () => {
            manageSelectMode = false
          },
          exitManage: () => {
            homeManage = false
          },
        }),
      )

    assert.equal(run(), true)
    assert.equal(manageSelectMode, false)
    assert.equal(homeManage, true)

    assert.equal(run(), true)
    assert.equal(homeManage, false)

    assert.equal(run(), false)
  })

  it('unwinds search -> categoryBrowse -> manageSelectMode -> homeManage in order', () => {
    let searchOpen = true
    let searchQuery = 'abc'
    let categoryBrowse = true
    let homeManage = true
    let manageSelectMode = true
    const run = () =>
      handleHomeSystemBack(
        baseState({
          searchOpen,
          searchQuery,
          categoryBrowse,
          homeManage,
          manageSelectMode,
          closeSearch: () => {
            searchOpen = false
            searchQuery = ''
          },
          closeCategoryBrowse: () => {
            categoryBrowse = false
          },
          exitManageSelectMode: () => {
            manageSelectMode = false
          },
          exitManage: () => {
            homeManage = false
          },
        }),
      )

    assert.equal(run(), true)
    assert.equal(searchOpen, false)
    assert.equal(searchQuery, '')
    assert.equal(categoryBrowse, true)

    assert.equal(run(), true)
    assert.equal(categoryBrowse, false)
    assert.equal(manageSelectMode, true)

    assert.equal(run(), true)
    assert.equal(manageSelectMode, false)
    assert.equal(homeManage, true)

    assert.equal(run(), true)
    assert.equal(homeManage, false)

    assert.equal(run(), false)
  })

  it('returns false on plain home so system back can exit host', () => {
    const handled = handleHomeSystemBack(
      baseState({
        closeSearch: () => {
          assert.fail('should not close search')
        },
        closeCategoryBrowse: () => {
          assert.fail('should not close category browse')
        },
        exitManageSelectMode: () => {
          assert.fail('should not exit select mode')
        },
        exitManage: () => {
          assert.fail('should not exit manage')
        },
      }),
    )
    assert.equal(handled, false)
  })

  it('registers and unregisters __sepzokHomeBack without clobbering a newer handler', () => {
    const target: { __sepzokHomeBack?: () => boolean } = {}
    const h1 = () => true
    const h2 = () => false
    const un1 = registerHomeBackHandler(
      h1,
      target as Window & { __sepzokHomeBack?: () => boolean },
    )
    assert.equal(target.__sepzokHomeBack, h1)

    const un2 = registerHomeBackHandler(
      h2,
      target as Window & { __sepzokHomeBack?: () => boolean },
    )
    assert.equal(target.__sepzokHomeBack, h2)

    un1()
    assert.equal(target.__sepzokHomeBack, h2)

    un2()
    assert.equal(target.__sepzokHomeBack, undefined)
  })

  it('wires __sepzokHomeBack in InUseHomeViewBody and pushOverlayBack in floating menus/search/panels', () => {
    const read = (rel: string) =>
      readFileSync(new URL(rel, import.meta.url), 'utf8')

    const homeBody = read('./InUseHomeViewBody.tsx')
    assert.match(homeBody, /registerHomeBackHandler/)
    assert.match(homeBody, /handleHomeSystemBack/)

    const chatDock = read('../../components/HomeChatDock.tsx')
    assert.match(chatDock, /pushOverlayBack\([\s\S]*?'home-chat-options'/)

    const actionMenu = read('../../components/ActionMenu.tsx')
    assert.match(actionMenu, /pushOverlayBack\([\s\S]*?'action-menu'/)

    const librarySearch = read('../../components/LibraryAppsSearch.tsx')
    assert.match(librarySearch, /pushOverlayBack\(/)

    const libraryView = read('../LibraryView.tsx')
    assert.match(libraryView, /pushOverlayBack\([\s\S]*?'library-select-mode'/)

    const plusPanel = read('../../components/StudioComposerPlusPanel.tsx')
    assert.match(plusPanel, /pushOverlayBack\([\s\S]*?'studio-composer-plus'/)

    const footConfirm = read('../studio/CreateFootConfirm.tsx')
    assert.match(
      footConfirm,
      /pushOverlayBack\([\s\S]*?'studio-create-foot-confirm'/,
    )
  })
})
