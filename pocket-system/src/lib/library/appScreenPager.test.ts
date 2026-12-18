import { readLibraryCss } from '../../../scripts/lib/read-styles-source.mjs'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readInUseHomeViewSource } from '../../views/home/readInUseHomeViewSource.mjs'
import {
  APP_SCREEN_COLS,
  APP_SCREEN_DOTS_H,
  APP_SCREEN_FALLBACK_ROW_H,
  APP_SCREEN_FALLBACK_ROWS,
  APP_SCREEN_MIN_ROWS,
  APP_SCREEN_PAD_BOTTOM,
  APP_SCREEN_PAD_TOP,
  APP_SCREEN_PAD_Y,
  APP_SCREEN_ROW_GAP,
  APP_SCREEN_ICON_SIZE,
  APP_SCREEN_IME_SHRINK_PX,
  HOME_PAGER_CHROME_H,
  appScreenCols,
  appScreenContentHeight,
  appScreenIndexForCellId,
  appScreenNeighbors,
  appScreenPageSize,
  buildAppScreenCells,
  buildNamedAppScreenApps,
  clampAppScreenIndex,
  cycleAppScreenIndex,
  defaultAppScreenIndex,
  measureAppScreenRows,
  pagerCommitNeedsIdleUnlock,
  sortAppsOldestFirst,
  paginateAppScreenCells,
  remainingPagerHeight,
  rememberHomeAppScreenPageSize,
  peekHomeAppScreenPageSize,
  resolveAppScreenPageIndex,
  resolveAppScreenPagingLayout,
  resolveStablePagerViewportH,
} from './appScreenPager.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('app screen pager math', () => {
  it('puts older apps in front and the draft last', () => {
    assert.deepEqual(
      sortAppsOldestFirst([
        { id: 'new', createdAt: 30 },
        { id: 'old', createdAt: 10 },
        { id: 'mid', createdAt: 20 },
      ]).map((app) => app.id),
      ['old', 'mid', 'new'],
    )
    const cells = buildAppScreenCells({
      draft: { id: 'd1', name: '草稿' },
      includeDraft: true,
      apps: [
        { id: 'b', createdAt: 20 },
        { id: 'a', createdAt: 10 },
      ],
    })
    assert.deepEqual(
      cells.map((cell) => cell.id),
      ['a', 'b', 'draft'],
    )
    assert.equal(
      buildAppScreenCells({
        draft: { id: 'd1', name: '草稿' },
        includeDraft: false,
        apps: [{ id: 'a' }],
      }).length,
      1,
    )
    assert.deepEqual(
      buildAppScreenCells({
        includeDraft: false,
        apps: [
          { id: 'ready', createdAt: 10 },
          { id: 'talk', createdAt: 20, createPending: true },
        ],
      }).map((cell) => cell.id),
      ['ready'],
    )
    assert.deepEqual(
      buildAppScreenCells({
        includeDraft: false,
        apps: [{ id: 'talk', createdAt: 20, createPending: true }],
      }),
      [],
    )
    assert.deepEqual(
      buildAppScreenCells({
        includeDraft: false,
        apps: [
          { id: 'ready', name: '记账本', createdAt: 10 },
          { id: 'untitled', name: 'Untitled app', createdAt: 20 },
        ],
      }).map((cell) => cell.id),
      ['ready'],
    )
    assert.deepEqual(
      buildAppScreenCells({
        includeDraft: false,
        apps: [
          { id: 'ready', name: '记账本', createdAt: 10 },
          {
            id: 'pinned',
            name: '单位转换器',
            createdAt: 20,
          },
        ],
      }).map((cell) => cell.id),
      ['ready', 'pinned'],
    )
    assert.deepEqual(
      buildAppScreenCells({
        includeDraft: false,
        apps: [
          {
            id: 'placeholder',
            name: '未命名应用',
            createdAt: 20,
            lastOpenedAt: 30,
          },
        ],
      }).map((cell) => cell.id),
      ['placeholder'],
    )
  })

  it('keeps at least one row and falls back before the shelf is measured', () => {
    assert.equal(
      measureAppScreenRows({ viewportH: 40, rowH: 112 }),
      APP_SCREEN_MIN_ROWS,
    )
    assert.equal(
      measureAppScreenRows({ viewportH: 0, rowH: 112 }),
      APP_SCREEN_FALLBACK_ROWS,
    )
    assert.equal(measureAppScreenRows({ viewportH: 520, rowH: 112 }), 4)
    assert.equal(appScreenPageSize(3), 3 * APP_SCREEN_COLS)
    // Desktop home is a phone launcher — still 4 columns, not wide 6.
    assert.equal(appScreenCols(), APP_SCREEN_COLS)
  })

  it('fits N rows by cell+gap+both paddings, not one extra clipped row', () => {
    const rowH = 112
    const chrome = APP_SCREEN_DOTS_H + APP_SCREEN_PAD_Y - APP_SCREEN_ROW_GAP
    assert.equal(measureAppScreenRows({ viewportH: 4 * rowH + chrome, rowH }), 4)
    assert.equal(
      measureAppScreenRows({ viewportH: 4 * rowH + chrome - 1, rowH }),
      3,
    )
    assert.equal(measureAppScreenRows({ viewportH: 471, rowH }), 3)
    assert.equal(
      measureAppScreenRows({ viewportH: 400, rowH: 94, dotsH: 16 }),
      3,
    )
    assert.equal(
      measureAppScreenRows({ viewportH: 400, rowH: 94, dotsH: APP_SCREEN_DOTS_H }),
      3,
    )
  })

  it('fits the measured 390×844 apps page without leaving a vacant row', () => {
    const rowH = 78 + APP_SCREEN_ROW_GAP
    assert.equal(rowH, APP_SCREEN_FALLBACK_ROW_H)
    assert.equal(
      measureAppScreenRows({ viewportH: 728, rowH, dotsH: 16 }),
      7,
    )
    assert.equal(
      measureAppScreenRows({ viewportH: 609, rowH, dotsH: 16 }),
      6,
    )
    assert.equal(
      measureAppScreenRows({ viewportH: 728, rowH: 112, dotsH: 16 }),
      6,
    )
  })

  it('keeps CSS grid padding and gap aligned with the row math', () => {
    const css = readLibraryCss()
    assert.match(
      css,
      /\.apps-icon-grid\s*\{[^}]*padding:\s*16px 12px 8px/,
    )
    assert.match(css, /\.apps-icon-grid\s*\{[^}]*gap:\s*12px 8px/)
    assert.match(
      css,
      /\.apps-screen-pane \.apps-icon-grid[\s\S]*?padding-bottom:\s*8px/,
    )
    assert.match(css, /--apps-screen-dots-h, 32px/)
    assert.match(
      css,
      /\.apps-screen-dots\s*\{[^}]*min-height:\s*0/,
    )
    assert.match(
      css,
      /\.apps-screen-dots\s*\{[^}]*max-height:\s*var\(--apps-screen-dots-h/,
    )
    assert.match(
      css,
      /\.apps-screen-dots\s*\{[^}]*align-items:\s*flex-end/,
    )
    assert.match(
      css,
      /\.apps-screen-dot\s*\{[^}]*min-height:\s*0/,
    )
    assert.doesNotMatch(
      css,
      /\.apps-screen-dots\s*\{[^}]*position:\s*absolute/,
    )
    assert.match(
      css,
      /\.apps-screen-pager\s*\{[^}]*display:\s*flex/,
    )
    assert.match(
      css,
      /\.apps-screen-pager\s*\{[^}]*flex-direction:\s*column/,
    )
    assert.match(
      css,
      /\.apps-screen-track\s*\{[^}]*flex:\s*1 1 auto/,
    )
    assert.match(
      css,
      /\.apps-screen-track\s*\{[^}]*min-height:\s*0/,
    )
    assert.doesNotMatch(
      css,
      /\.apps-screen-track\s*\{[^}]*height:\s*calc\(100%/,
    )
    assert.equal(APP_SCREEN_DOTS_H, 32)
    assert.equal(APP_SCREEN_PAD_TOP, 16)
    assert.equal(APP_SCREEN_PAD_BOTTOM, 8)
    assert.equal(APP_SCREEN_PAD_Y, 24)
    assert.equal(APP_SCREEN_ROW_GAP, 12)
    assert.equal(APP_SCREEN_FALLBACK_ROW_H, 90)
    assert.equal(APP_SCREEN_ICON_SIZE, 56)
    assert.equal(APP_SCREEN_FALLBACK_ROW_H, 78 + APP_SCREEN_ROW_GAP)
    assert.doesNotMatch(css, /contain-intrinsic-size:\s*88px 96px/)
    assert.match(
      css,
      /(?:^|\n)\.host-page\s*\{[^}]*padding-bottom:\s*8px/,
    )
    assert.doesNotMatch(
      css,
      /(?:^|\n)\.host-page\s*\{[^}]*--bottom-nav-h/,
    )
    assert.match(
      css,
      /\.library-store\.host-page\s*\{[^}]*padding-bottom:\s*8px/,
    )
    const homeCss = readFileSync(
      join(here, '../../styles/in-use-home.css'),
      'utf8',
    )
    const homeView = readInUseHomeViewSource()
    assert.match(homeView, /host-page in-use-home/)
    assert.doesNotMatch(homeCss, /--bottom-nav-h/)
    assert.doesNotMatch(
      homeCss,
      /padding-bottom:\s*calc\([^)]*--safe-bottom/,
    )
    assert.match(
      css,
      /\.apps-icon-name\s*\{[^}]*color:\s*var\(--color-text\)/,
    )
    assert.match(
      css,
      /\.apps-icon-name\s*\{[^}]*display:\s*block/,
    )
    assert.match(
      css,
      /\.store-row-title\s*\{[^}]*color:\s*var\(--glass-ink\)/,
    )
    assert.doesNotMatch(
      css,
      /\.library-store\.host-page\s*\{[^}]*--bottom-nav-h/,
    )
  })

  it('fills leftover manage height like home; icons shrink only on the library grid', () => {
    const css = readLibraryCss()
    const homeCss = readFileSync(
      join(here, '../../styles/in-use-home.css'),
      'utf8',
    )
    const shelf = readFileSync(
      join(here, '../../views/library/LibraryAppsShelf.tsx'),
      'utf8',
    )
    const homeView = readInUseHomeViewSource()
    const iconCell = readFileSync(
      join(here, '../../components/LibraryAppsIconCell.tsx'),
      'utf8',
    )
    assert.match(
      css,
      /\.library-store\.host-page\s*\{[^}]*display:\s*flex[^}]*flex-direction:\s*column/,
    )
    assert.match(
      css,
      /\.library-apps-body\s*\{[^}]*flex:\s*1[^}]*min-height:\s*0/,
    )
    assert.match(
      css,
      /\.library-store\.host-page \.store-shelf\s*\{[^}]*flex:\s*1[^}]*min-height:\s*0/,
    )
    assert.match(
      css,
      /\.library-store\.host-page \.apps-screen-pager\s*\{[^}]*flex:\s*1[^}]*min-height:\s*0/,
    )
    assert.match(
      homeCss,
      /\.in-use-home--launcher \.apps-screen-pager,[\s\S]*?flex:\s*1/,
    )
    assert.doesNotMatch(css, /\.library-store \.apps-icon-grid\s*\{[^}]*gap:/)
    assert.doesNotMatch(css, /\.icon-reposition \.apps-icon-grid\s*\{[^}]*gap:/)
    assert.match(css, /(?:^|\n)\.apps-icon-grid\s*\{[^}]*gap:\s*12px 8px/)
    assert.doesNotMatch(
      css,
      /\.library-store\.host-page\s*\{[^}]*align-content:\s*start/,
    )
    assert.doesNotMatch(
      css,
      /\.library-store\.host-page \.apps-screen-pager\s*\{[^}]*height:\s*(?:100%|calc\(100%)/,
    )
    assert.match(shelf, /className="library-apps-body"/)
    assert.match(shelf, /size=\{APP_SCREEN_ICON_SIZE\}/)
    assert.match(homeView, /size=\{APP_SCREEN_ICON_SIZE\}/)
    assert.match(iconCell, /size = APP_SCREEN_ICON_SIZE/)
    assert.doesNotMatch(shelf, /size=\{52\}/)
    assert.doesNotMatch(homeView, /size=\{52\}/)
    assert.equal(
      measureAppScreenRows({ viewportH: 680, rowH: 94, dotsH: 0 }),
      7,
    )
    assert.ok(
      measureAppScreenRows({ viewportH: 580, rowH: 86, dotsH: 0 }) >= 5,
    )
    assert.equal(measureAppScreenRows({ viewportH: 240, rowH: 94 }), 2)
  })

  it('pages the full list and clamps after a shorter filter', () => {
    const pages = paginateAppScreenCells(
      ['d', 'a', 'b', 'c', 'e', 'f', 'g', 'h', 'i'],
      4,
    )
    assert.equal(pages.length, 3)
    assert.deepEqual(pages[0], ['d', 'a', 'b', 'c'])
    assert.deepEqual(pages[2], ['i'])
    assert.equal(clampAppScreenIndex(4, 2), 1)
    assert.equal(clampAppScreenIndex(-1, 2), 0)
    assert.equal(clampAppScreenIndex(0, 0), 0)
    assert.equal(defaultAppScreenIndex(0), 0)
    assert.equal(defaultAppScreenIndex(1), 0)
    assert.equal(defaultAppScreenIndex(3), 2)
    assert.equal(
      appScreenIndexForCellId(
        [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }, { id: 'e' }],
        4,
        'e',
      ),
      1,
    )
    assert.equal(appScreenIndexForCellId([{ id: 'a' }], 4, 'missing'), null)
    assert.equal(
      resolveAppScreenPageIndex({
        pageCount: 4,
        userPageIndex: 0,
        focusIndex: 2,
      }),
      0,
    )
    assert.equal(
      resolveAppScreenPageIndex({
        pageCount: 4,
        userPageIndex: 3,
        focusIndex: 0,
      }),
      3,
    )
    assert.equal(
      resolveAppScreenPageIndex({
        pageCount: 4,
        userPageIndex: null,
        focusIndex: 2,
      }),
      2,
    )
    assert.equal(
      resolveAppScreenPageIndex({
        pageCount: 4,
        userPageIndex: 1,
        focusIndex: null,
      }),
      1,
    )
    assert.equal(
      resolveAppScreenPageIndex({
        pageCount: 3,
        userPageIndex: null,
        focusIndex: null,
      }),
      2,
    )
  })

  it('cycles neighbors for follow-finger peek, not a one-screen wrap', () => {
    assert.deepEqual(appScreenNeighbors(0, 1), { before: null, after: null })
    assert.deepEqual(appScreenNeighbors(0, 3), { before: 2, after: 1 })
    assert.deepEqual(appScreenNeighbors(2, 3), { before: 1, after: 0 })
    assert.equal(cycleAppScreenIndex(0, -1, 3), 2)
    assert.equal(cycleAppScreenIndex(2, 1, 3), 0)
    assert.equal(cycleAppScreenIndex(0, 1, 1), 0)
  })

  it('unlocks settle when the resolved page would not move after commit', () => {
    assert.equal(pagerCommitNeedsIdleUnlock(1, 1), true)
    assert.equal(pagerCommitNeedsIdleUnlock(1, 2), false)
    const current = 2
    const nextUser = cycleAppScreenIndex(current, 1, 3)
    assert.equal(nextUser, 0)
    assert.equal(
      pagerCommitNeedsIdleUnlock(
        current,
        resolveAppScreenPageIndex({
          pageCount: 3,
          userPageIndex: nextUser,
          focusIndex: null,
        }),
      ),
      false,
    )
    assert.equal(
      pagerCommitNeedsIdleUnlock(
        0,
        resolveAppScreenPageIndex({
          pageCount: 1,
          userPageIndex: 0,
          focusIndex: null,
        }),
      ),
      true,
    )
  })

  it('fits a full last row when dummy apps overflow one screen', () => {
    const viewportH = 400
    const rowH = 94
    const rows = measureAppScreenRows({
      viewportH,
      rowH,
      dotsH: APP_SCREEN_DOTS_H,
    })
    const pageSize = appScreenPageSize(rows)
    assert.ok(pageSize >= APP_SCREEN_COLS)
    const used = appScreenContentHeight({ rows, rowH })
    assert.ok(used <= viewportH - APP_SCREEN_DOTS_H)
    assert.ok(
      appScreenContentHeight({ rows: rows + 1, rowH }) > viewportH - APP_SCREEN_DOTS_H,
    )
    const apps = buildNamedAppScreenApps(pageSize + 1)
    assert.equal(apps[0]?.name.includes('Untitled'), false)
    const cells = buildAppScreenCells({
      includeDraft: false,
      apps,
    })
    assert.equal(cells.length, pageSize + 1)
    const pages = paginateAppScreenCells(cells, pageSize)
    assert.equal(pages.length, 2)
    assert.equal(pages[0]?.length, pageSize)
    assert.equal(pages[1]?.length, 1)
    const css = readLibraryCss()
    assert.match(
      css,
      /\.apps-screen-pane \.apps-icon-grid[\s\S]*?overflow:\s*hidden/,
    )
    const pager = readFileSync(
      join(here, '../../components/LibraryAppsScreenPager.tsx'),
      'utf8',
    )
    assert.match(pager, /Math\.min\(fromHost, fromPane\)/)
    assert.doesNotMatch(css, /\.apps-screen-pane \.apps-icon-grid[\s\S]*?overflow:\s*visible/)
    // Home linked feeds onPageMeta to bottom chrome — pager must not paint a second dot row.
    assert.match(pager, /onPageMeta \? null : canPage/)
  })

  it('keeps row height when IME shrinks the pane; rotate may shrink', () => {
    const full = resolveStablePagerViewportH({
      current: 0,
      next: 580,
      width: 412,
      lastWidth: 0,
    })
    assert.deepEqual(full, { height: 580, width: 412 })
    const chromeSettle = resolveStablePagerViewportH({
      current: full.height,
      next: full.height - 60,
      width: 412,
      lastWidth: full.width,
    })
    assert.deepEqual(chromeSettle, { height: 520, width: 412 })
    assert.ok(60 < APP_SCREEN_IME_SHRINK_PX)
    const imeOpen = resolveStablePagerViewportH({
      current: full.height,
      next: 260,
      width: 412,
      lastWidth: full.width,
    })
    assert.deepEqual(imeOpen, { height: 580, width: 412 })
    const imeClosed = resolveStablePagerViewportH({
      current: imeOpen.height,
      next: 580,
      width: 412,
      lastWidth: imeOpen.width,
    })
    assert.deepEqual(imeClosed, { height: 580, width: 412 })
    const landscape = resolveStablePagerViewportH({
      current: 580,
      next: 320,
      width: 844,
      lastWidth: 412,
    })
    assert.deepEqual(landscape, { height: 320, width: 844 })
    assert.equal(
      measureAppScreenRows({ viewportH: imeOpen.height, rowH: 94 }),
      measureAppScreenRows({ viewportH: 580, rowH: 94 }),
    )
    assert.ok(measureAppScreenRows({ viewportH: 580, rowH: 94 }) >= 5)
    assert.equal(measureAppScreenRows({ viewportH: 260, rowH: 94 }), 2)
    assert.equal(resolveStablePagerViewportH({
      current: 580,
      next: 0,
      width: 412,
      lastWidth: 412,
    }).height, 580)
    const subpixel = resolveStablePagerViewportH({
      current: 580,
      next: 260,
      width: 412.4,
      lastWidth: 412,
    })
    assert.deepEqual(subpixel, { height: 580, width: 412 })
    const imeJitter = resolveStablePagerViewportH({
      current: 580,
      next: 260,
      width: 420,
      lastWidth: 412,
    })
    assert.deepEqual(imeJitter, { height: 580, width: 412 })
  })

  it('measures leftover height from the host pane, not the page head', () => {
    assert.equal(
      remainingPagerHeight({ paneTop: 100, paneHeight: 640, pagerTop: 220 }),
      520,
    )
    assert.equal(
      remainingPagerHeight({
        paneTop: 100,
        paneHeight: 640,
        pagerTop: 220,
        pagePadBottom: 80,
      }),
      440,
    )
    assert.equal(
      remainingPagerHeight({ paneTop: 100, paneHeight: 640, pagerTop: 800 }),
      0,
    )
    assert.equal(
      remainingPagerHeight({
        paneTop: 100,
        paneHeight: 640,
        pagerTop: 220,
        pagePadBottom: 8,
      }),
      512,
    )
  })

  it('peeks the remembered home page size instead of recomputing from fallback rows', () => {
    rememberHomeAppScreenPageSize(0)
    assert.equal(peekHomeAppScreenPageSize(), null)
    rememberHomeAppScreenPageSize(24)
    assert.equal(peekHomeAppScreenPageSize(), 24)
    rememberHomeAppScreenPageSize(-3)
    assert.equal(peekHomeAppScreenPageSize(), null)
  })
})

