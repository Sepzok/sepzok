import { readAppSource } from '../../scripts/lib/read-app-source.mjs'
import { readStudioViewSource } from '../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { peelSettingsPage } from './settingsNav.ts'
import {
  backOrHome,
  canHistoryPeel,
  leaveHostLauncherToHome,
  ensureHostEntryForShortcutOpen,
  goHomeHistoryAction,
  isPocketHistoryTop,
  landscapeRunHistoryModes,
  nextRunStackDepth,
  pushPocketView,
  readPocketHistoryState,
  replacePocketView,
  resolveRunResumeAppId,
  resolveStudioLeaveToHomeAction,
  shouldReplaceHomeAfterStudioPeel,
  resolveHostBackJsResult,
  resolveUnhandledSystemBackAction,
  resolveStudioLeaveBackPaint,
  resolveStudioLeaveToBackAction,
  resolveStudioLeaveToRunAction,
  shortcutOpenHistoryModes,
  openAppFromPort,
} from './navHistory.ts'

describe('navHistory', () => {
  it('readPocketHistoryState validates shape', () => {
    assert.equal(readPocketHistoryState(null), null)
    assert.equal(readPocketHistoryState({ other: 1 }), null)
    assert.deepEqual(readPocketHistoryState({ pocket: true, view: 'studio' }), {
      pocket: true,
      view: 'studio',
    })
  })

  it('replace and push round-trip when History API exists', () => {
    if (typeof history === 'undefined' || typeof window === 'undefined') {
      return
    }
    replacePocketView('scene')
    assert.deepEqual(readPocketHistoryState(), { pocket: true, view: 'scene' })
    assert.equal(isPocketHistoryTop('scene'), true)

    pushPocketView('studio')
    assert.deepEqual(readPocketHistoryState(), { pocket: true, view: 'studio' })

    pushPocketView('studio-chat')
    assert.equal(isPocketHistoryTop('studio-chat'), true)

    pushPocketView('settings', { settingsPage: 'ai-byok-catalog' })
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'settings',
      settingsPage: 'ai-byok-catalog',
    })

    pushPocketView('library', { libraryDetailAppId: 'app-1' })
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'library',
      libraryDetailAppId: 'app-1',
    })

    pushPocketView('library', { librarySurface: 'chats' })
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'library',
      librarySurface: 'chats',
    })

    pushPocketView('library', {
      librarySurface: 'manage',
      libraryPane: 'permissions',
      libraryPermissionAppId: 'app-2',
    })
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'library',
      librarySurface: 'manage',
      libraryPane: 'permissions',
      libraryPermissionAppId: 'app-2',
    })
    assert.equal(
      readPocketHistoryState({
        pocket: true,
        view: 'library',
        libraryPane: 'nope',
      }),
      null,
    )

    assert.deepEqual(
      readPocketHistoryState({ pocket: true, view: 'library' }),
      { pocket: true, view: 'library' },
    )
    assert.equal(
      readPocketHistoryState({
        pocket: true,
        view: 'library',
        librarySurface: 'nope',
      }),
      null,
    )

    pushPocketView('discover', { discoverPane: 'builtin' })
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'discover',
      discoverPane: 'builtin',
    })

    pushPocketView('run', {
      presentation: 'workbench',
      appId: 'app-landscape',
    })
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'run',
      presentation: 'workbench',
      appId: 'app-landscape',
    })

    replacePocketView('scene')
  })

  it('settings drill-down stack keeps settingsPage on each push', () => {
    if (typeof history === 'undefined' || typeof window === 'undefined') {
      return
    }
    replacePocketView('settings', { settingsPage: 'root' })
    pushPocketView('settings', { settingsPage: 'online' })
    pushPocketView('settings', { settingsPage: 'online-experience' })
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'settings',
      settingsPage: 'online-experience',
    })
    assert.equal(isPocketHistoryTop('settings'), true)
    replacePocketView('scene')
  })

  it('online hub back target is settings root on the history stack', () => {
    if (typeof history === 'undefined' || typeof window === 'undefined') {
      return
    }
    replacePocketView('settings', { settingsPage: 'root' })
    pushPocketView('settings', { settingsPage: 'online' })
    assert.equal(peelSettingsPage('online'), 'root')
    assert.equal(isPocketHistoryTop('settings'), true)
    history.back()
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'settings',
      settingsPage: 'root',
    })
    replacePocketView('scene')
  })

  it('back from run opened on a Discover list returns to that list', () => {
    if (typeof history === 'undefined' || typeof window === 'undefined') {
      return
    }
    replacePocketView('discover', { discoverPane: 'menu' })
    pushPocketView('discover', { discoverPane: 'builtin' })
    pushPocketView('run', { presentation: 'workbench', appId: 'trial-1' })
    history.back()
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'discover',
      discoverPane: 'builtin',
    })
    replacePocketView('scene')
  })

  it('rejects invalid settingsPage on read', () => {
    assert.equal(
      readPocketHistoryState({
        pocket: true,
        view: 'settings',
        settingsPage: 'not-real',
      }),
      null,
    )
  })

  it('rejects empty libraryDetailAppId on read', () => {
    assert.equal(
      readPocketHistoryState({
        pocket: true,
        view: 'library',
        libraryDetailAppId: '',
      }),
      null,
    )
  })

  it('rejects empty discoverOfficialId on read', () => {
    assert.equal(
      readPocketHistoryState({
        pocket: true,
        view: 'discover',
        discoverPane: 'builtin',
        discoverOfficialId: '',
      }),
      null,
    )
  })

  it('rejects invalid discoverPane on read', () => {
    assert.equal(
      readPocketHistoryState({
        pocket: true,
        view: 'discover',
        discoverPane: 'apps',
      }),
      null,
    )
  })

  it('discover list back target is discover menu on the history stack', () => {
    if (typeof history === 'undefined' || typeof window === 'undefined') {
      return
    }
    replacePocketView('discover', { discoverPane: 'menu' })
    pushPocketView('discover', { discoverPane: 'builtin' })
    assert.equal(isPocketHistoryTop('discover'), true)
    history.back()
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'discover',
      discoverPane: 'menu',
    })
    replacePocketView('scene')
  })

  it('backOrHome peels History when an entry sits under the page', () => {
    if (typeof history === 'undefined' || typeof window === 'undefined') {
      return
    }
    replacePocketView('scene')
    pushPocketView('settings', { settingsPage: 'application-update' })
    assert.equal(canHistoryPeel(), true)
    assert.equal(isPocketHistoryTop('settings'), true)
    assert.equal(backOrHome(() => replacePocketView('scene')), 'back')
    assert.deepEqual(readPocketHistoryState(), { pocket: true, view: 'scene' })
    replacePocketView('scene')
  })

  it('leaveHostLauncherToHome always goes home and never peels History', () => {
    const prev = globalThis.history
    Object.defineProperty(globalThis, 'history', {
      configurable: true,
      value: {
        length: 3,
        back() {
          throw new Error('launcher root must not history.back')
        },
        state: { pocket: true, view: 'library' },
      },
    })
    try {
      let homes = 0
      assert.equal(
        leaveHostLauncherToHome(() => {
          homes += 1
        }),
        'home',
      )
      assert.equal(homes, 1)
    } finally {
      Object.defineProperty(globalThis, 'history', {
        configurable: true,
        value: prev,
      })
    }
  })

  it('dock host pages leave to Home by replace, not History peel', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const nav = readFileSync(join(here, '../app/useAppNavigation.ts'), 'utf8')
    const discover = readFileSync(join(here, '../views/DiscoverView.tsx'), 'utf8')
    const settings = readFileSync(join(here, '../views/SettingsView.tsx'), 'utf8')
    assert.match(nav, /leaveHostLauncherToHome\(goHomeFromBack\)/)
    assert.match(nav, /if \(v === 'library'\)/)
    assert.match(nav, /libraryDetailAppIdRef\.current/)
    assert.match(discover, /if \(from === 'menu'\) \{/)
    assert.match(discover, /leaveHostLauncherToHome/)
    assert.doesNotMatch(discover, /if \(from === 'menu'\) return false/)
    assert.match(settings, /from === 'root'/)
    assert.match(settings, /leaveHostLauncherToHome\(goHostHome\)/)
  })

  it('backOrHome goes home when History cannot peel', () => {
    const prev = globalThis.history
    Object.defineProperty(globalThis, 'history', {
      configurable: true,
      value: {
        length: 1,
        back() {
          throw new Error('should not history.back')
        },
        state: { pocket: true, view: 'settings' },
      },
    })
    try {
      let homes = 0
      assert.equal(canHistoryPeel(), false)
      assert.equal(
        backOrHome(() => {
          homes += 1
        }),
        'home',
      )
      assert.equal(homes, 1)
    } finally {
      Object.defineProperty(globalThis, 'history', {
        configurable: true,
        value: prev,
      })
    }
  })

  it('rejects empty appId on read', () => {
    assert.equal(
      readPocketHistoryState({
        pocket: true,
        view: 'run',
        appId: '',
      }),
      null,
    )
  })
})

