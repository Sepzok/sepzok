import { readAppSource } from '../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { readInUseHomeViewSource } from '../views/home/readInUseHomeViewSource.mjs'
import { __resetHostMainThreadForTests } from './diagnostics/hostMainThread.ts'
import {
  HOST_UI_COOLDOWN_MS,
  armHostFirstPaintHold,
  isHostFirstPaintPending,
  resetHostUiLane,
} from './hostUiLane.ts'
import {
  finishHostListsSecond,
  hostDockPagesComplete,
  hostDockPhase,
  isHostDockInteractive,
  markHostDockChromeReady,
  markHostDockInteractive,
  markHostDockInteractiveFromChrome,
  markHostDockMounted,
  markHostListsReady,
  HOST_BOOT_LEVEL3_TASKS,
  resetHostDockFirstForTests,
  runOrWaitBootIdle,
  subscribeHostDockFirst,
  whenBootIdle,
  whenDockInteractive,
  whenListsReady,
} from './hostDockFirst.ts'

beforeEach(() => {
  resetHostUiLane()
  resetHostDockFirstForTests()
  __resetHostMainThreadForTests()
})

afterEach(() => {
  resetHostUiLane()
  resetHostDockFirstForTests()
  __resetHostMainThreadForTests()
})

describe('hostDockFirst', () => {
  it('advances chrome → mounted → interactive then runs list work on paint', async () => {
    armHostFirstPaintHold()
    const ran: string[] = []
    whenDockInteractive(() => {
      ran.push('lists')
    }, 'dock_test')
    assert.equal(hostDockPhase(), 'boot')
    assert.deepEqual(ran, [])

    markHostDockChromeReady()
    assert.equal(hostDockPhase(), 'chrome_ready')
    assert.deepEqual(ran, [])

    markHostDockMounted()
    assert.equal(hostDockPhase(), 'dock_mounted')
    markHostDockInteractive()
    assert.equal(hostDockPhase(), 'dock_interactive')
    assert.equal(isHostFirstPaintPending(), false)
    assert.deepEqual(ran, [])
    await new Promise((resolve) => setTimeout(resolve, 40))
    assert.deepEqual(ran, ['lists'])
  })

  it('does not run whenDockInteractive before the phase is marked', async () => {
    const ran: string[] = []
    whenDockInteractive(() => {
      ran.push('early')
    }, 'early')
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.deepEqual(ran, [])
    markHostDockChromeReady()
    markHostDockMounted()
    markHostDockInteractive()
    await new Promise((resolve) => setTimeout(resolve, 40))
    assert.deepEqual(ran, ['early'])
  })

  it('keeps an early interactive request until chrome and mount land', async () => {
    const ran: string[] = []
    whenDockInteractive(() => {
      ran.push('late')
    }, 'late')
    markHostDockInteractive()
    assert.equal(hostDockPhase(), 'boot')
    markHostDockChromeReady()
    assert.equal(hostDockPhase(), 'chrome_ready')
    markHostDockMounted()
    assert.equal(hostDockPhase(), 'dock_interactive')
    await new Promise((resolve) => setTimeout(resolve, 40))
    assert.deepEqual(ran, ['late'])
  })

  it('unlocks from chrome for surfaces with no pager', async () => {
    const ran: string[] = []
    whenDockInteractive(() => {
      ran.push('player')
    }, 'player')
    markHostDockInteractiveFromChrome()
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(hostDockPhase(), 'dock_interactive')
    await new Promise((resolve) => setTimeout(resolve, 40))
    assert.deepEqual(ran, ['player'])
  })

  it('does not run whenBootIdle before lists_ready', async () => {
    const ran: string[] = []
    whenBootIdle(() => {
      ran.push('boot')
    }, 'boot')
    markHostDockChromeReady()
    markHostDockMounted()
    markHostDockInteractive()
    await new Promise((resolve) => setTimeout(resolve, HOST_UI_COOLDOWN_MS + 40))
    assert.deepEqual(ran, [])
    assert.equal(hostDockPhase(), 'dock_interactive')
    markHostListsReady()
    assert.equal(hostDockPhase(), 'lists_ready')
    await new Promise((resolve) => setTimeout(resolve, HOST_UI_COOLDOWN_MS + 40))
    assert.deepEqual(ran, ['boot'])
  })

  it('does not run whenListsReady before lists_ready', async () => {
    const ran: string[] = []
    whenListsReady(() => {
      ran.push('lists')
    }, 'lists')
    markHostDockChromeReady()
    markHostDockMounted()
    markHostDockInteractive()
    await new Promise((resolve) => setTimeout(resolve, HOST_UI_COOLDOWN_MS + 40))
    assert.deepEqual(ran, [])
    assert.equal(hostDockPhase(), 'dock_interactive')
    markHostListsReady()
    assert.equal(hostDockPhase(), 'lists_ready')
    await new Promise((resolve) => setTimeout(resolve, HOST_UI_COOLDOWN_MS + 40))
    assert.deepEqual(ran, ['lists'])
  })

  it('finishHostListsSecond marks lists_ready after paints', async () => {
    const ran: string[] = []
    whenListsReady(() => {
      ran.push('after')
    }, 'after')
    markHostDockChromeReady()
    markHostDockMounted()
    markHostDockInteractive()
    finishHostListsSecond()
    assert.equal(hostDockPhase(), 'dock_interactive')
    await new Promise((resolve) => setTimeout(resolve, 40))
    assert.equal(hostDockPhase(), 'lists_ready')
    await new Promise((resolve) => setTimeout(resolve, HOST_UI_COOLDOWN_MS + 40))
    assert.deepEqual(ran, ['after'])
  })

  it('notifies subscribers when the dock becomes interactive', () => {
    let ticks = 0
    const stop = subscribeHostDockFirst(() => {
      ticks += 1
    })
    markHostDockChromeReady()
    markHostDockMounted()
    assert.equal(isHostDockInteractive(), false)
    markHostDockInteractive()
    assert.equal(isHostDockInteractive(), true)
    assert.ok(ticks >= 1)
    stop()
    let leaked = 0
    subscribeHostDockFirst(() => {
      leaked += 1
    })
    resetHostDockFirstForTests()
    markHostDockChromeReady()
    markHostDockMounted()
    markHostDockInteractive()
    assert.equal(leaked, 0)
  })

  it('treats launcher home as the only dock page', () => {
    assert.equal(hostDockPagesComplete([]), false)
    assert.equal(hostDockPagesComplete(['library', 'discover', 'settings']), false)
    assert.equal(hostDockPagesComplete(['home']), true)
    assert.equal(hostDockPagesComplete(['home', 'library']), true)
  })

  it('wires App / kernel / Home / Library to the dock-first contract', () => {
    const app = readAppSource()
    const kernel = readFileSync(
      new URL('./capability/kernel.ts', import.meta.url),
      'utf8',
    )
    const home = readInUseHomeViewSource()
    const library = readFileSync(
      new URL('../views/LibraryView.tsx', import.meta.url),
      'utf8',
    )
    const swipe = readFileSync(
      new URL('../app/HostSwipePage.tsx', import.meta.url),
      'utf8',
    )
    const router = readFileSync(
      new URL('../app/AppRouter.tsx', import.meta.url),
      'utf8',
    )
    const db = readFileSync(new URL('./db.ts', import.meta.url), 'utf8')
    const badge = readFileSync(
      new URL('../components/AppIconBadge.tsx', import.meta.url),
      'utf8',
    )
    const shelfHook = readFileSync(
      new URL('../hooks/useProgressiveMount.ts', import.meta.url),
      'utf8',
    )
    assert.match(app, /whenDockInteractive/)
    assert.match(app, /finishHostListsSecond/)
    assert.match(app, /lists_second/)
    assert.match(app, /markHostDockChromeReady/)
    assert.match(app, /markHostDockInteractiveFromChrome/)
    assert.doesNotMatch(app, /releaseHostFirstPaintHold/)
    assert.match(app, /view !== 'studio'[\s\S]{0,120}sweep_keepalive/)
    assert.match(app, /ingest_crash[\s\S]{0,120}15_000/)
    assert.match(kernel, /ensureHostPluginFetch/)
    assert.match(kernel, /measureHostLoadAsync\('plugin_fetch'/)
    assert.doesNotMatch(app, /hydrateAppIconPngs/)
    assert.doesNotMatch(app, /hydrate_icon_pngs_rest/)
    assert.match(
      app,
      /preferLauncherRevealInCatalog\(prev, list\)[\s\S]{0,120}appsListSame\(prev, merged\)[\s\S]{0,80}writeHomeSnapshot\(merged\)/,
    )
    assert.match(app, /Catalog icons render from static SVG/)
    assert.match(app, /whenBootIdle\(\(\) => \{[\s\S]*'plugin_runtime'/)
    assert.doesNotMatch(app, /whenDockInteractive\(\(\) => \{[\s\S]*'plugin_runtime'/)
    assert.match(app, /Dock unlock must not wait on plugin reconcile/)
    assert.match(app, /catalogDirty/)
    assert.match(app, /refreshApps\(\{\s*urgent:\s*true\s*\}\)/)
    assert.match(app, /snapLen > 0/)
    assert.match(app, /markHostListsReady\(\)/)
    assert.match(app, /lists_reconcile/)
    assert.match(app, /3000/)
    assert.doesNotMatch(app, /visibilitychange[\s\S]{0,200}refreshApps/)
    assert.match(db, /ensurePeelRestorePoints/)
    assert.doesNotMatch(db, /whenBootIdle\(\(\) => \{\s*void peelEmbeddedRestorePointsOnce/)
    assert.doesNotMatch(badge, /useHostDockInteractive/)
    assert.doesNotMatch(badge, /scheduleAppIconReveal/)
    assert.match(badge, /appIconMaskSrc/)
    assert.match(badge, /Builtin catalog icons: always static SVG mask/)
    assert.match(
      badge,
      /if \(seedCatalog \|\| !icon \|\| icon\.kind !== 'catalog'\) return/,
    )
    assert.match(badge, /scheduleIconPngBake\(icon\)/)
    assert.match(shelfHook, /useHostDockInteractive/)
    assert.match(shelfHook, /return dockLive \? length : capped/)
    assert.match(home, /useAfterHostPaint\('home'\)/)
    assert.doesNotMatch(home, /!bodyReady \? null/)
    assert.doesNotMatch(home, /canMount = paneActive && listsReady && bodyReady/)
    assert.doesNotMatch(home, /const gridReady = listsReady && bodyReady/)
    assert.doesNotMatch(home, /isHostListsReady/)
    assert.match(home, /inert=\{!paneActive \? true : undefined\}/)
    assert.match(home, /surface="home"/)
    assert.match(home, /pocketEmpty[\s\S]*<LibraryAppsScreenPager/)
    assert.match(library, /useAfterHostPaint\('library'\)/)
    assert.doesNotMatch(
      library,
      /bodyReady && \(paneActive \|\| shelfMountedRef/,
    )
    assert.match(library, /id: 'open'/)
    assert.match(library, /id: 'edit'/)
    assert.doesNotMatch(swipe, /HomeHostSkeleton/)
    assert.doesNotMatch(swipe, /if \(!hostChromeReady\) return/)
    assert.doesNotMatch(swipe, /aria-hidden \/>/)
    assert.match(router, /pagerHeld &&/)
    assert.match(router, /libraryVisited/)
    assert.match(router, /discoverVisited/)
    assert.match(router, /settingsVisited/)
    assert.match(router, /data-apps-screen-frame/)
    assert.match(router, /hostLauncherShouldShow/)
    assert.match(router, /hostLauncherOverlayModifiers/)
    assert.match(router, /const swipeLive = /)
    assert.match(router, /hostLauncherHomePagerMode/)
    assert.match(router, /freezeHomePager/)
    assert.match(router, /hostLauncherPaneActive/)
    assert.doesNotMatch(
      router,
      /view === 'library' \? \(\s*<HostSwipePage/,
    )
    assert.doesNotMatch(router, /markHostDockInteractiveFromChrome/)
  })

  it('wires remaining launch work through whenBootIdle', () => {
    const src = (rel: string) =>
      readFileSync(new URL(rel, import.meta.url), 'utf8')
    const app = readAppSource()
    const invite = src('../app/useFirstRunInvitation.ts')
    const kernel = src('./capability/kernel.ts')
    const db = src('./db.ts')
    const speech = src('../../plugins/speech-capture/web/useHostSpeech.ts')
    const appUpdate = src('./appUpdate/useAppUpdateAutoCheck.ts')
    const ensureSpeech = src('./speech/ensureSpeechCatalog.ts')
    const joined = `${app}\n${invite}`
    for (const name of HOST_BOOT_LEVEL3_TASKS) {
      assert.match(
        joined,
        new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
        `level-3 task ${name} must appear in boot wiring`,
      )
    }
    assert.doesNotMatch(HOST_BOOT_LEVEL3_TASKS.join(','), /icon_png_bake/)
    assert.doesNotMatch(HOST_BOOT_LEVEL3_TASKS.join(','), /viewport|resume|last_frame/)
    assert.doesNotMatch(HOST_BOOT_LEVEL3_TASKS.join(','), /plugin_fetch|speech_host|app_update/)
    assert.match(invite, /whenBootIdleReady\('invite_lane'\)/)
    assert.match(app, /whenBootIdle\(\(\) => \{[\s\S]*hydrate_skins/)
    assert.match(app, /whenBootIdle\(\(\) => \{[\s\S]*'restore_alerts'/)
    assert.match(app, /whenDockInteractive\(/)
    assert.doesNotMatch(app, /whenListsReady\(/)
    assert.match(kernel, /ensureGatewayFiber/)
    assert.match(kernel, /ensureHostPluginFetch/)
    assert.doesNotMatch(kernel, /whenBootIdle\(\(\) => \{[\s\S]*'plugin_fetch'/)
    assert.doesNotMatch(kernel, /whenBootIdle\(\(\) => \{[\s\S]*'capability_probe'/)
    assert.match(kernel, /plugin_reconcile_speech/)
    assert.match(speech, /ensureSpeechCatalog/)
    assert.doesNotMatch(speech, /whenBootIdle\(run, 'speech_host'\)/)
    assert.match(ensureSpeech, /export function ensureSpeechCatalog/)
    assert.match(appUpdate, /appUpdateEnabled\(\)/)
    assert.match(appUpdate, /settingsBadge: updateOn &&/)
    assert.match(appUpdate, /60_000/)
    assert.match(appUpdate, /appUpdateArmed/)
    assert.doesNotMatch(appUpdate, /whenBootIdle\(scheduleIfDue, 'app_update_check'\)/)
    assert.match(kernel, /runOrWaitBootIdle/)
    assert.match(speech, /runOrWaitBootIdle\(run, 'speech_host'\)/)
    assert.match(appUpdate, /runOrWaitBootIdle\(scheduleIfDue, 'app_update_check'\)/)
    assert.doesNotMatch(HOST_BOOT_LEVEL3_TASKS.join(','), /id_migrate/)
    assert.match(
      kernel,
      /const onVis = \(\) => \{[\s\S]*runOrWaitBootIdle\(\(\) => \{\s*void probeGatewayFiber/,
    )
    assert.doesNotMatch(kernel, /const onVis = \(\) => \{[\s\S]{0,240}afterHostPaint/)
    assert.doesNotMatch(
      appUpdate,
      /onVisibility = \(\) => \{[\s\S]{0,280}afterHostPaint/,
    )
    assert.match(db, /ensurePeelRestorePoints/)
    assert.match(
      src('./hostDockFirst.ts'),
      /if \(listsReady\) \{\s*runWhenHostIdle\(fn, name\)/,
    )
    assert.match(
      src('./hostDockFirst.ts'),
      /markHostDockInteractive[\s\S]{0,400}afterHostPaint\(fn, name\)/,
    )
    assert.doesNotMatch(
      src('./hostDockFirst.ts'),
      /markHostDockInteractive[\s\S]{0,400}runWhenHostIdle\(fn, name\)/,
    )
    const dock = src('./hostDockFirst.ts')
    const ruleUrl = new URL(
      '../../.cursor/rules/pocket-host-boot-levels.mdc',
      import.meta.url,
    )
    assert.doesNotMatch(dock, /底栏四页/)
    assert.doesNotMatch(dock, /库页全量/)
    if (existsSync(fileURLToPath(ruleUrl))) {
      const rule = readFileSync(ruleUrl, 'utf8')
      assert.doesNotMatch(rule, /底栏四页/)
      assert.doesNotMatch(rule, /库页全量图标/)
    }
    assert.doesNotMatch(dock, /hydrate_icon_pngs_rest/)
    assert.match(dock, /home swipeable \+ chats openable/)
    assert.doesNotMatch(HOST_BOOT_LEVEL3_TASKS.join(','), /hydrate_icon_pngs/)
  })

  it('runOrWaitBootIdle waits until lists_ready then the idle lane', async () => {
    const ran: string[] = []
    runOrWaitBootIdle(() => {
      ran.push('early')
    }, 'boot')
    markHostDockChromeReady()
    markHostDockMounted()
    markHostDockInteractive()
    await new Promise((resolve) => setTimeout(resolve, HOST_UI_COOLDOWN_MS + 40))
    assert.deepEqual(ran, [])
    markHostListsReady()
    await new Promise((resolve) => setTimeout(resolve, HOST_UI_COOLDOWN_MS + 40))
    assert.deepEqual(ran, ['early'])
    runOrWaitBootIdle(() => {
      ran.push('late')
    }, 'boot')
    assert.deepEqual(ran, ['early'])
    await new Promise((resolve) => setTimeout(resolve, HOST_UI_COOLDOWN_MS + 40))
    assert.deepEqual(ran, ['early', 'late'])
  })
})