describe('app screen pager wiring', () => {
  it('pages the full filtered list with neighbor panes, not the progressive slice', () => {
    const shelf = readFileSync(
      join(here, '../../views/library/LibraryAppsShelf.tsx'),
      'utf8',
    )
    const pager = readFileSync(
      join(here, '../../components/LibraryAppsScreenPager.tsx'),
      'utf8',
    )
    const css = readLibraryCss()
    assert.match(shelf, /buildAppScreenCells/)
    assert.match(shelf, /LibraryAppsScreenPager/)
    assert.doesNotMatch(shelf, /visibleApps\.map/)
    const iconCell = readFileSync(
      join(here, '../../components/LibraryAppsIconCell.tsx'),
      'utf8',
    )
    const official = readFileSync(
      join(here, '../../components/OfficialAppsPanel.tsx'),
      'utf8',
    )
    assert.match(iconCell, /className="apps-icon-name">\{name\}/)
    assert.match(official, /className="store-row-title">\{app\.name\}/)
    assert.match(pager, /appScreenNeighbors/)
    assert.match(pager, /rowGap/)
    assert.match(pager, /observer\.observe\(cell\)/)
    assert.match(pager, /data-no-shell-pager/)
    assert.match(pager, /setPointerCapture/)
    assert.match(pager, /pointercancel/)
    assert.match(pager, /new PointerEvent\('pointercancel'/)
    assert.match(pager, /bubbles:\s*true/)
    assert.match(pager, /cancelable:\s*true/)
    assert.match(pager, /markLongPressPointerInterrupted/)
    assert.doesNotMatch(pager, /bubbles:\s*false/)
    assert.match(pager, /pendingResetRef/)
    assert.match(pager, /resolveAppScreenPageIndex/)
    // Commit settle must unlock when safeIndex will not move (focus pin / no-op).
    assert.match(pager, /pagerCommitNeedsIdleUnlock/)
    assert.match(
      pager,
      /pagerCommitNeedsIdleUnlock\(safeIndexRef\.current, nextSafe\)[\s\S]{0,80}finishIdle/,
    )
    assert.doesNotMatch(
      pager,
      /userPageIndex \?\?[\s\S]{0,80}focusIndex/,
    )
    assert.match(pager, /appScreenIndexForCellId/)
    assert.match(pager, /focusCellId/)
    assert.match(pager, /userPageIndex/)
    assert.match(pager, /resetKey/)
    assert.match(shelf, /screenResetKey/)
    assert.doesNotMatch(shelf, /paneActive \? 'on' : 'off'/)
    assert.match(pager, /rememberedViewportH/)
    assert.match(pager, /rememberedViewportWidth/)
    assert.match(pager, /rememberViewportH/)
    assert.match(pager, /resolveStablePagerViewportH/)
    assert.doesNotMatch(
      pager,
      /if \(next > 0\) setViewportH\(rememberViewportH/,
    )
    assert.match(pager, /surface = 'library'/)
    assert.match(pager, /reposition: 0/)
    assert.match(pager, /lockPageSize/)
    assert.match(pager, /rememberHomeAppScreenPageSize/)
    assert.match(pager, /surface === 'home' && pageSize > 0/)
    assert.doesNotMatch(pager, /peekHomeAppScreenPageSize/)
    const overlay = readFileSync(
      join(here, '../../views/library/IconRepositionOverlay.tsx'),
      'utf8',
    )
    assert.match(overlay, /surface="reposition"/)
    assert.doesNotMatch(overlay, /surface="home"/)
    assert.match(overlay, /pushOverlayBack/)
    assert.match(overlay, /lockPageSize=\{pageSize\}/)
    assert.match(overlay, /if \(!saveIconOrderAfterPlace/)
    const router = readFileSync(
      join(here, '../../app/AppRouter.tsx'),
      'utf8',
    )
    assert.match(router, /data-apps-screen-frame/)
    assert.match(pager, /isTrusted/)
    assert.match(pager, /shouldTreatAppScreenPagerReleaseAsSwipe/)
    assert.match(pager, /onPointerUpCapture/)
    assert.match(pager, /eatFollowingClick/)
    assert.doesNotMatch(pager, /removeEventListener\('click', eat, true\), 80\)/)
    assert.doesNotMatch(pager, /is-selecting/)
    assert.doesNotMatch(css, /\.apps-icon-grid\s*\{[^}]*z-index/)
    assert.doesNotMatch(css, /\.apps-icon-cell\s*\{[^}]*z-index/)
    assert.match(css, /\.apps-screen-pane\[data-side='after'\]/)
    assert.match(css, /\.apps-screen-pane\[data-side='before'\]/)
    assert.match(pager, /resolveAppScreenPagingLayout/)
    assert.doesNotMatch(pager, /const canPage = pagesProbe\.length > 1/)
    const homeCss = readFileSync(
      join(here, '../../styles/in-use-home.css'),
      'utf8',
    )
    assert.match(
      homeCss,
      /\.in-use-home--launcher \.apps-screen-pager\s*\{[^}]*touch-action:\s*none/,
    )
  })

  it('enables swipe (canPage) whenever fixed footer overflows into 2+ pages', () => {
    // 740px viewport with 90px rows: dotsH=0 fits 8 rows (32 cells),
    // but HOME_PAGER_CHROME_H (120px) fits 6 rows (24 cells).
    // 26 cells overflow to 2 real pages; canPage must stay true.
    const layout = resolveAppScreenPagingLayout({
      viewportH: 740,
      rowH: 90,
      rowGap: 12,
      hasFooter: true,
      footerH: HOME_PAGER_CHROME_H,
      cellCount: 26,
    })
    assert.equal(layout.dotsH, HOME_PAGER_CHROME_H)
    assert.equal(layout.pageSize, 24)
    assert.equal(layout.pageCount, 2)
    assert.equal(layout.canPage, true)

    // Category browse groups with few apps still produce multiple pages.
    const grouped = resolveAppScreenPagingLayout({
      viewportH: 740,
      rowH: 90,
      rowGap: 12,
      hasFooter: true,
      footerH: HOME_PAGER_CHROME_H,
      cellCount: 3,
      groupSizes: [1, 1, 1],
    })
    assert.equal(grouped.pageCount, 3)
    assert.equal(grouped.canPage, true)

    // Without fixed footer: single screen keeps dotsH=0 and canPage=false.
    const singleNoFooter = resolveAppScreenPagingLayout({
      viewportH: 740,
      rowH: 90,
      rowGap: 12,
      hasFooter: false,
      cellCount: 32,
    })
    assert.equal(singleNoFooter.dotsH, 0)
    assert.equal(singleNoFooter.pageCount, 1)
    assert.equal(singleNoFooter.canPage, false)

    // Overflow without fixed footer reserves dotsH and enables swipe.
    const multiNoFooter = resolveAppScreenPagingLayout({
      viewportH: 740,
      rowH: 90,
      rowGap: 12,
      hasFooter: false,
      cellCount: 33,
    })
    assert.equal(multiNoFooter.dotsH, APP_SCREEN_DOTS_H)
    assert.equal(multiNoFooter.pageCount, 2)
    assert.equal(multiNoFooter.canPage, true)
  })
})