describe('nextRunStackDepth', () => {
  it('tracks landscape double push and peel', () => {
    let d = 0
    d = nextRunStackDepth(d, 'scene', 'run', 'push')
    assert.equal(d, 1)
    d = nextRunStackDepth(d, 'run', 'run', 'push')
    assert.equal(d, 2)
    d = nextRunStackDepth(d, 'run', 'run', 'pop')
    assert.equal(d, 1)
    d = nextRunStackDepth(d, 'run', 'scene', 'pop')
    assert.equal(d, 0)
  })

  it('replace onto run from scene is depth 1', () => {
    assert.equal(nextRunStackDepth(0, 'scene', 'run', 'replace'), 1)
    assert.equal(nextRunStackDepth(2, 'run', 'run', 'replace'), 2)
  })

  it('leaving run via replace clears depth', () => {
    assert.equal(nextRunStackDepth(2, 'run', 'scene', 'replace'), 0)
  })
})

describe('goHomeHistoryAction', () => {
  it('replaces single run layer and goes back multi-layer', () => {
    assert.deepEqual(goHomeHistoryAction(0), { kind: 'replace' })
    assert.deepEqual(goHomeHistoryAction(1), { kind: 'replace' })
    assert.deepEqual(goHomeHistoryAction(2), { kind: 'go', delta: -2 })
    assert.deepEqual(goHomeHistoryAction(3), { kind: 'go', delta: -3 })
  })
})

