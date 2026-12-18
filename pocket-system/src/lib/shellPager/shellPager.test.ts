import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { armHostFirstPaintHold, resetHostUiLane } from '../hostUiLane.ts'
import {
  DRAG_SWITCH_PX,
  PAGE_SWITCHER_AXIS_LOCK_PX,
  PAGE_SWITCHER_Y_LOCK_RATIO,
  pageSwitcherAxis,
} from './gesture.ts'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  animateShellPagerSettle,
  appScreenPagerDragPx,
  appScreenPagerWheelDeltaPx,
  applyAppScreenPagerWheelDelta,
  clampPagerDrag,
  collectShellPagerPages,
  createAppScreenPagerWheelSession,
  findShellTabById,
  hostViewPagerKey,
  isDockHostPagerKey,
  isHostLauncherAppView,
  isShellPagerHorizontalScroller,
  isSwipeableHostView,
  pagerSettleDurationMs,
  pagerVelocityPxPerS,
  PAGER_COMMIT_RATIO,
  PAGER_FLING_PX_PER_S,
  PAGER_SETTLE_MS_MAX,
  PAGER_SETTLE_MS_MIN,
  recordPagerSample,
  rememberDockPagerKey,
  seedDockPagerKeys,
  resolvePagerSettle,
  resolveShellPagerPeek,
  shellPagerNeighborPages,
  shellPagerPaneRole,
  shouldIgnoreAppScreenPagerWheel,
  shouldMountShellPagerNeighbor,
  SHELL_PAGER_BLOCK_SELECTOR,
  shellPagerSide,
  shellTabToPagerPage,
  shouldCommitShellPagerPeek,
  shouldCommitShellTabPager,
  shouldSettleHostPager,
  shouldStartAppScreenPager,
  shouldStartShellTabPager,
  shouldTreatAppScreenPagerReleaseAsSwipe,
  shouldTreatPagerReleaseAsSwipe,
} from './shellPager.ts'
import { readStyleBundle } from '../../styles/styleBundle.ts'

beforeEach(() => {
  resetHostUiLane()
})

afterEach(() => {
  resetHostUiLane()
})

const tabs = [
  { type: 'home' as const, iconKey: 'home' },
  { type: 'library' as const, iconKey: 'apps' },
  { type: 'discover' as const, iconKey: 'discover' },
  { type: 'settings' as const, iconKey: 'settings' },
]

