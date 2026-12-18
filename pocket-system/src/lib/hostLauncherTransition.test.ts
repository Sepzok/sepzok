import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  HOST_LAUNCHER_TRANSITION_MS,
  asHostLauncherKind,
  hostLauncherHomePagerFreeze,
  hostLauncherHomePagerHostClass,
  hostLauncherHomePagerMode,
  hostLauncherOverlayClassName,
  hostLauncherOverlayModifiers,
  hostLauncherPaneActive,
  hostLauncherShouldMount,
  hostLauncherShouldParkHomePager,
  hostLauncherShouldRenderPage,
  hostLauncherShouldShow,
  hostLauncherTransitionFallbackMs,
  hostLauncherTransitionIntent,
  isLeavingHostLauncher,
  primeHostLauncherExit,
} from './hostLauncherTransition.ts'
import { readStyleBundle } from '../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('hostLauncherTransition', () => {
  it('maps views and intents for enter / exit / swap', () => {
    assert.equal(asHostLauncherKind('library'), 'library')
    assert.equal(asHostLauncherKind('chat'), 'chat')
    assert.equal(asHostLauncherKind('scene'), null)
    assert.deepEqual(hostLauncherTransitionIntent('scene', 'chat'), {
      type: 'enter',
      kind: 'chat',
    })
    assert.deepEqual(hostLauncherTransitionIntent('chat', 'scene'), {
      type: 'exit',
      kind: 'chat',
    })
    assert.deepEqual(hostLauncherTransitionIntent('library', 'chat'), {
      type: 'swap',
      from: 'library',
      to: 'chat',
    })
    assert.equal(
      hostLauncherShouldRenderPage({
        kind: 'chat',
        visited: false,
        phase: 'entering',
        exitKind: null,
        show: true,
      }),
      true,
    )
    assert.equal(
      hostLauncherPaneActive({
        kind: 'chat',
        view: 'chat',
        phase: 'entering',
        exitKind: null,
      }),
      true,
    )
    assert.deepEqual(hostLauncherTransitionIntent('scene', 'discover'), {
      type: 'enter',
      kind: 'discover',
    })
    assert.deepEqual(hostLauncherTransitionIntent('settings', 'scene'), {
      type: 'exit',
      kind: 'settings',
    })
    assert.deepEqual(hostLauncherTransitionIntent('library', 'discover'), {
      type: 'swap',
      from: 'library',
      to: 'discover',
    })
    assert.deepEqual(hostLauncherTransitionIntent('library', 'library'), {
      type: 'none',
    })
    assert.equal(isLeavingHostLauncher('discover', 'scene'), true)
    assert.equal(isLeavingHostLauncher('scene', 'discover'), false)
    // goHome: exiting before the inner rAF stays parked (same-frame unpark snaps).
    assert.equal(
      hostLauncherHomePagerMode({
        swipeLive: true,
        phase: 'exiting',
      }),
      'parked',
    )
    assert.equal(
      hostLauncherShouldParkHomePager({
        swipeLive: true,
        phase: 'exiting',
      }),
      true,
    )
    assert.equal(
      hostLauncherHomePagerMode({
        swipeLive: true,
        phase: 'exiting',
        exitSheetPainted: true,
      }),
      'preparing',
    )
    assert.equal(
      hostLauncherShouldParkHomePager({
        swipeLive: true,
        phase: 'exiting',
        exitSheetPainted: true,
      }),
      false,
    )
    assert.equal(
      hostLauncherHomePagerFreeze('preparing'),
      true,
    )
    assert.equal(
      hostLauncherHomePagerHostClass('preparing'),
      'shell-pager-preparing',
    )
    assert.equal(
      hostLauncherHomePagerMode({
        swipeLive: false,
        phase: 'entering',
      }),
      'live',
    )
    assert.equal(
      hostLauncherShouldParkHomePager({
        swipeLive: false,
        phase: 'entering',
      }),
      false,
    )
    assert.equal(
      hostLauncherHomePagerMode({
        swipeLive: true,
        phase: 'idle',
      }),
      'live',
    )
    assert.equal(
      hostLauncherShouldParkHomePager({
        swipeLive: true,
        phase: 'idle',
      }),
      false,
    )
    assert.equal(
      hostLauncherHomePagerMode({
        swipeLive: false,
        phase: 'entered',
        overlayIdlePaint: true,
      }),
      'overlayIdlePaint',
    )
    assert.equal(
      hostLauncherHomePagerMode({
        swipeLive: false,
        phase: 'entering',
        overlayIdlePaint: true,
      }),
      'live',
    )
  })

  it('keeps overlay painted while exiting after view already left', () => {
    assert.equal(
      hostLauncherShouldShow({
        kind: 'discover',
        view: 'scene',
        phase: 'exiting',
        exitKind: 'discover',
      }),
      true,
    )
    // Swap discover → settings: leaving discover stays painted under enter.
    assert.equal(
      hostLauncherShouldShow({
        kind: 'discover',
        view: 'settings',
        phase: 'entering',
        exitKind: 'discover',
      }),
      true,
    )
    assert.equal(
      hostLauncherShouldRenderPage({
        kind: 'discover',
        visited: true,
        phase: 'entering',
        exitKind: 'discover',
        show: true,
      }),
      true,
    )
    assert.match(
      hostLauncherOverlayModifiers({
        phase: 'entering',
        kind: 'discover',
        activeKind: 'settings',
        exitKind: 'discover',
        show: true,
      }),
      /is-exiting/,
    )
    assert.match(
      hostLauncherOverlayModifiers({
        phase: 'entering',
        kind: 'settings',
        activeKind: 'settings',
        exitKind: 'discover',
        show: true,
      }),
      /is-entering/,
    )
    assert.equal(
      hostLauncherShouldShow({
        kind: 'discover',
        view: 'scene',
        phase: 'idle',
        exitKind: null,
      }),
      false,
    )
    assert.equal(
      hostLauncherShouldMount({
        kind: 'settings',
        view: 'scene',
        visited: true,
        phase: 'idle',
        exitKind: null,
      }),
      true,
    )
    assert.equal(
      hostLauncherPaneActive({
        kind: 'library',
        view: 'library',
        phase: 'entering',
      }),
      false,
    )
    assert.equal(
      hostLauncherPaneActive({
        kind: 'library',
        view: 'library',
        phase: 'entered',
      }),
      true,
    )
    assert.equal(
      hostLauncherPaneActive({
        kind: 'discover',
        view: 'scene',
        phase: 'exiting',
        exitKind: 'discover',
      }),
      true,
    )
    assert.equal(
      hostLauncherPaneActive({
        kind: 'settings',
        view: 'scene',
        phase: 'exiting',
        exitKind: 'discover',
      }),
      false,
    )
    assert.equal(
      hostLauncherShouldRenderPage({
        kind: 'discover',
        visited: false,
        phase: 'entering',
        exitKind: null,
        show: true,
      }),
      false,
    )
    assert.equal(
      hostLauncherShouldRenderPage({
        kind: 'discover',
        visited: false,
        phase: 'entering',
        exitKind: null,
        show: true,
        enterSheetPainted: false,
      }),
      false,
    )
    assert.equal(
      hostLauncherShouldRenderPage({
        kind: 'discover',
        visited: false,
        phase: 'entering',
        exitKind: null,
        show: true,
        enterSheetPainted: true,
      }),
      true,
    )
    assert.equal(
      hostLauncherShouldRenderPage({
        kind: 'settings',
        visited: false,
        phase: 'entering',
        exitKind: null,
        show: true,
        enterSheetPainted: true,
      }),
      true,
    )
    assert.equal(
      hostLauncherShouldRenderPage({
        kind: 'settings',
        visited: true,
        phase: 'entering',
        exitKind: null,
        show: true,
        enterSheetPainted: false,
      }),
      true,
    )
    // Parked sibling must not remount when another overlay's enterSheetPainted flips.
    assert.equal(
      hostLauncherShouldRenderPage({
        kind: 'discover',
        visited: true,
        phase: 'entering',
        exitKind: null,
        show: false,
        enterSheetPainted: true,
      }),
      true,
    )
    assert.equal(
      hostLauncherShouldRenderPage({
        kind: 'discover',
        visited: false,
        phase: 'entering',
        exitKind: null,
        show: false,
        enterSheetPainted: true,
      }),
      false,
    )
    // Preparing mounts body but pane stays inactive until entered.
    assert.equal(
      hostLauncherPaneActive({
        kind: 'settings',
        view: 'settings',
        phase: 'entering',
        exitKind: null,
      }),
      false,
    )
    assert.equal(
      hostLauncherShouldRenderPage({
        kind: 'discover',
        visited: false,
        phase: 'entered',
        exitKind: null,
        show: true,
      }),
      true,
    )
    assert.equal(
      hostLauncherShouldRenderPage({
        kind: 'discover',
        visited: true,
        phase: 'entering',
        exitKind: null,
        show: true,
      }),
      true,
    )
    assert.equal(
      hostLauncherShouldRenderPage({
        kind: 'discover',
        visited: true,
        phase: 'idle',
        exitKind: null,
        show: false,
      }),
      true,
    )
    assert.equal(
      hostLauncherShouldRenderPage({
        kind: 'settings',
        visited: true,
        phase: 'idle',
        exitKind: null,
        show: false,
      }),
      true,
    )
    assert.equal(
      hostLauncherShouldRenderPage({
        kind: 'discover',
        visited: false,
        phase: 'idle',
        exitKind: null,
        show: false,
      }),
      false,
    )
    assert.equal(
      hostLauncherShouldRenderPage({
        kind: 'library',
        visited: true,
        phase: 'idle',
        exitKind: null,
        show: false,
      }),
      true,
    )
    assert.equal(
      hostLauncherShouldRenderPage({
        kind: 'library',
        visited: true,
        phase: 'entering',
        exitKind: null,
        show: true,
      }),
      true,
    )
    // Library first enter must stay empty for the whole enter (n≈300).
    assert.equal(
      hostLauncherShouldRenderPage({
        kind: 'library',
        visited: false,
        phase: 'entering',
        exitKind: null,
        show: true,
        enterSheetPainted: true,
      }),
      false,
    )
  })

  it('builds enter/exit class names without touching shell-pager-drag', () => {
    assert.equal(
      hostLauncherOverlayClassName({
        phase: 'entering',
        kind: 'discover',
        activeKind: 'discover',
        exitKind: null,
      }),
      'host-launcher-app is-entering',
    )
    assert.equal(
      hostLauncherOverlayClassName({
        phase: 'exiting',
        kind: 'settings',
        activeKind: null,
        exitKind: 'settings',
      }),
      'host-launcher-app is-exiting',
    )
    assert.equal(
      hostLauncherOverlayClassName({
        phase: 'idle',
        kind: 'discover',
        activeKind: null,
        exitKind: null,
      }),
      'host-launcher-app',
    )
    assert.match(
      hostLauncherOverlayModifiers({
        phase: 'idle',
        kind: 'discover',
        activeKind: null,
        exitKind: null,
        show: false,
      }),
      /is-parked/,
    )
    assert.equal(HOST_LAUNCHER_TRANSITION_MS, 320)
    assert.equal(hostLauncherTransitionFallbackMs(true), 16)
    assert.equal(hostLauncherTransitionFallbackMs(true, 'slow'), 16)
    assert.equal(hostLauncherTransitionFallbackMs(false, 'off'), 16)
    assert.equal(hostLauncherTransitionFallbackMs(false, 'fast'), 180 * 2 + 80)
    assert.equal(
      hostLauncherTransitionFallbackMs(false, 'standard'),
      HOST_LAUNCHER_TRANSITION_MS * 2 + 80,
    )
    assert.equal(hostLauncherTransitionFallbackMs(false, 'slow'), 640 * 2 + 80)
  })

  it('AppRouter keep-alives discover/settings and wires transition classes', () => {
    const router = readFileSync(join(here, '../app/AppRouter.tsx'), 'utf8')
    const chrome = readStyleBundle(join(here, '../styles/host-chrome.css'))
    const hook = readFileSync(
      join(here, '../hooks/useHostLauncherTransition.ts'),
      'utf8',
    )
    const swipe = readFileSync(join(here, '../app/HostSwipePage.tsx'), 'utf8')
    assert.match(router, /discoverVisited/)
    assert.match(router, /chatVisited/)
    assert.match(router, /settingsVisited/)
    assert.match(router, /phase !== 'entered'/)
    assert.match(router, /useHostLauncherTransition/)
    assert.match(router, /['"]host-launcher-app['"]/)
    assert.match(router, /hostLauncherOverlayModifiers/)
    assert.match(router, /hostLauncherShouldRenderPage/)
    assert.match(router, /onAnimationEnd/)
    assert.doesNotMatch(
      router,
      /hostLauncherApp && view !== 'library' && pagerHeld/,
    )
    assert.match(chrome, /@keyframes host-launcher-enter/)
    assert.match(chrome, /@keyframes host-launcher-exit/)
    assert.match(chrome, /\.host-launcher-app\.is-entering/)
    assert.match(chrome, /\.host-launcher-app\.is-exiting/)
    assert.match(chrome, /\.host-launcher-app\.is-parked/)
    assert.match(chrome, /prefers-reduced-motion:\s*reduce/)
    assert.match(chrome, /--host-launcher-ms:\s*0ms/)
    // Full-height sheet — not a 10% nudge that reads as no motion.
    const enterKey = chrome.slice(
      chrome.indexOf('@keyframes host-launcher-enter'),
      chrome.indexOf('@keyframes host-launcher-enter') + 220,
    )
    const exitKey = chrome.slice(
      chrome.indexOf('@keyframes host-launcher-exit'),
      chrome.indexOf('@keyframes host-launcher-exit') + 220,
    )
    assert.match(enterKey, /translate3d\(0,\s*100%/)
    assert.match(exitKey, /translate3d\(0,\s*100%/)
    assert.doesNotMatch(enterKey, /translate3d\(0,\s*10%/)
    assert.doesNotMatch(exitKey, /translate3d\(0,\s*10%/)
    assert.match(chrome, /--host-launcher-ms:\s*320ms/)
    assert.match(chrome, /data-host-ui-motion='off'/)
    assert.match(chrome, /data-host-ui-motion='fast'/)
    assert.match(chrome, /data-host-ui-motion='slow'/)
    assert.match(chrome, /html\[data-host-ui-motion\] \.host-launcher-app/)
    // Home pager park must not use display:none (same reflow hitch as launcher).
    const pagerParked = chrome.match(
      /\.shell-pager-parked\s*\{([^}]*)\}/,
    )
    assert.ok(pagerParked, 'shell-pager-parked rule')
    assert.match(pagerParked![1], /visibility:\s*hidden/)
    assert.match(pagerParked![1], /content-visibility:\s*hidden/)
    assert.doesNotMatch(pagerParked![1], /display:\s*none/)
    const pagerPrep = chrome.match(
      /\.shell-pager-preparing\s*\{([^}]*)\}/,
    )
    assert.ok(pagerPrep, 'shell-pager-preparing rule')
    assert.match(pagerPrep![1], /visibility:\s*visible/)
    assert.match(pagerPrep![1], /content-visibility:\s*visible/)
    assert.doesNotMatch(pagerPrep![1], /content-visibility:\s*auto/)
    assert.doesNotMatch(pagerPrep![1], /display:\s*none/)
    assert.doesNotMatch(router, /(?<!aria-)hidden=\{!swipeLive\}/)
    assert.match(router, /hostLauncherHomePagerMode/)
    assert.match(router, /exitSheetPainted/)
    assert.match(router, /enterSheetPainted/)
    assert.match(router, /setEnterSheetPainted\(true\)/)
    assert.match(router, /enterSheetPainted,/)
    assert.match(router, /freezeHomePager/)
    assert.match(router, /requestAnimationFrame\(\(\) => \{\s*inner = requestAnimationFrame/)
    // Enter body prepare uses the same nested double-rAF shape as exit.
    assert.match(
      router,
      /phase !== 'entering'[\s\S]*?setEnterSheetPainted\(false\)[\s\S]*?requestAnimationFrame\(\(\) => \{\s*inner = requestAnimationFrame\(\(\) => \{\s*if \(!cancelled\) setEnterSheetPainted\(true\)/,
    )
    assert.match(router, /parkedPagerPropsRef/)
    // Preparing must keep HostSwipePage inactive (n≈300 reconcile after slide).
    assert.match(router, /active=\{page\.role === 'center' && !freezeHomePager\}/)
    assert.doesNotMatch(router, /active=\{page\.role === 'center' && !parkHomePager\}/)
    // Enter prepare must not force paneActive true on the slide frames.
    assert.match(
      router,
      /active=\{active\}/,
    )
    assert.doesNotMatch(
      router,
      /hostLauncherPaneActive\([\s\S]*?phase === 'entering'[\s\S]*?return true/,
    )
    const settingsView = readFileSync(
      join(here, '../views/SettingsView.tsx'),
      'utf8',
    )
    const discoverView = readFileSync(
      join(here, '../views/DiscoverView.tsx'),
      'utf8',
    )
    assert.match(
      settingsView,
      /inert=\{!paneActive \? true : undefined\}/,
    )
    assert.match(
      discoverView,
      /inert=\{!paneActive \? true : undefined\}/,
    )
    const launcherStart = chrome.indexOf('--host-launcher-ms:')
    assert.ok(launcherStart >= 0)
    const launcherBlock = chrome.slice(launcherStart, launcherStart + 1600)
    assert.match(launcherBlock, /host-launcher-enter/)
    assert.match(launcherBlock, /host-launcher-exit/)
    assert.doesNotMatch(launcherBlock, /shell-pager-drag/)
    assert.doesNotMatch(router, /(?<!aria-)hidden=\{!show\}/)
    assert.match(hook, /transition_start/)
    assert.match(hook, /transition_end/)
    assert.match(hook, /setExitKind\(intent\.from\)/)
    assert.match(hook, /flushSync/)
    assert.match(hook, /registerHostLauncherExitPrime/)
    assert.match(
      readFileSync(join(here, '../app/useAppNavigation.ts'), 'utf8'),
      /primeHostLauncherExit/,
    )
    assert.match(
      readFileSync(join(here, '../app/useAppNavigation.ts'), 'utf8'),
      /requestAnimationFrame\(finishGoHome\)/,
    )
    // Phase must flip in render (not only useEffect) so exit does not flash hidden.
    assert.match(hook, /if \(prevViewRef\.current !== view\)/)
    assert.doesNotMatch(hook, /shell-pager-drag/)
    assert.match(chrome, /\.host-launcher-app\.is-entering\s*\{[^}]*z-index:\s*5/)
    assert.equal(typeof primeHostLauncherExit, 'function')
    assert.doesNotMatch(swipe, /HomeHostSkeleton/)
    assert.doesNotMatch(router, /from ['"]framer-motion['"]/)
    assert.doesNotMatch(router, /ViewTransition/)
  })
})