describe('landscapeRunHistoryModes', () => {
  it('replaces underlayer when already on run', () => {
    assert.deepEqual(landscapeRunHistoryModes(true), {
      underlayer: 'replace',
      standalone: 'push',
    })
    assert.deepEqual(landscapeRunHistoryModes(false), {
      underlayer: 'push',
      standalone: 'push',
    })
  })
})

describe('shortcutOpenHistoryModes', () => {
  it('always pushes so the boot host stays under run', () => {
    assert.deepEqual(shortcutOpenHistoryModes(), {
      underlayer: 'push',
      standalone: 'push',
    })
  })

  it('seeds scene then peels standalone → workbench → host', () => {
    if (typeof history === 'undefined' || typeof window === 'undefined') {
      return
    }
    replacePocketView('run', { presentation: 'standalone', appId: 'stale' })
    ensureHostEntryForShortcutOpen()
    assert.deepEqual(readPocketHistoryState(), { pocket: true, view: 'scene' })
    const modes = shortcutOpenHistoryModes()
    pushPocketView('run', {
      presentation: 'workbench',
      appId: 'pin',
    })
    pushPocketView('run', {
      presentation: 'standalone',
      appId: 'pin',
    })
    assert.equal(modes.underlayer, 'push')
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'run',
      presentation: 'standalone',
      appId: 'pin',
    })
    history.back()
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'run',
      presentation: 'workbench',
      appId: 'pin',
    })
    history.back()
    assert.deepEqual(readPocketHistoryState(), { pocket: true, view: 'scene' })
  })

  it('keeps an existing host entry', () => {
    if (typeof history === 'undefined' || typeof window === 'undefined') {
      return
    }
    replacePocketView('scene')
    ensureHostEntryForShortcutOpen()
    assert.deepEqual(readPocketHistoryState(), { pocket: true, view: 'scene' })
  })
})