describe('shell pager', () => {
  it('maps dock tabs to live host pages', () => {
    assert.deepEqual(shellTabToPagerPage(tabs[0]!), {
      view: 'scene',
      tabId: 'home',
    })
    assert.equal(shellTabToPagerPage(tabs[1]!).view, 'library')
    assert.deepEqual(shellTabToPagerPage({ type: 'app', appId: 'a1' }), {
      view: 'run',
      appId: 'a1',
      tabId: 'app:a1',
    })
  })

  it('peeks no host-app neighbor from the launcher home', () => {
    const left = resolveShellPagerPeek({
      dx: -(PAGE_SWITCHER_AXIS_LOCK_PX + 4),
      dy: 0,
      tabs,
      activeKey: 'home',
      recent: [],
    })
    assert.equal(shellPagerSide(-(PAGE_SWITCHER_AXIS_LOCK_PX + 4)), 'after')
    assert.equal(left, null)
    const right = resolveShellPagerPeek({
      dx: PAGE_SWITCHER_AXIS_LOCK_PX + 4,
      dy: 0,
      tabs,
      activeKey: 'home',
      recent: [],
    })
    assert.equal(right, null)
  })

  it('skips empty app and studio seats when peeking a left/right neighbor', () => {
    const mixed = [
      { type: 'home' as const },
      { type: 'app' as const, appId: 'today-workbench' },
      { type: 'library' as const },
      { type: 'studio' as const },
      { type: 'discover' as const },
      { type: 'settings' as const },
    ]
    const left = resolveShellPagerPeek({
      dx: -(PAGE_SWITCHER_AXIS_LOCK_PX + 4),
      dy: 0,
      tabs: mixed,
      activeKey: 'home',
      recent: [],
    })
    assert.equal(left, null)
    const neighbors = shellPagerNeighborPages({
      tabs: mixed,
      activeKey: 'app:today-workbench',
    })
    assert.equal(neighbors.before, null)
    assert.equal(neighbors.after, null)
  })

  it('keeps a locked sideways peek when the finger also travels vertically', () => {
    const diagonal = resolveShellPagerPeek({
      dx: -(DRAG_SWITCH_PX + 20),
      dy: DRAG_SWITCH_PX + 40,
      tabs,
      activeKey: 'home',
      recent: [{ id: 'old' }],
      axis: 'x',
    })
    const shallow = resolveShellPagerPeek({
      dx: -(DRAG_SWITCH_PX + 20),
      dy: DRAG_SWITCH_PX + 4,
      tabs,
      activeKey: 'home',
      recent: [{ id: 'old' }],
    })
    assert.equal(diagonal, null)
    assert.equal(shallow, null)
    const emptyVertical = resolveShellPagerPeek({
      dx: 8,
      dy: DRAG_SWITCH_PX + 20,
      tabs,
      activeKey: 'home',
      recent: [],
    })
    assert.equal(emptyVertical, null)
    assert.equal(shouldSettleHostPager(diagonal), false)
    assert.equal(shouldSettleHostPager(emptyVertical), false)
  })

  it('peeks a real recent app on a vertical drag', () => {
    const down = resolveShellPagerPeek({
      dx: 0,
      dy: PAGE_SWITCHER_AXIS_LOCK_PX + 4,
      tabs,
      activeKey: 'home',
      recent: [
        { id: 'now' },
        { id: 'old' },
      ],
      currentAppId: 'now',
    })
    assert.equal(down?.view, 'run')
    assert.equal(down?.appId, 'old')
    assert.ok(DRAG_SWITCH_PX > PAGE_SWITCHER_AXIS_LOCK_PX)
  })

  it('treats a fast flick without prior lock as a page swipe, not a tap', () => {
    assert.equal(
      shouldTreatPagerReleaseAsSwipe({
        locked: false,
        dx: -(PAGE_SWITCHER_AXIS_LOCK_PX + 4),
        dy: 2,
      }),
      true,
    )
    assert.equal(
      shouldTreatPagerReleaseAsSwipe({
        locked: false,
        dx: 4,
        dy: 2,
      }),
      false,
    )
    assert.equal(
      shouldTreatPagerReleaseAsSwipe({
        locked: true,
        dx: 4,
        dy: 2,
      }),
      true,
    )
    assert.equal(
      shouldTreatPagerReleaseAsSwipe({
        locked: false,
        dx: 4,
        dy: -(PAGE_SWITCHER_AXIS_LOCK_PX + 4),
      }),
      false,
    )
  })

  it('icon-screen pager starts on horizontal travel only (vertical does not page)', () => {
    const lock = PAGE_SWITCHER_AXIS_LOCK_PX + 4
    assert.equal(shouldStartAppScreenPager(-lock, 2), true)
    assert.equal(shouldStartAppScreenPager(2, -lock), false)
    assert.equal(shouldStartAppScreenPager(4, 2), false)
    // Shallow diagonal: same contract as pageSwitcherAxis (not |dx| > |dy|).
    assert.equal(shouldStartAppScreenPager(-lock, -lock - 1), true)
    assert.equal(pageSwitcherAxis(-lock, -lock - 1), 'x')
    // Strong vertical still stays with device-node snap.
    assert.equal(
      shouldStartAppScreenPager(lock, Math.ceil(lock * PAGE_SWITCHER_Y_LOCK_RATIO) + 2),
      false,
    )
    assert.equal(appScreenPagerDragPx(-40, 10), -40)
    assert.equal(appScreenPagerDragPx(10, -40), 10)
    assert.equal(appScreenPagerDragPx(40, 10), 40)
    assert.equal(
      shouldTreatAppScreenPagerReleaseAsSwipe({
        locked: false,
        dx: 4,
        dy: -lock,
      }),
      false,
    )
    assert.equal(
      shouldTreatAppScreenPagerReleaseAsSwipe({
        locked: false,
        dx: -lock,
        dy: 2,
      }),
      true,
    )
    assert.equal(
      shouldTreatAppScreenPagerReleaseAsSwipe({
        locked: false,
        dx: -lock,
        dy: -lock - 1,
      }),
      true,
    )
    assert.equal(
      shouldTreatAppScreenPagerReleaseAsSwipe({
        locked: false,
        dx: 4,
        dy: 2,
      }),
      false,
    )
    assert.equal(appScreenPagerWheelDeltaPx(40, 2), -40)
    assert.equal(appScreenPagerWheelDeltaPx(2, -40), 0)
    assert.equal(shouldIgnoreAppScreenPagerWheel({ ctrlKey: true, metaKey: false }), true)
    assert.equal(shouldIgnoreAppScreenPagerWheel({ ctrlKey: false, metaKey: true }), true)
    assert.equal(shouldIgnoreAppScreenPagerWheel({ ctrlKey: false, metaKey: false }), false)
    let wheel = createAppScreenPagerWheelSession(0, -8)
    assert.equal(wheel.locked, false)
    wheel = applyAppScreenPagerWheelDelta(wheel, {
      deltaPx: -(PAGE_SWITCHER_AXIS_LOCK_PX),
      timeStamp: 16,
    })
    assert.equal(wheel.locked, true)
    assert.ok(wheel.accumPx < 0)
    const pageWidth = 390
    wheel = applyAppScreenPagerWheelDelta(wheel, {
      deltaPx: -(pageWidth * PAGER_COMMIT_RATIO),
      timeStamp: 32,
    })
    const settle = resolvePagerSettle({
      dragPx: clampPagerDrag(wheel.accumPx, pageWidth),
      velocityPxPerS: pagerVelocityPxPerS(wheel.samples),
      pageWidth,
      peek: {
        axis: 'x',
        side: 'after',
        view: 'library',
        tabId: 'library',
      },
    })
    assert.equal(settle.commit, true)
    const here = dirname(fileURLToPath(import.meta.url))
    const apps = readFileSync(
      join(here, '../../components/LibraryAppsScreenPager.tsx'),
      'utf8',
    )
    assert.match(apps, /shouldStartAppScreenPager/)
    assert.match(apps, /appScreenPagerDragPx/)
    assert.match(apps, /addEventListener\('wheel'/)
    assert.match(apps, /shouldTreatAppScreenPagerReleaseAsSwipe/)
    assert.doesNotMatch(apps, /shouldStartShellTabPager/)
    assert.throws(
      () => readFileSync(join(here, '../../views/home/HomeWidgetPager.tsx')),
      /ENOENT/,
    )
    const shell = readFileSync(join(here, '../../components/ShellPager.tsx'), 'utf8')
    assert.doesNotMatch(shell, /addEventListener\('wheel'/)
    assert.doesNotMatch(shell, /appScreenPagerWheelDeltaPx/)
  })

  it('keeps dock peek math, but content swipe no longer turns the four pages', () => {
    assert.equal(shouldStartShellTabPager(-(PAGE_SWITCHER_AXIS_LOCK_PX + 4), 2), true)
    assert.equal(shouldStartShellTabPager(4, -(PAGE_SWITCHER_AXIS_LOCK_PX + 4)), false)
    assert.equal(shouldCommitShellTabPager(-(DRAG_SWITCH_PX - 2)), false)
    assert.equal(shouldCommitShellTabPager(-(DRAG_SWITCH_PX + 2)), true)
    const afterPeek = resolveShellPagerPeek({
      dx: -(PAGE_SWITCHER_AXIS_LOCK_PX + 4),
      dy: 0,
      tabs,
      activeKey: 'home',
      recent: [],
    })
    assert.equal(afterPeek, null)
    assert.equal(shouldCommitShellPagerPeek(-(DRAG_SWITCH_PX + 2), afterPeek), false)
    assert.equal(shouldCommitShellPagerPeek(DRAG_SWITCH_PX + 2, afterPeek), false)
    assert.equal(shouldCommitShellPagerPeek(-(DRAG_SWITCH_PX + 2), null), false)
    assert.equal(findShellTabById(tabs, 'library')?.type, 'library')
    assert.equal(findShellTabById(tabs, null), null)
    assert.match(SHELL_PAGER_BLOCK_SELECTOR, /input/)
    assert.equal(
      isShellPagerHorizontalScroller({
        className: 'shell-pager-pane',
        overflowX: 'auto',
        scrollWidth: 420,
        clientWidth: 390,
      }),
      false,
    )
    assert.equal(
      isShellPagerHorizontalScroller({
        className: 'library-row',
        overflowX: 'auto',
        scrollWidth: 720,
        clientWidth: 390,
      }),
      true,
    )
    const here = dirname(fileURLToPath(import.meta.url))
    const pager = readFileSync(join(here, '../../components/ShellPager.tsx'), 'utf8')
    assert.doesNotMatch(pager, /onPointerDown/)
    assert.doesNotMatch(pager, /shouldStartShellTabPager/)
  })

  it('only pages host surfaces', () => {
    assert.equal(isSwipeableHostView('scene'), true)
    assert.equal(isSwipeableHostView('run'), true)
    assert.equal(isSwipeableHostView('library'), false)
    assert.equal(isSwipeableHostView('discover'), false)
    assert.equal(isSwipeableHostView('settings'), false)
    assert.equal(isHostLauncherAppView('library'), true)
    assert.equal(isHostLauncherAppView('chat'), true)
    assert.equal(isHostLauncherAppView('home'), false)
    const here = dirname(fileURLToPath(import.meta.url))
    const router = readFileSync(join(here, '../../app/AppRouter.tsx'), 'utf8')
    assert.match(router, /host-launcher-app/)
    assert.match(router, /libraryVisited/)
    assert.match(router, /discoverVisited/)
    assert.match(router, /settingsVisited/)
    assert.match(router, /data-apps-screen-frame/)
    assert.match(router, /hostLauncherShouldShow/)
    assert.match(router, /hostLauncherOverlayModifiers/)
    // Keep ShellPager mounted when parked under library/studio (catalog-scale nav).
    assert.match(router, /Keep ShellPager mounted under library\/studio/)
    assert.match(router, /freezeHomePager/)
    assert.match(router, /page\.role === 'center'/)
    // Keep library/discover/settings HostSwipePage mounted after first visit.
    assert.match(router, /hostLauncherPaneActive/)
    assert.doesNotMatch(
      router,
      /view === 'library' \? \(\s*<HostSwipePage/,
    )
    assert.doesNotMatch(
      router,
      /hostLauncherApp && view !== 'library' && pagerHeld/,
    )
    assert.deepEqual(seedDockPagerKeys(), ['home'])
    assert.equal(isSwipeableHostView('studio'), false)
    assert.equal(isSwipeableHostView('display-cast'), false)
  })

  it('keeps the live page overlaid so a peek insert cannot remount it', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const chrome = readStyleBundle(join(here, '../../styles/host-chrome.css'))
    const pager = readFileSync(join(here, '../../components/ShellPager.tsx'), 'utf8')
    const router = readFileSync(join(here, '../../app/AppRouter.tsx'), 'utf8')
    assert.match(chrome, /\.shell-pager-pane\s*\{[^}]*position:\s*absolute/)
    assert.match(chrome, /\.shell-pager-pane\[data-side='after'\]/)
    assert.match(chrome, /\.shell-pager-pane\[data-side='before'\]/)
    assert.match(chrome, /\.shell-pager-pane\s*\{[^}]*touch-action:\s*pan-y/)
    assert.match(
      chrome,
      /\.app-shell\s*>\s*main\.shell-main-live-pager\s*\{[^}]*overflow:\s*hidden/,
    )
    assert.doesNotMatch(
      chrome,
      /\.app-shell\s*>\s*main:has\(\.shell-pager\)\s*\{/,
    )
    assert.doesNotMatch(chrome, /is-shell-paging[^{]*\{[^}]*touch-action:\s*none/)
    assert.doesNotMatch(chrome, /width:\s*200%/)
    const appsPager = readFileSync(
      join(here, '../../components/LibraryAppsScreenPager.tsx'),
      'utf8',
    )
    assert.doesNotMatch(pager, /onPointerDown/)
    assert.match(appsPager, /resolvePagerSettle/)
    assert.match(router, /collectShellPagerPages/)
    assert.match(router, /rememberDockPagerKey/)
    assert.match(router, /data-side=\{page\.role === 'center' \? undefined : page\.role\}/)
    assert.match(router, /shell-pager-host/)
    assert.match(router, /homePagerHostMod/)
    assert.match(chrome, /shell-pager-parked/)
    assert.match(chrome, /shell-pager-preparing/)
    assert.match(
      chrome,
      /\.shell-pager-host\s*\{[^}]*flex:\s*1[^}]*height:\s*100%/,
    )
    const neighbors = shellPagerNeighborPages({ tabs, activeKey: 'home' })
    assert.equal(neighbors.after, null)
    assert.equal(neighbors.before, null)
    assert.equal(shouldMountShellPagerNeighbor(null, 'before'), false)
    assert.equal(
      shouldMountShellPagerNeighbor(
        { axis: 'x', side: 'after', view: 'run', appId: 'a1', tabId: 'app:a1' },
        'after',
      ),
      true,
    )
    assert.equal(
      shouldMountShellPagerNeighbor(
        { axis: 'x', side: 'after', view: 'run', appId: 'a1', tabId: 'app:a1' },
        'before',
      ),
      false,
    )
    armHostFirstPaintHold()
    assert.equal(
      shouldMountShellPagerNeighbor(
        { axis: 'x', side: 'after', view: 'run', appId: 'a1', tabId: 'app:a1' },
        'after',
      ),
      false,
    )
    assert.match(router, /shouldMountShellPagerNeighbor/)
  })

  it('settles like a system pager: short page travel, fling, or snap back', () => {
    const afterPeek = {
      axis: 'x' as const,
      side: 'after' as const,
      view: 'run' as const,
      appId: 'a1',
      tabId: 'app:a1',
    }
    assert.equal(
      resolveShellPagerPeek({
        dx: -(PAGE_SWITCHER_AXIS_LOCK_PX + 4),
        dy: 0,
        tabs,
        activeKey: 'home',
        recent: [],
      }),
      null,
    )
    assert.equal(hostViewPagerKey('scene', null), 'home')
    assert.equal(hostViewPagerKey('run', 'a1'), 'app:a1')
    assert.equal(clampPagerDrag(-390, 390), -390)
    assert.ok(Math.abs(clampPagerDrag(-500, 390)) > 390)
    assert.ok(390 * PAGER_COMMIT_RATIO > 90)
    assert.ok(390 * PAGER_COMMIT_RATIO <= 120)
    assert.deepEqual(
      resolvePagerSettle({
        dragPx: -90,
        velocityPxPerS: 0,
        pageWidth: 390,
        peek: afterPeek,
      }),
      { to: 0, commit: false },
    )
    assert.deepEqual(
      resolvePagerSettle({
        dragPx: -120,
        velocityPxPerS: 0,
        pageWidth: 390,
        peek: afterPeek,
      }),
      { to: -390, commit: true },
    )
    assert.deepEqual(
      resolvePagerSettle({
        dragPx: -40,
        velocityPxPerS: -(PAGER_FLING_PX_PER_S + 20),
        pageWidth: 390,
        peek: afterPeek,
      }),
      { to: -390, commit: true },
    )
    const ms = pagerSettleDurationMs(-80, -390, 1400, 390)
    assert.ok(ms >= PAGER_SETTLE_MS_MIN && ms <= PAGER_SETTLE_MS_MAX)
    const samples = recordPagerSample(
      recordPagerSample([], { t: 0, x: 0 }),
      { t: 50, x: -40 },
    )
    assert.equal(pagerVelocityPxPerS(samples), -800)
    const stalled = recordPagerSample(samples, { t: 66, x: -41 })
    assert.equal(pagerVelocityPxPerS(stalled), -800)
    const frames: number[] = []
    let done = false
    const timers: Array<() => void> = []
    let now = 0
    animateShellPagerSettle({
      from: -80,
      to: -390,
      durationMs: 200,
      apply: (px) => {
        frames.push(px)
      },
      done: () => {
        done = true
      },
      now: () => now,
      raf: (cb) => {
        timers.push(() => cb(now))
        return timers.length
      },
      caf: () => {},
    })
    now = 100
    timers.shift()?.()
    now = 200
    timers.shift()?.()
    assert.equal(done, true)
    assert.equal(frames.at(-1), -390)
    assert.ok(frames.length >= 2)
    assert.ok(frames[0]! < -80)
  })

  it('keeps visited dock pages and reuses the same key for peek', () => {
    assert.equal(isDockHostPagerKey('home'), true)
    assert.equal(isDockHostPagerKey('library'), false)
    assert.equal(isDockHostPagerKey('app:x'), false)
    assert.deepEqual(rememberDockPagerKey([], 'library'), [])
    const remembered = rememberDockPagerKey(
      rememberDockPagerKey([], 'home'),
      'home',
    )
    assert.deepEqual(remembered, ['home'])
    assert.equal(shellPagerPaneRole({ key: 'home', centerKey: 'home' }), 'center')
    assert.equal(
      shellPagerPaneRole({
        key: 'home',
        centerKey: 'home',
        peekAfterKey: 'app:a1',
      }),
      'center',
    )
    const pages = collectShellPagerPages({
      rememberedDockKeys: ['home'],
      center: { key: 'home', view: 'scene' },
      peekAfter: { key: 'app:a1', view: 'run', appId: 'a1' },
      chromeOnly: false,
    })
    const firstScreen = collectShellPagerPages({
      rememberedDockKeys: seedDockPagerKeys(),
      center: { key: 'home', view: 'scene' },
      peekAfter: { key: 'app:a1', view: 'run', appId: 'a1' },
      chromeOnly: true,
    })
    assert.deepEqual(
      firstScreen.map((page) => page.key).sort(),
      ['home'],
    )
    const firstByKey = Object.fromEntries(
      firstScreen.map((page) => [page.key, page.role]),
    )
    assert.equal(firstByKey.home, 'center')
    assert.deepEqual(seedDockPagerKeys(), ['home'])
    const hereRouter = dirname(fileURLToPath(import.meta.url))
    const routerSrc = readFileSync(
      join(hereRouter, '../../app/AppRouter.tsx'),
      'utf8',
    )
    assert.match(routerSrc, /seedDockPagerKeys/)
    assert.match(routerSrc, /useState\(\(\) => !isPlayerBuild\(\)\)/)
    assert.match(routerSrc, /markHostDockInteractive/)
    const byKey = Object.fromEntries(pages.map((page) => [page.key, page.role]))
    assert.equal(byKey.home, 'center')
    assert.equal(byKey['app:a1'], 'after')
    const here = dirname(fileURLToPath(import.meta.url))
    const chrome = readStyleBundle(join(here, '../../styles/host-chrome.css'))
    assert.match(chrome, /data-side='parked'/)
    const library = readFileSync(join(here, '../../views/LibraryView.tsx'), 'utf8')
    const discover = readFileSync(join(here, '../../views/DiscoverView.tsx'), 'utf8')
    const settings = readFileSync(join(here, '../../views/SettingsView.tsx'), 'utf8')
    assert.match(library, /useAfterHostPaint/)
    assert.match(discover, /if \(!paneActive\) return/)
    assert.match(settings, /paneActive = true/)
    assert.match(settings, /commitPage\(initialSettingsPage\(\)\)/)
    assert.match(discover, /discoverPaneFromHistory\(hist\)/)
  })
})
