import { readInUseHomeCss, readLibraryCss } from '../../../scripts/lib/read-styles-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { readLibraryViewSource } from '../../../scripts/lib/read-app-source.mjs'

const here = dirname(fileURLToPath(import.meta.url))

import { readInUseHomeViewSource } from './readInUseHomeViewSource.mjs'

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}

describe('manage chrome', () => {
  const doneCss = read('../../styles/library-apps-done.css')
  const homeView = readInUseHomeViewSource()
  const homeCss = readInUseHomeCss()
  const iconCell = read('../../components/LibraryAppsIconCell.tsx')
  const shelf = read('../library/LibraryAppsShelf.tsx')
  const listRow = read('../library/AppListRow.tsx')
  const pick = read('../../components/AppPickOverlay.tsx')
  const libCss = readLibraryCss()
  const searchCss = read('../../styles/library-search.css')

  it('withdraws the fixed input slot until the app menu closes', () => {
    assert.match(homeView, /appMenuOpen=\{Boolean\(manage\?\.sheetOpen\)\}/)
    assert.match(read('InUseHomeBottomChrome.tsx'), /appMenuOpen=\{props.appMenuOpen\}/)
    assert.match(read('../../components/HomeChatDock.tsx'), /\[searchOpen, onOrganizeApps, appMenuOpen\]/)
  })

  it('apps page has one Done control in the head, accent text, no mode toggle', () => {
    const lib = readLibraryViewSource()
    assert.match(lib, /data-testid="library-apps-done"/)
    assert.match(lib, /onDone=\{leaveLibrary\}/)
    assert.match(lib, /onClick=\{onDone\}/)
    assert.match(lib, /library\.apps\.done/)
    assert.doesNotMatch(lib, /SessionManageButton/)
    assert.doesNotMatch(lib, /aria-pressed=\{manage\}/)
    assert.match(doneCss, /\.library-apps-done-btn\s*\{[^}]*color:\s*var\(--color-accent\)/s)
    assert.match(doneCss, /\.library-apps-done-btn\s*\{[^}]*font-size:\s*0\.9375rem/s)
    assert.match(doneCss, /\.library-apps-done-btn::before\s*\{/)
    assert.match(
      doneCss,
      /\.library-apps-done-btn\s*\{[^}]*white-space:\s*nowrap[^}]*flex-shrink:\s*0/s,
    )
    assert.doesNotMatch(doneCss, /min-height:\s*44px/)
  })

  it('home enters in-place manage from the dock; does not open the apps library page', () => {
    const dock = read('../../components/HomeChatDock.tsx')
    const session = read('./HomeManageSession.tsx')
    assert.match(homeView, /is-home-manage/)
    assert.match(homeView, /subscribeHomeManage|readHomeManage/)
    assert.match(homeView, /onEnterHomeManage/)
    assert.match(homeView, /HomeManageSession/)
    assert.match(session, /data-testid="home-manage-done"/)
    assert.match(session, /data-testid="home-manage-multi-select"/)
    assert.match(session, /data-testid="home-manage-toggle-categories"/)
    assert.match(session, /data-testid="home-manage-archived-chip"/)
    assert.doesNotMatch(session, /wireAppsSurfaceMoreItems|ActionMenu|PlusIcon/)
    assert.match(session, /buildOrganizeAppActionSheetItems/)
    assert.match(dock, /data-testid="home-chat-dock-organize"/)
    assert.match(dock, /onOrganizeApps/)
    assert.doesNotMatch(dock, /onToggleManage|home-chat-dock-done/)
    assert.match(dock, /onEnterHomeManage/)
    assert.match(dock, /data-testid="home-chat-dock-manage"/)
    assert.match(dock, /onCreateApp/)
    assert.match(dock, /data-testid="home-chat-dock-create"/)
    assert.match(
      dock,
      /data-testid="home-chat-dock-manage"[\s\S]*data-testid="home-chat-dock-create"[\s\S]*data-testid="home-chat-dock-discover"[\s\S]*data-testid="home-chat-dock-scan"[\s\S]*data-testid="home-chat-dock-settings"/,
    )
    assert.match(dock, /\{onScan \? \(/)
    assert.match(homeView, /onCreateApp=\{onCreate\}/)
    assert.doesNotMatch(dock, /onOpenApps/)
    const swipe = read('../../app/HostSwipePage.tsx')
    assert.match(
      swipe,
      /onHostScan=\{homeHostScanAvailable\(\) \? handleHostScan : undefined\}/,
    )
    assert.match(swipe, /enterHomeManage/)
    assert.doesNotMatch(
      swipe,
      /onOpenApps=\{\(\) => openLibrary\('mine-apps'\)\}/,
    )
    const store = read('../../lib/library/homeManage.ts')
    assert.match(store, /export function enterHomeManage/)
    assert.match(store, /export function exitHomeManage/)
  })

  it('opens mobile search directly from the pager and returns focus after exit', () => {
    const pager = read('../../components/HomePagerChrome.tsx')
    const dock = read('../../components/HomeChatDock.tsx')
    assert.match(pager, /showShortcut = hideToolIcons && !searchOpen/)
    assert.match(pager, /showShortcut \? \([\s\S]*data-testid="home-chat-dock-search"[\s\S]*onSearchOpenChange\(true\)/)
    assert.doesNotMatch(dock, /data-testid="home-chat-dock-search"/)
    assert.match(homeView, /wasSearching\.current && !searchOpen && paneActive[\s\S]*mobileSearchRef\.current\?\.focus/)
    assert.match(dock, /event\.nativeEvent\.isComposing/)
    assert.match(dock, /setSearchQuery\(''\)\s*searchInputRef\.current\?\.focus/)
    const flow = read('../../../e2e/guided-docs/flows/home-inuse/index.js')
      .split('search: defineActions(')[1].split('scan: defineActions(')[0]
    assert.doesNotMatch(flow, /home-chat-dock-options/)
    assert.match(flow, /home-chat-dock-search-cancel/)
  })

  it('retains the leading reserve but closes and removes empty DSH menus', () => {
    const dock = read('../../components/HomeChatDock.tsx')
    assert.match(dock, /hasOptions = Boolean\(appActions \|\| otherActions \|\| infoChrome\)/)
    assert.match(dock, /menuOpen = menuRequested && hasOptions/)
    assert.match(dock, /if \(!hasOptions\) setMenuOpen\(false\)/)
    assert.match(dock, /className="home-chat-dock-leading"[^>]*>\s*\{hasOptions \? \([\s\S]*home-chat-dock-options/)
  })

  it('keeps mobile page targets intact and reveals the current page inside the strip', () => {
    const pager = read('../../components/HomePagerChrome.tsx')
    assert.match(homeCss, /\.home-bottom-stack--with-dock \.apps-screen-dot\s*\{[^}]*flex: 0 0 16px/)
    assert.match(homeCss, /\.home-bottom-stack--with-dock \.home-pager-chrome-dots\s*\{[^}]*overflow-x: auto/)
    assert.match(pager, /new ResizeObserver\(revealPage\)/)
    assert.match(pager, /strip\.scrollLeft = right - strip\.clientWidth/)
    assert.match(pager, /strip\.scrollWidth > strip\.clientWidth\) event\.stopPropagation\(\)/)
  })

  it('dock row ends are one pair: options left, camera right, same 44px button', () => {
    const dock = read('../../components/HomeChatDock.tsx')
    assert.match(dock, /data-testid="home-chat-dock-options"/)
    assert.match(dock, /data-testid="home-chat-dock-camera"/)
    assert.match(dock, /home-chat-dock-trailing/)
    // Camera is gated like every media entry: no file plugin, no button.
    assert.match(dock, /mediaEntryOn/)
    assert.match(dock, /takeHomeChatPhoto/)
    assert.match(
      homeCss,
      /\.home-chat-dock-options\s*\{[^}]*width:\s*44px[^}]*min-height:\s*44px/s,
    )
    assert.match(
      homeCss,
      /\.home-chat-dock-leading,\s*\.home-chat-dock-trailing\s*\{[^}]*flex:\s*0 0 44px/s,
    )
    // The photo reaches the conversation through the shared draft, not through
    // the home strip's own state (which the sheet opening would throw away).
    const root = read('../../components/RootHostChatComposer.tsx')
    assert.match(root, /sharedImages/)
    assert.match(root, /allowMedia=\{allowMedia && !homeStrip\}/)
    const camera = read('../../lib/mobile/homeChatCamera.ts')
    assert.match(camera, /updateHostChatDraftImages/)
    const swipe = read('../../app/HostSwipePage.tsx')
    assert.match(swipe, /onOpenChat=\{openVoiceChat\}/)
  })

  it('home manage no longer mounts the retired widget cell', () => {
    assert.doesNotMatch(homeView, /HomeWidgetCell|HomeWidgetPager|HomeWidgetFrame/)
    assert.doesNotMatch(homeCss, /@keyframes[^{]*jiggle/)
    assert.doesNotMatch(homeCss, /@keyframes[^{]*wiggle/)
    assert.doesNotMatch(homeView, /管理模式/)
  })

  it('library manage shows more dots; picker stays a pick', () => {
    assert.match(iconCell, /manage = false/)
    assert.match(iconCell, /className="apps-icon-more"/)
    assert.match(iconCell, /MoreDotsIcon/)
    assert.match(shelf, /manage=\{manageApps && !inspectPick\}/)
    assert.match(listRow, /host-row-manage-more/)
    assert.match(listRow, /onManage && !selectMode/)
    assert.match(listRow, /useAppIconPressGesture/)
    assert.match(listRow, /press\.onClick\(\)/)
    assert.match(listRow, /chrome\.inUse\.draftBadge/)
    assert.doesNotMatch(pick, /manage=/)
    assert.match(libCss, /\.apps-icon-more\s*\{/)
    assert.match(libCss, /\.host-row-manage-more\s*\{/)
  })

  it('home and library chrome never say 管理模式', () => {
    const libraryView = readLibraryViewSource()
    assert.doesNotMatch(homeView, /管理模式/)
    assert.doesNotMatch(libraryView, /管理模式/)
    assert.doesNotMatch(homeView, /tapMode/)
  })

  it('lets a slide revoke the home icon sheet, same as a system launcher', () => {
    const session = read('./HomeManageSession.tsx')
    assert.match(iconCell, /onPointerMove=\{press\.onPointerMove\}/)
    assert.doesNotMatch(iconCell, /useChatHold|chatHoldAppId|startChatHoldFromPointer/)
    assert.match(iconCell, /onLongPressCancel/)
    assert.doesNotMatch(homeView, /enterHomeManage\(app\.id\)/)
    assert.match(homeView, /manage\?\.openSheet\(app\.id\)/)
    assert.match(homeView, /onLongPressCancel=\{\(\) => manage\?\.closeSheet\(\)\}/)
    assert.match(homeView, /manage\?\.showChrome/)
    assert.match(session, /readPendingHomeManageSheetAppId/)
    assert.match(session, /withQuickActionRows/)
    assert.match(session, /id: `qa-\$\{action\.id\}`/)
    assert.match(session, /case 'edit':/)
    assert.match(session, /onEditApp\?\.\(app\)/)
    assert.match(session, /lockUntilPointerUp/)
    assert.match(session, /showChrome: !deferChrome/)
    assert.doesNotMatch(homeView, /setSheetAppId/)
    assert.doesNotMatch(homeView, /canPage/)
    const pager = read('../../components/LibraryAppsScreenPager.tsx')
    assert.match(pager, /new PointerEvent\('pointercancel'/)
    assert.match(pager, /bubbles:\s*true/)
    assert.match(pager, /cancelable:\s*true/)
    assert.match(pager, /shouldCancelLongPressByMove\(dx, dy\)/)
    assert.match(pager, /markLongPressPointerInterrupted\(pointerId\)/)
    assert.doesNotMatch(pager, /bubbles:\s*false/)
  })

  it('keeps the home icon pager mounted from snapshot cells', () => {
    assert.doesNotMatch(homeView, /canMount = paneActive && listsReady && bodyReady/)
    assert.doesNotMatch(homeView, /const gridReady = listsReady && bodyReady/)
    assert.doesNotMatch(homeView, /isHostListsReady/)
    assert.match(homeView, /pocketEmpty[\s\S]*<LibraryAppsScreenPager/)
    assert.match(homeView, /inert=\{!paneActive \? true : undefined\}/)
  })

  it('puts chat dock at bottom; options hold scan/settings; top is info bar', () => {
    assert.match(homeView, /HostHomeInfoBar/)
    assert.match(homeView, /HomePagerChrome/)
    assert.match(homeView, /HomeChatDock/)
    assert.doesNotMatch(homeView, /HostHomeSearchBar/)
    assert.doesNotMatch(homeView, /guestEmpty/)
    assert.match(
      homeView,
      /pocketEmpty && onRemix[\s\S]*<HomeRemixGallery onDiscover=\{onDiscover\} onSame=\{onRemix\}/,
    )
    assert.doesNotMatch(
      homeView,
      /<HomeRemixGallery[^>]*onCreate=\{onCreate\}/,
    )
    assert.match(homeView, /HomeRemixGallery/)
    assert.match(homeView, /PocketEmptyState/)
    assert.match(homeView, /home-empty-scope-chrome/)
    assert.match(homeView, /filterAppScreenCellsBySearch/)
    assert.match(homeView, /chrome\.home\.searchEmpty/)
    assert.doesNotMatch(homeView, /launcher-home-scan/)
    assert.match(homeCss, /\.host-home-info\s*\{/)
    assert.match(homeCss, /\.home-pager-chrome-bar\s*\{/)
    assert.match(homeCss, /\.home-chat-dock\s*\{/)
    assert.match(homeCss, /\.home-bottom-stack\s*\{/)
    assert.match(homeCss, /\.home-bottom-stack--with-dock\s*>\s*\.home-chat-dock/)
    assert.match(
      homeCss,
      /\.home-bottom-stack\s*\{[^}]*flex-direction:\s*column/s,
    )
    assert.match(
      homeCss,
      /\.home-chat-dock\s*\{[^}]*padding:\s*0 16px calc\(8px \+ var\(--safe-bottom,\s*0px\)\)/s,
    )
    assert.doesNotMatch(
      homeCss,
      /\.home-chat-dock\s*\{[^}]*padding:[^;]*env\(safe-area-inset-bottom/s,
    )
    assert.match(
      homeCss,
      /\.home-chat-dock-row\s*\{[^}]*border-radius:\s*var\(--glass-radius-pill\)/s,
    )
    assert.match(
      homeCss,
      /\.home-chat-dock-row\s*\{[^}]*width:\s*100%/s,
    )
    // Plate = the glass composer tokens; the wallpaper ink rules must not win.
    assert.match(
      homeCss,
      /:root \.home-chat-dock > \.home-chat-dock-row\s*\{[^}]*background:\s*var\(--glass-composer-bg\)/s,
    )
    assert.match(
      homeCss,
      /\.home-chat-dock-row\s*\{[^}]*border:\s*1px solid var\(--glass-composer-border\)/s,
    )
    assert.doesNotMatch(homeCss, /\.home-chat-dock-send\s*\{/)
    assert.match(
      homeCss,
      /\.home-chat-dock-composer-slot\s*\{[^}]*min-height:\s*44px/s,
    )
    assert.match(
      homeCss,
      /\.home-chat-dock-options\s*\{[^}]*background:\s*transparent/s,
    )
    assert.match(
      homeCss,
      /\.home-chat-dock-row\s*\{[^}]*position:\s*relative/s,
    )
    const rootChatCss = readFileSync(
      join(here, '../../components/root-host-chat-composer.css'),
      'utf8',
    )
    assert.match(rootChatCss, /\.root-host-chat--home-strip/)
    assert.match(
      rootChatCss,
      /\.root-host-chat--home-strip \.host-chat-composer\s*\{[^}]*padding:\s*0/s,
    )
    // The conversation composer sits in the sheet foot, in flow: the sheet
    // backdrop owns safe-bottom / ime-bottom, so no fixed offsets here.
    assert.match(
      rootChatCss,
      /\.root-host-chat--sheet\s*\{[^}]*position:\s*relative/s,
    )
    assert.doesNotMatch(rootChatCss, /root-host-chat--conversation/)
    // The home strip is the dock's glass row, not the conversation card dropped
    // on the home screen: no inner border/fill and no send disc of its own.
    assert.match(
      rootChatCss,
      /\.root-host-chat--home-strip \.voice-first-composer-box\s*\{[^}]*border:\s*0[\s\S]*?background:\s*transparent/s,
    )
    assert.match(
      rootChatCss,
      /\.root-host-chat--home-strip \.host-chat-composer \.host-chat-composer-send\s*\{[^}]*display:\s*none/s,
    )
    // 对话输入条是清透玻璃胶囊：外观只在共享的 voice-first-composer.css（玻璃输入底 + 细边，
    // 聚焦时柔和强调描边），底部浮层这一份只管排版，不再另画一层底。
    const composerCss = readFileSync(
      join(here, '../../components/composer/voice-first-composer.css'),
      'utf8',
    )
    assert.match(
      composerCss,
      /\.voice-first-composer-box\s*\{[^}]*background-color:\s*var\(--glass-composer-bg\)/s,
    )
    assert.match(
      composerCss,
      /\.voice-first-composer-box:focus-within[^{]*\{[^}]*--glass-accent-edge/s,
    )
    assert.doesNotMatch(
      rootChatCss,
      /\.root-host-chat--sheet \.voice-first-composer-box\s*\{[^}]*background/s,
    )
    assert.match(
      homeCss,
      /:root \.home-chat-dock \.home-chat-dock-options\s*\{[^}]*color:\s*var\(--glass-ink-placeholder\)/s,
    )
    assert.match(homeView, /home-bottom-stack/)
    assert.match(homeView, /home-bottom-stack--with-dock/)
    assert.match(homeCss, /\.home-pager-chrome-cluster\s*\{/)
    assert.match(
      homeCss,
      /\.home-pager-chrome-cluster\s*\{[^}]*background:\s*transparent/s,
    )
    assert.match(
      homeCss,
      /\.home-pager-chrome-cluster\s*\{[^}]*box-shadow:\s*none/s,
    )
    assert.match(searchCss, /\.home-pager-chrome-search-layer\s*\{/)
    assert.match(
      homeCss,
      /\.home-pager-chrome-cluster\s*\{[^}]*display:\s*flex/s,
    )
    assert.match(
      homeCss,
      /\.home-pager-chrome-mode\s*\{[^}]*display:\s*flex/s,
    )
    assert.match(
      homeCss,
      /\.home-pager-chrome-tool-btn\.text\s*\{[^}]*white-space:\s*nowrap/s,
    )
    assert.doesNotMatch(
      homeCss,
      /\.home-pager-chrome-cluster\s*\{[^}]*grid-template-columns:\s*repeat\(4, 32px\)/s,
    )
    assert.doesNotMatch(
      homeCss,
      /\.home-pager-chrome-mode\s*,\s*\.home-pager-chrome-actions\s*\{\s*display:\s*contents/,
    )
    assert.match(
      searchCss,
      /\.home-pager-chrome-search-layer\s*\{[^}]*bottom:\s*calc\(100% \+ 10px\)/s,
    )
    assert.match(
      searchCss,
      /html\.keyboard-open\s+\.home-bottom-stack:not\(\.home-bottom-stack--with-dock\)\s+\.home-pager-chrome-search-layer[\s\S]*position:\s*fixed/,
    )
    assert.match(
      searchCss,
      /html\.keyboard-open\s+\.home-bottom-stack:not\(\.home-bottom-stack--with-dock\)\s+\.home-pager-chrome-search-layer[\s\S]*--ime-bottom/,
    )
    assert.match(
      searchCss,
      /\.home-pager-chrome-search-layer\s*\{[^}]*width:\s*min\(16\.5rem/s,
    )
    assert.match(
      homeCss,
      /\.home-pager-chrome-search-tools\s*\{[^}]*pointer-events:\s*auto/s,
    )
    assert.match(searchCss, /\.home-chat-dock\[data-search-open='true'\]\s*\{/)
    assert.match(searchCss, /\.home-chat-dock-search-tools\s*\{/)
    assert.match(searchCss, /\.home-chat-dock-search-mode\s*\{/)
    assert.match(searchCss, /\.home-chat-dock-search-seg\s*\{/)
    assert.match(
      searchCss,
      /\.home-chat-dock-search\s*\{[^}]*var\(--glass-control-bg\)/s,
    )
    assert.match(
      searchCss,
      /\.home-chat-dock-search:focus-within\s*\{[^}]*outline:\s*2px solid/s,
    )
    assert.match(
      searchCss,
      /\.home-chat-dock-search-input:focus-visible\s*\{[^}]*outline:\s*none/s,
    )
    assert.doesNotMatch(
      searchCss,
      /\.home-chat-dock-search-input:focus-visible\s*\{[^}]*outline:\s*2px solid/s,
    )
    assert.match(
      searchCss,
      /\.home-chat-dock-search-mode\s*\{[^}]*display:\s*inline-flex/s,
    )
    assert.match(homeCss, /\.host-home-info-tips(?:,\s*\.host-home-info-parked)?\s*\{/)
    assert.match(
      homeCss,
      /\.host-home-info-tips(?:,\s*\.host-home-info-parked)?\s*\{[^}]*height:\s*3\.25rem/s,
    )
    assert.match(
      homeCss,
      /\.host-home-info-tips(?:,\s*\.host-home-info-parked)?\s*\{[^}]*min-height:\s*3\.25rem/s,
    )
    assert.match(
      homeCss,
      /\.host-home-info-linked-copy--with-sub\s*\{[^}]*min-height:\s*var\(--host-home-info-copy-h\)/s,
    )
    assert.doesNotMatch(
      homeCss,
      /\.host-home-info-linked-copy\s*\{[^}]*min-height:\s*var\(--host-home-info-copy-h\)/s,
    )
    assert.match(
      homeCss,
      /\.host-home-info-tip-mark\s*\{[^}]*white-space:\s*nowrap/s,
    )
    assert.match(homeCss, /\.host-home-info-tip-mark\s*\{/)
    assert.doesNotMatch(homeCss, /\.launcher-home-scan\s*\{/)
    assert.doesNotMatch(homeCss, /\.host-home-info-idle-copy\s*\{/)
    assert.doesNotMatch(homeCss, /\.host-home-info-summon\s*\{/)
    const chrome = read('../../components/HomePagerChrome.tsx')
    const dock = read('../../components/HomeChatDock.tsx')
    assert.match(chrome, /hideToolIcons/)
    assert.match(chrome, /showFloatingSearch = searchOpen && !hideToolIcons/)
    assert.match(chrome, /HostScanButton/)
    assert.match(chrome, /chrome\.home\.search/)
    assert.match(chrome, /home-pager-chrome-cluster/)
    assert.match(chrome, /home-pager-chrome-scan/)
    assert.doesNotMatch(chrome, /home-scope-mine/)
    assert.doesNotMatch(chrome, /home-scope-linked/)
    assert.doesNotMatch(chrome, /chrome\.home\.scopeMine/)
    assert.doesNotMatch(chrome, /chrome\.home\.scopeLinked/)
    assert.doesNotMatch(chrome, /deviceMenu/)
    assert.match(homeView, /publishHomeDeviceDock/)
    assert.match(chrome, /chrome\.home\.byCategory/)
    assert.match(chrome, /home-pager-chrome-tool-btn/)
    assert.match(chrome, /onSearchOpenChange\(!searchOpen\)/)
    assert.match(chrome, /pointerdown/)
    assert.match(chrome, /searchLayerRef\.current\?\.contains/)
    assert.match(chrome, /searchToggleRef\.current\?\.contains/)
    assert.match(chrome, /onSearchOpenChange\(false\)/)
    assert.doesNotMatch(chrome, /BrowseCategoryIcon/)
    assert.doesNotMatch(chrome, /BrowseChronoIcon/)
    assert.doesNotMatch(chrome, /home-pager-chrome-done-btn/)
    assert.doesNotMatch(chrome, /home-pager-chrome-mode-btn/)
    assert.doesNotMatch(chrome, /home-pager-chrome-icon-btn/)
    assert.match(dock, /data-testid="home-chat-dock-by-time"/)
    assert.match(dock, /data-testid="home-chat-dock-by-category"/)
    assert.match(dock, /home-chat-dock-search-mode/)
    assert.match(dock, /data-testid="home-chat-dock-search-input"/)
    assert.match(dock, /data-testid="home-chat-dock-search-cancel"/)
    assert.match(dock, /library\.search\.cancel/)
    assert.match(dock, /chrome\.home\.searchClear/)
    assert.match(dock, /data-search-open=\{searchOpen \? 'true' : undefined\}/)
    assert.match(dock, /\{searchOpen \? null : \(/)
    assert.match(dock, /useLayoutEffect\(/)
    assert.match(
      dock,
      /if \(searchOpen \|\| onOrganizeApps \|\| appMenuOpen\) \{\s*publishHomeChatDockSlot\(null\)/s,
    )
    assert.doesNotMatch(homeView, /InUseHomeAppsSearchBody/)
    assert.doesNotMatch(homeView, /LibraryAppsSearchExperience/)
    assert.doesNotMatch(
      dock,
      /if \(!searchOpen\) return[\s\S]{0,200}onSearchOpenChange\(false\)/,
    )
    assert.match(homeView, /setHomeSearchOpen/)
    assert.match(
      homeView,
      /const setHomeSearchOpen = \(open: boolean\) => \{[\s\S]*if \(!open\) setSearchQuery\(''\)/,
    )
    assert.match(homeView, /onSearchOpenChange=\{setHomeSearchOpen\}/)
    assert.match(homeView, /searchQuery=\{searchQuery\}/)
    assert.match(homeView, /onCategoryBrowseChange=\{setCategoryBrowseMode\}/)
    const pager = read('../../lib/library/appScreenPager.ts')
    assert.match(pager, /HOME_PAGER_CHROME_H = 120/)
    assert.match(homeCss, /\.home-pager-chrome-tool-btn\s*\{[^}]*height:\s*32px/s)
    const info = read('../../components/HostHomeInfoBar.tsx')
    assert.doesNotMatch(info, /popalReveal|host-home-info-egg/)
    assert.doesNotMatch(info, /home-info-settings/)
    assert.doesNotMatch(info, /settings-tab/)
    assert.match(info, /HOME_INFO_TIP_KEYS/)
    assert.match(info, /chrome\.home\.info\.tipLabel/)
    assert.match(info, /host-home-info-tips/)
    assert.match(info, /pageLabel/)
    assert.match(info, /host-home-info-page-label/)
    assert.match(info, /linkedChrome/)
    assert.match(info, /home-info-linked|home-info-facet/)
    assert.match(info, /buildHomeInfoFacets|defaultHomeInfoFacetIndex/)
    assert.match(info, /home-info-facet-dots/)
    assert.doesNotMatch(info, /requestMascotDockTap/)
    assert.doesNotMatch(info, /popalHint|popalOpen|popalSummon/)
    assert.match(homeCss, /\.host-home-info-page-label\s*\{/)
    assert.match(homeCss, /\.host-home-info-linked-main\s*\{/)
    assert.match(homeCss, /\.host-home-info-linked-copy--solo\s*\{/)
    assert.doesNotMatch(homeCss, /grid-template-areas:[\s\S]*'mark title'/)
    assert.match(info, /host-home-info-linked-copy--solo/)
    assert.match(info, /host-home-info-linked-copy--with-sub/)
    assert.match(info, /host-home-info-linked-sub/)
    assert.doesNotMatch(info, /\\u00a0|\\u00A0/)
    assert.doesNotMatch(info, /chrome\.home\.scopeLinked/)
    assert.doesNotMatch(info, /kindLabel/)
    assert.match(
      info,
      /sub \? \([\s\S]*host-home-info-linked-sub/,
    )
    assert.match(
      info,
      /host-home-info-linked-copy[\s\S]*host-home-info-linked-title[\s\S]*host-home-info-linked-sub/,
    )
    assert.doesNotMatch(homeView, /kindLabel/)
    assert.match(homeCss, /\.host-home-info-facet-dots\s*\{/)
    assert.match(homeView, /pageLabel=\{pagingLabel\}/)
    assert.match(homeView, /linkedChrome/)
    assert.match(homeView, /mineDeviceChrome/)
    assert.match(homeView, /onPaging=\{/)
    assert.match(homeView, /onPageIndex=\{onPageIndex\}/)
    assert.match(homeView, /showPagingLabel/)
    assert.match(homeView, /HOME_PAGING_LABEL_LINGER_MS/)
    assert.match(homeView, /chrome\.home\.pageFavorite/)
    assert.match(homeView, /chrome\.home\.pageLabelCategory/)
    assert.match(homeView, /chrome\.home\.pageLabelChrono/)
    assert.match(homeView, /locale,/)
    assert.match(homeView, /buildCategoryPageGroups/)
    const screenPager = read('../../components/LibraryAppsScreenPager.tsx')
    assert.match(screenPager, /onPaging\?:/)
    assert.match(screenPager, /reportPaging\(true/)
    assert.match(screenPager, /reportPaging\(false/)
  })

  it('splits manage actions: top multi-select/categories, dock organize, archive chip', () => {
    const session = read('./HomeManageSession.tsx')
    const bottom = read('./InUseHomeBottomChrome.tsx')
    const dock = read('../../components/HomeChatDock.tsx')
    assert.match(session, /data-testid="home-manage-multi-select"/)
    assert.match(session, /data-testid="home-manage-toggle-categories"/)
    assert.match(session, /data-testid="home-manage-archived-chip"/)
    assert.match(session, /data-testid="home-manage-organize"/)
    assert.match(session, /isHostUiMobile\(\)/)
    assert.match(session, /!mobileHome && assistantAvailable/)
    assert.doesNotMatch(session, /archivedBar|home-manage-archived-bar/)
    assert.doesNotMatch(homeView, /manage\.archivedBar/)
    assert.match(bottom, /onOrganizeApps=\{/)
    assert.match(bottom, /homeManage && isHomeCustomizeAvailable\(\)/)
    assert.match(bottom, /requestHomeCustomize\(\{ surface: 'home' \}\)/)
    assert.match(dock, /onOrganizeApps \? \(/)
    assert.match(dock, /publishHomeChatDockSlot\(null\)/)
    assert.match(
      dock,
      /if \(searchOpen \|\| onOrganizeApps \|\| appMenuOpen\) \{\s*publishHomeChatDockSlot\(null\)/,
    )
    const manageCss = read('../../styles/home-manage.css')
    const homeCss = readInUseHomeCss()
    // Chips keep one role-sized box (glass-chip tier), not label-hugging widths.
    assert.match(
      manageCss,
      /\.home-manage-category-chips \.library-category-chip\s*\{[^}]*height:\s*var\(--glass-h-chip\)[^}]*min-width:\s*var\(--glass-chip-min-width\)[^}]*max-width:\s*8rem/s,
    )
    // Secondary pills share one height; the done pill is the same height, primary fill.
    assert.match(
      manageCss,
      /\.home-manage-text-btn\s*\{[^}]*height:\s*var\(--glass-h-ghost\)[^}]*min-width:\s*3\.5rem/s,
    )
    assert.match(
      manageCss,
      /\.home-manage-chrome \.library-apps-done-btn\s*\{[^}]*background-image:\s*var\(--glass-primary-bg\)/s,
    )
    assert.match(homeCss, /\.home-chat-dock-organize\s*\{[^}]*width:\s*100%/s)
    assert.match(
      homeCss,
      /\.home-chat-dock-organize\s*\{[^}]*background-color:\s*var\(--glass-accent-soft\)/s,
    )
    assert.doesNotMatch(homeCss, /home-manage-archived-bar/)
  })

  it('renders manage overlays without home-manage flag', () => {
    assert.match(homeView, /\{manage \? manage\.overlays : null\}/)
    assert.doesNotMatch(homeView, /\{homeManage && manage \? manage\.overlays : null\}/)
  })

  it('idle app sheet offers manage apps before organize actions', () => {
    const session = read('./HomeManageSession.tsx')
    assert.match(session, /enterHomeManage\(\)/)
    assert.match(session, /chrome\.dock\.manageApps/)
    assert.match(session, /!homeManageOn/)
    assert.match(session, /enter-home-manage/)
  })

  it('library apps search keeps the shelf visible', () => {
    const libraryView = readLibraryViewSource()
    const overlay = read('../library/LibraryViewAppsSearchOverlay.tsx')
    assert.match(libraryView, /appsSearchOverlay=\{false\}/)
    assert.doesNotMatch(overlay, /LibraryAppsSearchExperience/)
    assert.match(overlay, /LibraryAppsSearchPanel/)
  })

  it('opens launcher reposition from the manage app menu', () => {
    const libraryView = readLibraryViewSource()
    assert.match(libraryView, /IconRepositionOverlay/)
    assert.match(libraryView, /library\.apps\.action\.reposition/)
    assert.match(libraryView, /case 'reposition':/)
    assert.match(libraryView, /startReposition\(app\)/)
    assert.doesNotMatch(
      libraryView,
      /className="page library-store host-page icon-reposition"/,
    )
  })

  it('shows top category chips when searching apps by category', () => {
    assert.match(homeView, /categoryPageTabs/)
    assert.match(homeView, /data-testid="home-search-category-chips"/)
    assert.match(homeView, /onClick=\{\(\) => onPageIndex\(tab\.startPage\)\}/)
  })
})