describe('resolveStudioLeaveToRunAction', () => {
  it('replaces studio after create so back from run leaves modify', () => {
    assert.deepEqual(
      resolveStudioLeaveToRunAction({
        topView: 'studio',
        openedFromRun: false,
      }),
      { kind: 'replace' },
    )
  })

  it('pops studio-chat then replaces when create left a chat layer', () => {
    assert.deepEqual(
      resolveStudioLeaveToRunAction({
        topView: 'studio-chat',
        openedFromRun: false,
      }),
      { kind: 'pop-then-replace', delta: 1 },
    )
  })

  it('pops back to the existing run when studio was opened from run', () => {
    assert.deepEqual(
      resolveStudioLeaveToRunAction({
        topView: 'studio',
        openedFromRun: true,
      }),
      { kind: 'pop', delta: 1 },
    )
    assert.deepEqual(
      resolveStudioLeaveToRunAction({
        topView: 'studio-chat',
        openedFromRun: true,
      }),
      { kind: 'pop', delta: 2 },
    )
  })

  it('replaces when opened from run but History cannot peel', () => {
    assert.deepEqual(
      resolveStudioLeaveToRunAction({
        topView: 'studio',
        openedFromRun: true,
        canPeel: false,
      }),
      { kind: 'replace' },
    )
  })
})

describe('resolveStudioLeaveToHomeAction', () => {
  it('peels studio then replaces so a host tab is not left under Home', () => {
    assert.deepEqual(
      resolveStudioLeaveToHomeAction({
        topView: 'studio',
      }),
      { kind: 'pop-then-replace', delta: 1 },
    )
    assert.deepEqual(
      resolveStudioLeaveToHomeAction({
        topView: 'studio-chat',
      }),
      { kind: 'pop-then-replace', delta: 2 },
    )
  })

  it('does not replace Home over an already-opened run', () => {
    assert.equal(shouldReplaceHomeAfterStudioPeel('studio'), true)
    assert.equal(shouldReplaceHomeAfterStudioPeel('scene'), true)
    assert.equal(shouldReplaceHomeAfterStudioPeel('run'), false)
  })

  it('replaces when History cannot peel on the way home', () => {
    assert.deepEqual(
      resolveStudioLeaveToHomeAction({
        topView: 'studio',
        canPeel: false,
      }),
      { kind: 'replace' },
    )
  })

  it('goHome peels Studio then replaces Home instead of go(-(studio+host))', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const nav = readFileSync(join(here, '../app/useAppNavigation.ts'), 'utf8')
    assert.match(nav, /resolveStudioLeaveToHomeAction/)
    assert.match(nav, /isStudioHistoryTop\(readPocketHistoryState\(\)\?\.view\)/)
    assert.match(nav, /peelHistoryThen\(leaveHome\.delta/)
    assert.match(nav, /shouldReplaceHomeAfterStudioPeel\(viewRef\.current\)/)
    assert.doesNotMatch(nav, /history\.go\(leaveHome\.delta\)/)
  })
})

describe('resolveStudioLeaveToBackAction', () => {
  it('peels studio layers and does not replace with run', () => {
    assert.deepEqual(
      resolveStudioLeaveToBackAction({ topView: 'studio' }),
      { kind: 'pop', delta: 1 },
    )
    assert.deepEqual(
      resolveStudioLeaveToBackAction({ topView: 'studio-chat' }),
      { kind: 'pop', delta: 2 },
    )
  })

  it('goes home when History cannot peel', () => {
    assert.deepEqual(
      resolveStudioLeaveToBackAction({
        topView: 'studio',
        canPeel: false,
      }),
      { kind: 'home' },
    )
  })

  it('sync-replaces known host on single-layer peel; peels otherwise', () => {
    assert.deepEqual(
      resolveStudioLeaveBackPaint({
        action: { kind: 'pop', delta: 1 },
        reveal: { view: 'library', librarySurface: 'chats' },
      }),
      {
        kind: 'replace',
        reveal: { view: 'library', librarySurface: 'chats' },
      },
    )
    assert.deepEqual(
      resolveStudioLeaveBackPaint({
        action: { kind: 'pop', delta: 1 },
        reveal: { view: 'scene' },
      }),
      { kind: 'replace', reveal: { view: 'scene' } },
    )
    assert.deepEqual(
      resolveStudioLeaveBackPaint({
        action: { kind: 'pop', delta: 2 },
        reveal: { view: 'library', librarySurface: 'chats' },
      }),
      { kind: 'pop', delta: 2 },
    )
    assert.deepEqual(
      resolveStudioLeaveBackPaint({
        action: { kind: 'pop', delta: 1 },
        reveal: null,
      }),
      { kind: 'pop', delta: 1 },
    )
  })

  it('create conversation leave peels History instead of opening RunView', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const app = readAppSource()
    const leave = readFileSync(join(here, 'studio/leave.ts'), 'utf8')
    assert.match(app, /resolveStudioLeaveToBackAction/)
    assert.match(app, /resolveStudioLeaveBackPaint/)
    assert.match(app, /navigateView\('library', 'replace'/)
    assert.match(app, /applyingHistoryRef\.current = true/)
    assert.match(app, /history\.go\(-1\)/)
    assert.match(app, /history\.go\(-paint\.delta\)/)
    assert.doesNotMatch(app, /flushSync/)
    assert.match(leave, /leaveStudioToBack/)
    assert.match(leave, /setCreatePreviewMode\('off'\)/)
    assert.doesNotMatch(
      leave,
      /dest === 'home' \|\| previewHome \? 'home' : 'run'/,
    )
  })
})

describe('resolveUnhandledSystemBackAction', () => {
  it('finishes only from Home; every other view reloads host home', () => {
    assert.equal(resolveUnhandledSystemBackAction('scene'), 'finish')
    assert.equal(resolveUnhandledSystemBackAction('home'), 'finish')
    assert.equal(resolveUnhandledSystemBackAction('library'), 'home')
    assert.equal(resolveUnhandledSystemBackAction('run'), 'home')
    assert.equal(resolveUnhandledSystemBackAction('studio'), 'home')
    assert.equal(resolveUnhandledSystemBackAction('settings'), 'home')
    assert.equal(resolveUnhandledSystemBackAction('discover'), 'home')
    assert.equal(resolveUnhandledSystemBackAction('onboarding'), 'home')
    assert.equal(resolveUnhandledSystemBackAction(null), 'home')
    assert.equal(resolveUnhandledSystemBackAction(''), 'home')
    assert.notEqual(resolveUnhandledSystemBackAction('library'), 'goBack')
  })

  it('JS result: missing or throw is home; false is exit; never lastBack', () => {
    assert.equal(resolveHostBackJsResult(undefined), 'home')
    assert.equal(resolveHostBackJsResult(() => 'home'), 'home')
    assert.equal(
      resolveHostBackJsResult(() => {
        throw new Error('dead')
      }),
      'home',
    )
    assert.equal(resolveHostBackJsResult(() => true), '1')
    assert.equal(resolveHostBackJsResult(() => false), 'exit')
  })

  it('install-app back finishes only on live exit and reloads ?home=1', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const main = readFileSync(
      join(
        here,
        '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/MainActivity.kt',
      ),
      'utf8',
    )
    assert.match(main, /typeof h!=='function'\)return 'home'/)
    assert.match(main, /catch\(e\)\{return 'home'/)
    assert.match(main, /raw == "exit"/)
    assert.match(main, /returnToHostHome\(\)/)
    assert.match(main, /index.html\?home=1/)
    assert.doesNotMatch(main, /__sepzokLastBack&&window\.__sepzokLastBack\.view/)
    assert.doesNotMatch(
      main,
      /if \(webView\.canGoBack\(\)\) webView\.goBack\(\) else finish\(\)/,
    )
    assert.doesNotMatch(main, /finishHome \|\| BuildConfig\.PLAYER/)
    const backBlock = main.slice(
      main.indexOf('override fun handleOnBackPressed'),
      main.indexOf('private fun loadStartUrl'),
    )
    assert.match(backBlock, /if \(finishHome\) \{\s*finish\(\)/)
    assert.doesNotMatch(backBlock, /BuildConfig\.PLAYER/)
  })
})

describe('resolveStudioLeaveToRun wiring', () => {
  it('system back leaves Studio instead of peeling leftover studio-chat', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const router = readFileSync(join(here, '../app/AppRouter.tsx'), 'utf8')
    const app = readAppSource()
    const view = readStudioViewSource()
    assert.match(router, /performStudioLeaveRef\.current\(entryRef, 'system-back'\)/)
    assert.doesNotMatch(
      router,
      /if \(isPocketHistoryTop\('studio-chat'\)\) \{\s*history\.back\(\)/,
    )
    assert.match(app, /canPeel:\s*canHistoryPeel\(\)/)
    assert.match(
      view,
      /if \(technicalChat && chatOpen && !isPocketHistoryTop\('studio-chat'\)\)/,
    )
    assert.doesNotMatch(
      view,
      /app\.messages\.length === 0 \|\| initialOpenChat/,
    )
  })
})

describe('resolveRunResumeAppId', () => {
  it('prefers history appId then active then last', () => {
    assert.equal(
      resolveRunResumeAppId({
        historyAppId: 'h',
        activeId: 'a',
        lastAppId: 'l',
      }),
      'h',
    )
    assert.equal(
      resolveRunResumeAppId({
        historyAppId: '',
        activeId: 'a',
        lastAppId: 'l',
      }),
      'a',
    )
    assert.equal(
      resolveRunResumeAppId({
        historyAppId: null,
        activeId: null,
        lastAppId: 'l',
      }),
      'l',
    )
    assert.equal(
      resolveRunResumeAppId({
        historyAppId: '  ',
        activeId: null,
        lastAppId: null,
      }),
      null,
    )
  })
})

describe('shortcut open wiring', () => {
  const here = dirname(fileURLToPath(import.meta.url))

  it('open-query launch keeps host under the run stack', () => {
    const src = readFileSync(join(here, '../app/useShareRouting.ts'), 'utf8')
    assert.match(src, /ensureHostEntryForShortcutOpen/)
    assert.match(src, /shortcutOpenHistoryModes/)
    assert.match(src, /markShortcutLaunchSession/)
    assert.doesNotMatch(
      src,
      /navigateView\('run',\s*'replace',\s*\{\s*presentation:\s*'workbench'/,
    )
  })

  it('standalone runner chrome exposes return-to-host', () => {
    const src = readFileSync(join(here, '../views/RunView.tsx'), 'utf8')
    assert.match(src, /runner-host-exit/)
    assert.match(src, /chrome\.run\.returnHost/)
    assert.match(src, /onClick=\{onBack\}/)
    assert.match(src, /runner-host-more/)
    assert.match(src, /studio\.report\.action/)
    assert.match(src, /requestOpenAppReport/)
    assert.match(src, /landscape-workbench-gate-actions/)
  })
})

describe('iOS / Android system-back probe parity', () => {
  const here = dirname(fileURLToPath(import.meta.url))
  const repo = join(here, '../..')
  /** Core mapping both natives must share (see resolveHostBackJsResult). */
  const probeCore =
    /window\.__sepzokHandleBack[\s\S]*?return '1'[\s\S]*?return 'exit'[\s\S]*?return 'home'/

  it('Android MainActivity evaluates the live gate (never WebView.goBack)', () => {
    const src = readFileSync(
      join(
        repo,
        'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/MainActivity.kt',
      ),
      'utf8',
    )
    assert.match(src, probeCore)
    assert.match(src, /OnBackPressedCallback/)
    assert.match(src, /returnToHostHome/)
    assert.doesNotMatch(
      src.slice(src.indexOf('OnBackPressedCallback')),
      /webView\.goBack\(\)/,
    )
  })

  it('iOS RootViewController edge-swipe uses the same probe; WK history gestures stay off', () => {
    const root = readFileSync(
      join(repo, 'apps/ios-shell/Sepzok/Shell/RootViewController.swift'),
      'utf8',
    )
    const bridge = readFileSync(
      join(repo, 'apps/ios-shell/Sepzok/Shell/BridgeScript.swift'),
      'utf8',
    )
    assert.match(bridge, probeCore)
    assert.match(bridge, /static let hostBackProbe/)
    assert.match(root, /UIScreenEdgePanGestureRecognizer/)
    assert.match(root, /edges = \.left/)
    assert.match(root, /BridgeScript\.hostBackProbe/)
    assert.match(root, /allowsBackForwardNavigationGestures = false/)
    assert.match(root, /returnToHostHome/)
    assert.match(root, /iOS has no public/)
    assert.doesNotMatch(root, /webView\.goBack\(/)
  })
})

describe('openAppFromPort (port View)', () => {
  const here = dirname(fileURLToPath(import.meta.url))

  function hostStub(
    currentView: string,
    track: {
      navigates: Array<{
        mode: 'push' | 'replace'
        extras: { presentation: string; appId: string }
      }>
      openRuns: Array<{ id: string; opts?: { historyMode?: 'push' | 'replace' } }>
      state: { lastAppId: string | null; activeId: string | null; presentation: string | null }
    },
    openRunImpl?: (id: string, opts?: { historyMode?: 'push' | 'replace' }) => void,
  ) {
    return {
      currentView,
      setLastAppId: (id: string) => {
        track.state.lastAppId = id
      },
      setActiveId: (id: string) => {
        track.state.activeId = id
      },
      setAppPresentation: (presentation: 'workbench' | 'standalone') => {
        track.state.presentation = presentation
      },
      navigateView: (
        _next: 'run',
        mode: 'push' | 'replace',
        extras: { presentation: 'workbench' | 'standalone'; appId: string },
      ) => {
        track.navigates.push({ mode, extras })
      },
      openRun: (id: string, opts?: { historyMode?: 'push' | 'replace' }) => {
        track.openRuns.push({ id, opts })
        openRunImpl?.(id, opts)
      },
    }
  }

  it('useAppOpenRun registers port open via openAppFromPort', () => {
    const src = readFileSync(join(here, '../app/useAppOpenRun.ts'), 'utf8')
    assert.match(src, /openAppFromPort\(appId,/)
    assert.match(src, /setPortRouterOpenApp\(openFromPort\)/)
    assert.doesNotMatch(
      src,
      /const historyMode = onRun \? 'replace' : 'push'[\s\S]*navigateView\('run', historyMode/,
    )
  })

  it('from scene: only delegates to openRun without port navigateView', () => {
    const track = {
      navigates: [] as Array<{
        mode: 'push' | 'replace'
        extras: { presentation: string; appId: string }
      }>,
      openRuns: [] as Array<{ id: string; opts?: { historyMode?: 'push' | 'replace' } }>,
      state: { lastAppId: null as string | null, activeId: null as string | null, presentation: null as string | null },
    }
    openAppFromPort('peer-app', hostStub('scene', track))
    assert.equal(track.navigates.length, 0)
    assert.equal(track.state.lastAppId, null)
    assert.deepEqual(track.openRuns, [{ id: 'peer-app', opts: undefined }])
  })

  it('from run: sync replace workbench appId then openRun with replace', () => {
    const track = {
      navigates: [] as Array<{
        mode: 'push' | 'replace'
        extras: { presentation: string; appId: string }
      }>,
      openRuns: [] as Array<{ id: string; opts?: { historyMode?: 'push' | 'replace' } }>,
      state: { lastAppId: null as string | null, activeId: null as string | null, presentation: null as string | null },
    }
    openAppFromPort('callee-app', hostStub('run', track))
    assert.equal(track.navigates.length, 1)
    assert.equal(track.navigates[0]?.mode, 'replace')
    assert.deepEqual(track.navigates[0]?.extras, {
      presentation: 'workbench',
      appId: 'callee-app',
    })
    assert.equal(track.state.lastAppId, 'callee-app')
    assert.equal(track.state.activeId, 'callee-app')
    assert.equal(track.state.presentation, 'workbench')
    assert.deepEqual(track.openRuns, [
      { id: 'callee-app', opts: { historyMode: 'replace' } },
    ])
    assert.equal(
      track.navigates.filter((n) => n.mode === 'push').length,
      0,
    )
  })

  it('from scene: openRun failure leaves port navigateView untouched', () => {
    const track = {
      navigates: [] as Array<{
        mode: 'push' | 'replace'
        extras: { presentation: string; appId: string }
      }>,
      openRuns: [] as Array<{ id: string; opts?: { historyMode?: 'push' | 'replace' } }>,
      state: { lastAppId: null as string | null, activeId: null as string | null, presentation: null as string | null },
    }
    openAppFromPort(
      'missing-app',
      hostStub('scene', track, () => {
        /* openRun aborted before any navigateView */
      }),
    )
    assert.equal(track.navigates.length, 0)
    assert.equal(track.navigates.filter((n) => n.mode === 'push').length, 0)
  })
})
