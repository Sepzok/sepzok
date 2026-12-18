import { observeHostLayout } from './ui/observeHostLayout.ts'
import { readComponentsCss, readLibraryCss } from '../../scripts/lib/read-styles-source.mjs'
import { readSettingsCss } from '../../scripts/lib/read-settings-css.mjs'
import { readLibraryViewSource } from '../../scripts/lib/read-app-source.mjs'
import { readStudioCss } from '../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { readStyleBundle } from '../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('viewport keyboard assist source', () => {
  it('refreshes iOS home coordinates on activation even with unchanged bounds', () => {
    const controller = readFileSync(join(here, '../../apps/ios-shell/Sepzok/Shell/RootViewController.swift'), 'utf8')
    const bridge = readFileSync(join(here, '../../apps/ios-shell/Sepzok/Shell/BridgeScript.swift'), 'utf8')
    const dock = readFileSync(join(here, '../components/HomeChatDock.tsx'), 'utf8')
    assert.match(controller, /#selector\(restoreActiveLayout\), name: UIApplication.didBecomeActiveNotification/)
    assert.match(controller, /func restoreActiveLayout\(\) \{[\s\S]*?applyInsetsToDocument\(\)\s*\}/)
    assert.match(bridge, /dispatchEvent\(new Event\('sepzok-ios-layout'\)\)/)
    assert.match(dock, /observeHostLayout\(push\)/)
  })

  it('uses current iOS keyboard coverage after system sheets, even without a resize', () => {
    const controller = readFileSync(join(here, '../../apps/ios-shell/Sepzok/Shell/RootViewController.swift'), 'utf8')
    assert.doesNotMatch(controller, /keyboardFrameEndUserInfoKey/)
    // A guide alone doesn't trigger viewDidLayoutSubviews on keyboard-only changes.
    assert.ok(controller.includes('view.addSubview(keyboardRegion)'))
    assert.ok(controller.includes('keyboardRegion.topAnchor.constraint(equalTo: view.keyboardLayoutGuide.topAnchor)'))
    assert.match(controller, /view\.bounds\.intersection\(view\.keyboardLayoutGuide\.layoutFrame\)/)
    assert.match(controller, /!frame\.isEmpty[\s\S]*?frame\.height > view\.safeAreaInsets\.bottom else \{ return 0 \}/)
    assert.match(controller, /viewDidLayoutSubviews\(\)[\s\S]*?\|\| keyboardOverlap != lastKeyboardBottom \{[\s\S]*?applyInsetsToDocument\(\)/)
    assert.match(controller, /func applyInsetsToDocument\(\)[\s\S]*?lastKeyboardBottom = keyboardOverlap[\s\S]*?injectCachedInsets\(\)/)
  })

  it('remeasures moved anchors on every native layout and stops after cleanup', () => {
    const host = new EventTarget()
    let top = 80
    const positions: number[] = []
    const stop = observeHostLayout(() => positions.push(top), host)
    const events = ['sepzok-ios-layout', 'sepzok-ios-layout', 'sepzok-android-layout', 'resize']
    for (const event of events) {
      top += 10
      host.dispatchEvent(new Event(event))
    }
    stop()
    for (const event of events) host.dispatchEvent(new Event(event))
    assert.deepEqual(positions, [90, 100, 110, 120])
  })

  it('scrolls library-assistant compose chat like panel-foot', () => {
    const src = readFileSync(join(here, 'viewport.ts'), 'utf8')
    assert.match(src, /library-assistant-compose/)
    assert.match(src, /library-assistant-panel \.host-chat-composer/)
    assert.match(src, /library-assistant-chat/)
    assert.match(src, /scrollLibraryAssistantComposer/)
    assert.match(src, /scrollPanelComposer/)
    assert.match(src, /studio-dock/)
    assert.match(src, /studio-composer/)
    assert.match(src, /home-pager-chrome-search-bar/)
    assert.match(src, /home-chat-dock-search/)
    assert.doesNotMatch(src, /home-chat-dock-form/)
    assert.doesNotMatch(src, /home-chat-dock-input/)
    assert.match(src, /stableLayoutHeight/)
    assert.match(src, /iosShellLayoutHeightPx/)
    assert.match(src, /nativeShellLayoutHeightPx/)
    assert.match(src, /--ios-layout-height/)
    assert.match(src, /--android-layout-height/)
    assert.match(src, /--vvh-closed/)
    assert.match(src, /sepzok-ios-layout/)
    assert.match(src, /sepzok-android-layout/)
    assert.match(src, /visibilitychange/)
    assert.match(src, /pageshow/)
    assert.match(src, /__sepzokApplyHostViewport/)
    assert.doesNotMatch(src, /setRootPx\(root, '--vvh', `\$\{window\.innerHeight\}px`\)/)
  })

  it('scrolls host chat sheet and create process transcript on foot composer focus', () => {
    const src = readFileSync(join(here, 'viewport.ts'), 'utf8')
    assert.match(src, /scrollHostChatSheetComposer/)
    assert.match(src, /host-chat-context-sheet/)
    assert.match(src, /host-chat-thread-list/)
    assert.match(src, /scrollCreateProcessComposer/)
    assert.match(src, /studio-create-sheet-foot \.studio-composer/)
    assert.match(src, /studio-create-process-scroll/)
    // Create foot must be handled before the bare studio-composer early return.
    const createAt = src.indexOf("'.studio-create-sheet-foot .studio-composer'")
    const bareAt = src.indexOf("'.studio-dock, .studio-composer'")
    assert.ok(createAt >= 0 && bareAt >= 0, 'both create-foot and bare composer guards')
    assert.ok(
      createAt < bareAt,
      'create sheet foot composer must scroll transcript before studio-composer bail',
    )
  })

  it('keeps the feedback compose field in the visible band while the IME is open', () => {
    const src = readFileSync(join(here, 'viewport.ts'), 'utf8')
    assert.match(src, /scrollFeedbackComposer/)
    assert.match(src, /user-feedback-modal/)
    assert.match(src, /help-feedback-thread/)
    assert.match(src, /\.modal-body/)
    assert.doesNotMatch(src, /block:\s*'center'/)
  })

  it('resets locked shell scroll and blocks focus scrollIntoView on non-scrollports', () => {
    const src = readFileSync(join(here, 'viewport.ts'), 'utf8')
    assert.match(src, /LOCKED_SHELL_SELECTOR/)
    assert.match(src, /function resetLockedShellScroll/)
    assert.match(src, /resetLockedShellScroll\(\)/)
    assert.match(src, /onCaptureScroll/)
    assert.match(
      src,
      /document\.addEventListener\('scroll', onCaptureScroll, \{\s*capture:\s*true,\s*passive:\s*true,\s*\}\)/,
    )
    assert.match(
      src,
      /document\.removeEventListener\('scroll', onCaptureScroll, \{ capture: true \}\)/,
    )
    assert.doesNotMatch(src, /scrollIntoView\(/)
  })
})

describe('locked host shell overflow clip', () => {
  const hostChrome = readStyleBundle(join(here, '../styles/host-chrome.css'))
  const studio = readStudioCss()
  const previewDevice = readFileSync(
    join(here, '../styles/preview-device.css'),
    'utf8',
  )

  const shellSelectors: { css: string; pattern: RegExp; label: string }[] = [
    {
      css: hostChrome,
      pattern: /html,\s*body\s*\{[^}]*overflow:\s*hidden[^}]*overflow:\s*clip/s,
      label: 'html, body',
    },
    {
      css: hostChrome,
      pattern: /#root\s*\{[^}]*overflow:\s*hidden[^}]*overflow:\s*clip/s,
      label: '#root',
    },
    {
      css: hostChrome,
      pattern: /\.app-shell\s*\{[^}]*overflow:\s*hidden[^}]*overflow:\s*clip/s,
      label: '.app-shell',
    },
    {
      css: hostChrome,
      pattern:
        /\.app-shell\s*>\s*main\s*\{[^}]*overflow:\s*hidden[^}]*overflow:\s*clip/s,
      label: '.app-shell > main',
    },
    {
      css: hostChrome,
      pattern: /\.main-immersive\s*\{[^}]*overflow:\s*hidden[^}]*overflow:\s*clip/s,
      label: '.main-immersive',
    },
    {
      css: studio,
      pattern: /\.studio\s*\{[^}]*overflow:\s*hidden[^}]*overflow:\s*clip/s,
      label: '.studio',
    },
    {
      css: studio,
      pattern: /\.studio-body\s*\{[^}]*overflow:\s*hidden[^}]*overflow:\s*clip/s,
      label: '.studio-body',
    },
    {
      css: studio,
      pattern:
        /\.studio-preview-host\s*\{[^}]*overflow:\s*hidden[^}]*overflow:\s*clip/s,
      label: '.studio-preview-host',
    },
    {
      css: studio,
      pattern:
        /\.base-chat-page-body\s*\{[^}]*overflow:\s*hidden[^}]*overflow:\s*clip/s,
      label: '.base-chat-page-body',
    },
    {
      css: studio,
      pattern:
        /\.studio-create-sheet\.is-plan-floor\s+\.studio-create-sheet-body\s*\{[^}]*overflow:\s*hidden[^}]*overflow:\s*clip/s,
      label: '.studio-create-sheet.is-plan-floor .studio-create-sheet-body',
    },
    {
      css: studio,
      pattern:
        /\.studio-create-stage\s*\{[^}]*overflow:\s*hidden[^}]*overflow:\s*clip/s,
      label: '.studio-create-stage',
    },
    {
      css: previewDevice,
      pattern:
        /\.preview-float-screen\s*\{[^}]*overflow:\s*hidden[^}]*overflow:\s*clip/s,
      label: '.preview-float-screen',
    },
  ]

  for (const { css, pattern, label } of shellSelectors) {
    it(`pairs overflow: clip after hidden on ${label}`, () => {
      assert.match(css, pattern, label)
    })
  }
})

describe('ios text-entry font size (no focus zoom)', () => {
  it('keeps host text fields at least 16px so WKWebView does not zoom', () => {
    const host = readStyleBundle(join(here, '../styles/host-chrome.css'))
    const home = readFileSync(join(here, '../styles/in-use-home.css'), 'utf8')
    const librarySearch = readFileSync(
      join(here, '../styles/library-search.css'),
      'utf8',
    )
    assert.doesNotMatch(home, /\.home-chat-dock-input\s*\{/)
    assert.doesNotMatch(home, /\.home-chat-dock-send\s*\{/)
    assert.doesNotMatch(home, /\.home-chat-dock-search-input\s*\{/)
    assert.match(
      librarySearch,
      /\.library-apps-search-input\s*\{[^}]*font-size:\s*16px/s,
    )
    assert.match(
      host,
      /input:not\(\[type='button'\]\)[\s\S]*font-size:\s*16px/,
    )
    assert.match(
      host,
      /@media\s*\(any-pointer:\s*coarse\)[\s\S]*font-size:\s*16px\s*!important/,
    )
  })
})

describe('host css ime token', () => {
  it('defines --ime-bottom and consumers', () => {
    const host = readStyleBundle(join(here, '../styles/host-chrome.css'))
    const library = readLibraryCss()
    const shell = readStyleBundle(join(here, '../styles/shell-nav.css'))
    const studio = readStudioCss()
    assert.match(host, /--ime-bottom:\s*max\(/)
    assert.match(host, /--vvh-closed:\s*100dvh/)
    assert.match(
      host,
      /\.app-shell\s*\{[^}]*padding-bottom:\s*max\(\s*var\(--safe-bottom\),\s*var\(--ime-bottom/s,
    )
    assert.match(
      studio,
      /\.studio\.is-create-sheet:not\(\.is-create-preview-framed\):not\(\.is-create-preview-full\)\s+\.studio-body\s*\{[^}]*height:\s*calc\(\s*var\(--vvh-closed/s,
    )
    assert.match(
      studio,
      /\.studio\.is-create-sheet:not\(\.is-create-preview-framed\):not\(\.is-create-preview-full\)\s+\.studio-body\s*\{[^}]*--safe-bottom/s,
    )
    // Comment may mention --ime-bottom; the height calc must not subtract it.
    assert.doesNotMatch(
      studio,
      /\.studio\.is-create-sheet:not\(\.is-create-preview-framed\):not\(\.is-create-preview-full\)\s+\.studio-body\s*\{[^}]*height:\s*calc\([^;]*--ime-bottom/s,
    )
    assert.doesNotMatch(
      host,
      /html\.keyboard-open[\s\S]*:has\(\.studio-stage\)[\s\S]*--keyboard-inset/,
    )
    const contextSheet = readFileSync(
      join(here, '../components/contextSheet/context-sheet.css'),
      'utf8',
    )
    assert.match(
      contextSheet,
      /\.context-sheet-backdrop[\s\S]*var\(--ime-bottom/,
    )
    void library
    assert.match(shell, /\.modal-backdrop[\s\S]*var\(--ime-bottom/)
    const librarySearch = readFileSync(
      join(here, '../styles/library-search.css'),
      'utf8',
    )
    assert.match(
      librarySearch,
      /html\.keyboard-open\s+\.home-bottom-stack:not\(\.home-bottom-stack--with-dock\)\s+\.home-pager-chrome-search-layer[\s\S]*--ime-bottom/,
    )
    assert.match(
      librarySearch,
      /html\.keyboard-open\s+\.home-bottom-stack:not\(\.home-bottom-stack--with-dock\)\s+\.home-pager-chrome-search-layer[\s\S]*position:\s*fixed/,
    )
    assert.match(librarySearch, /\.library-apps-search-input\s*\{/)
    assert.match(
      studio,
      /html\.keyboard-open\s+\.studio-dock[\s\S]*--ime-bottom/,
    )
    assert.doesNotMatch(
      studio,
      /\.studio-create-sheet-foot\s*\{[^}]*--ime-bottom/s,
    )
    // Home-indicator inset on the foot; IME lift stays on .studio-dock.
    assert.match(
      studio,
      /\.studio-create-sheet-foot\s*\{[^}]*--safe-bottom/s,
    )
    assert.match(studio, /\.studio-dock\s*\{[^}]*padding-bottom:\s*6px/s)
    assert.doesNotMatch(
      studio,
      /\.studio-dock\s*\{[^}]*padding-bottom:\s*max\(/s,
    )
    assert.doesNotMatch(
      studio,
      /\.panel-foot\s*\{[^}]*safe-area-inset-bottom/s,
    )
    assert.doesNotMatch(
      library,
      /\.host-chat-composer\s*\{[^}]*--safe-bottom/s,
    )
    assert.match(studio, /--studio-dock-inset/)
    assert.match(
      studio,
      /\.studio-side-rail\.is-vertical:not\(\.is-min\)\.is-placed[\s\S]*translateY/,
    )
    assert.match(
      studio,
      /\.studio-side-rail\.is-horizontal:not\(\.is-min\)\.is-placed[\s\S]*translateX/,
    )
    assert.match(studio, /\.studio-composer-bar/)
    assert.match(studio, /\.studio-composer-input\.field-textarea[\s\S]*min-height:\s*36px/)
    assert.match(studio, /\.studio-side-rail-disc[\s\S]*box-sizing:\s*border-box/)
    assert.match(
      studio,
      /\.studio-side-rail-disc[\s\S]*?background:\s*var\(--glass-card-bg\)/,
    )
    assert.match(
      studio,
      /\.studio-side-rail-caption[\s\S]*?background:\s*var\(--glass-card-bg\)/,
    )
    assert.match(
      studio,
      /\.studio-side-rail-min \.studio-side-rail-disc[\s\S]*var\(--color-accent\)/,
    )
    assert.match(studio, /\.studio-chat-head-btn/)
    assert.match(shell, /\.bottom-tab-bar-slot/)
    assert.match(shell, /\.user-feedback-actions/)
    assert.match(shell, /\.user-feedback-shot-actions \.btn[\s\S]*white-space:\s*normal/)
    assert.match(shell, /\.user-feedback-actions \.btn[\s\S]*white-space:\s*normal/)
    assert.match(host, /\.runner-host-exit\s*\{[^}]*var\(--safe-top\)/s)
    assert.match(host, /\.runner-host-exit\s*\{[^}]*var\(--safe-left\)/s)
    assert.match(host, /\.runner-host-exit-btn\s*\{/)
    assert.match(host, /\.runner-host-more\s*\{[^}]*var\(--safe-top\)/s)
    assert.match(host, /\.runner-host-more\s*\{[^}]*var\(--safe-right\)/s)
    assert.match(host, /\.runner-host-more-btn\.btn\s*\{/)
    assert.match(host, /\.landscape-workbench-gate-actions\s*\{/)
    const settings = readSettingsCss()
    assert.match(settings, /\.settings-section-head[\s\S]*minmax\(0,\s*1fr\)/)
    assert.match(
      settings,
      /\.settings-nav-row \.settings-section-head[\s\S]*minmax\(0,\s*1fr\)\s+auto/,
    )
  })
})

describe('host css force-orientation stage', () => {
  it('clears #root min-height under pocket-force-landscape/portrait', () => {
    const css = readStyleBundle(join(here, '../styles/host-chrome.css'))
    // Portrait phone + CSS landscape: stage height is 100vw, not --vvh.
    assert.match(
      css,
      /html\.pocket-force-landscape\s+#root\s*\{[^}]*min-height:\s*0/s,
    )
    assert.match(
      css,
      /html\.pocket-force-portrait\s+#root\s*\{[^}]*min-height:\s*0/s,
    )
    assert.match(
      css,
      /html\.pocket-force-landscape\s+\.app-shell\s*\{[^}]*min-height:\s*100%/s,
    )
  })
})

describe('apps and me chrome', () => {
  it('keeps 3D modeling and recycle bin off the apps and settings roots', () => {
    const library = readFileSync(join(here, '../views/LibraryView.tsx'), 'utf8')
    const settings = readFileSync(join(here, '../views/SettingsView.tsx'), 'utf8')
    const identity = readFileSync(
      join(here, '../components/online-settings/OnlineIdentityCard.tsx'),
      'utf8',
    )
    assert.doesNotMatch(library, /onOpenQuoin/)
    assert.doesNotMatch(library, /onOpenDraw/)
    assert.doesNotMatch(library, /library\.toolbar\.quoin/)
    assert.doesNotMatch(settings, /openSettingsPage\('archived'\)/)
    assert.doesNotMatch(settings, /onOpenQuoin|onOpenPlay|onOpenDraw|onOpenVoxel/)
    assert.doesNotMatch(settings, /settings\.nav\.p3d/)
    assert.match(identity, /identity\.title/)
    assert.match(identity, /onNavigate\('online-account'\)/)
    assert.doesNotMatch(settings, /settings-online-card/)
  })
})

describe('apps category filter', () => {
  it('gates category chips behind the remembered more-menu toggle', () => {
    const shelf = readFileSync(
      join(here, '../views/library/LibraryAppsShelf.tsx'),
      'utf8',
    )
    assert.match(shelf, /!showArchived && !showingDetail && showCategoryChips/)
    assert.doesNotMatch(shelf, /surface === 'full'/)
  })
})

describe('library surface', () => {
  it('keeps only the apps tab page, not the old dual-axis store', () => {
    const library = readFileSync(join(here, '../views/LibraryView.tsx'), 'utf8')
    assert.match(library, /className="page library-store host-page"/)
    assert.doesNotMatch(library, /surface === 'full'/)
    assert.doesNotMatch(library, /store-top-tabs/)
    assert.doesNotMatch(library, /LibraryLayoutsShelf/)
    assert.doesNotMatch(library, /OfficialAppsPanel/)
  })
})

describe('apps more menu stacking', () => {
  it('keeps the page-head more menu above the icon grid', () => {
    const library = readLibraryCss()
    assert.match(
      library,
      /\.host-page-head(?:\s*,\s*\.settings-nav-bar)?\s*\{[^}]*position:\s*relative[^}]*z-index:\s*2[^}]*grid-template-columns:/s,
    )
    assert.doesNotMatch(library, /\.apps-icon-grid\s*\{[^}]*z-index/)
    assert.doesNotMatch(library, /\.apps-icon-cell\s*\{[^}]*z-index/)
  })
})

describe('tab page titles', () => {
  it('centers host page titles so side actions do not shift them', () => {
    const library = readLibraryCss()
    const librarySearch = readFileSync(
      join(here, '../styles/library-search.css'),
      'utf8',
    )
    const settings = readSettingsCss()
    assert.match(
      library,
      /\.host-page-head(?:\s*,\s*\.settings-nav-bar)?\s*\{[^}]*position:\s*relative[^}]*z-index:\s*2[^}]*grid-template-columns:\s*minmax\(5\.5rem,\s*1fr\)\s+minmax\(0,\s*auto\)\s+minmax\(5\.5rem,\s*1fr\)/s,
    )
    assert.match(
      library,
      /\.host-page\s*\{[^}]*min-width:\s*0[^}]*max-width:\s*100%/s,
    )
    assert.match(
      library,
      /\.host-page-head-actions\s*\{[^}]*grid-column:\s*3[^}]*align-items:\s*center/s,
    )
    assert.match(
      library,
      /\.host-page-title(?:\s*,\s*\.settings-nav-bar-title)?\s*\{[^}]*grid-column:\s*2[^}]*text-align:\s*center/s,
    )
    assert.match(
      library,
      /\.host-page-title(?:\s*,\s*\.settings-nav-bar-title)?\s*\{[^}]*max-width:\s*100%/s,
    )
    assert.doesNotMatch(
      library,
      /\.host-page-title(?:\s*,\s*\.settings-nav-bar-title)?\s*\{[^}]*70vw/s,
    )
    assert.match(
      library,
      /\.host-page-title(?:\s*,\s*\.settings-nav-bar-title)?\s*\{[^}]*text-overflow:\s*ellipsis/s,
    )
    assert.match(
      librarySearch,
      /\.library-apps-search-input\s*\{[^}]*min-width:\s*0/s,
    )
    assert.match(library, /\.library-store\.host-page \.library-category-chips/)
    assert.doesNotMatch(settings, /\.settings-nav-bar-title\s*\{/)
    assert.match(
      library,
      /\.page-back\s*\{[^}]*width:\s*auto[^}]*min-height:\s*36px[^}]*justify-self:\s*start[^}]*padding:\s*0 var\(--space-3\)/s,
    )
    assert.doesNotMatch(library, /\.page-back\s*\{[^}]*width:\s*44px[^}]*height:\s*44px/s)
    assert.match(
      library,
      /\.page-back\s*\{[^}]*border:\s*none[^}]*background:\s*transparent/s,
    )
    assert.doesNotMatch(library, /\.page-back\s*\{[^}]*border:\s*1px solid/s)
    assert.doesNotMatch(library, /\.page-back\s*\{[^}]*var\(--color-bg-panel\)/s)
    // Settings only restyles the back button under its own page scope; the base stays in library css.
    assert.doesNotMatch(settings, /^\.page-back\s*[{,]/m)
    assert.doesNotMatch(settings, /settings-nav-back-chevron/)
    const settingsSub = readFileSync(
      join(here, '../components/SettingsSubPage.tsx'),
      'utf8',
    )
    assert.match(settingsSub, /<PageBackButton/)
    const pageBack = readFileSync(
      join(here, '../components/PageBackButton.tsx'),
      'utf8',
    )
    assert.match(pageBack, /page-back-label/)
    assert.match(pageBack, /chrome\.common\.back/)
    const libraryView = readLibraryViewSource()
    const header = libraryView.match(/<LibraryStoreHeader\s+[\s\S]*?\/>/)?.[0]
    assert.ok(header)
    assert.match(header, /appsSurfaceMoreItems=\{appsSurfaceMoreItems\}/)
    assert.match(libraryView, /label=\{<PlusIcon size=\{20\} \/>\}\s+ariaLabel=\{t\('library\.toolbar\.new'\)\}/)
    assert.match(libraryView, /library\.toolbar\.new/)
    assert.match(libraryView, /library\.toolbar\.createApp/)
    assert.doesNotMatch(libraryView, /MoreDotsIcon/)
    assert.match(libraryView, /if \(item\.id === 'createPrompt'\)/)
  })

  it('keeps one back-button implementation: back labels only render through PageBackButton', () => {
    const srcRoot = join(here, '..')
    // Any source that uses a back label key must render it via PageBackButton.
    // Locale tables and the studio label-key mapper are data, not buttons.
    const backKeys = /chrome\.common\.back|studio\.nav\.back|studio\.nav\.home/
    const exempt = [
      'components/PageBackButton.tsx',
      'lib/lazyCreate.ts',
      'i18n/locales/',
    ]
    const offenders: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name)
        if (statSync(p).isDirectory()) {
          walk(p)
          continue
        }
        if (!['.ts', '.tsx', '.css'].includes(extname(p))) continue
        // Test files name keys and old classes on purpose (negative locks).
        if (/\.test\.(ts|tsx)$/.test(p)) continue
        const rel = p.slice(srcRoot.length + 1).split('\\').join('/')
        const text = readFileSync(p, 'utf8')
        if (/runner-back-home/.test(text)) offenders.push(rel)
        if (exempt.some((e) => rel.includes(e))) continue
        if (backKeys.test(text) && !/<PageBackButton\b/.test(text)) {
          offenders.push(rel)
        }
      }
    }
    walk(srcRoot)
    assert.deepEqual(offenders, [])
  })
})

describe('app action sheet layout', () => {
  it('keeps the per-app options list narrow, not full-bleed', () => {
    const css = readComponentsCss()
    const sheet = css.match(/\.action-sheet\s*\{[^}]+\}/)?.[0] ?? ''
    assert.match(sheet, /width:\s*min\(\s*18rem,\s*320px/)
    assert.doesNotMatch(sheet, /width:\s*min\(\s*480px,\s*100%\s*\)/)
    assert.doesNotMatch(sheet, /width:\s*100%/)
    assert.match(
      css,
      /\.action-sheet-item[\s\S]*?min-height:\s*var\(--touch\)/,
    )
    assert.match(
      css,
      /\.action-sheet-backdrop\s*\{[^}]*color-mix\(\s*in srgb,\s*var\(--color-scrim\)/s,
    )
    assert.match(css, /\.action-sheet-group \+ \.action-sheet-group/)
    assert.match(css, /\.action-sheet-group\.is-priority/)
    const studio = readStudioCss()
    assertStraightRoundedMenuHairline(css, {
      item: '.action-sheet-item',
      sibling: '.action-sheet-item + .action-sheet-item',
    })
    assertStraightRoundedMenuHairline(css, {
      item: '.action-menu-item',
      sibling: '.action-menu-item + .action-menu-item',
    })
    assertStraightRoundedMenuHairline(css, {
      item: '.runner-menu-item',
      sibling: '.runner-menu-item + .runner-menu-item',
    })
    assertStraightRoundedMenuHairline(studio, {
      item: '.studio-side-rail-menu-item',
      sibling: '.studio-side-rail-menu-item + .studio-side-rail-menu-item',
    })
    assert.match(
      cssRule(css, '.action-sheet-group + .action-sheet-group'),
      /border-top:\s*1px solid var\(--glass-divider\)/,
    )
  })
})

function escapeCssSelector(selector: string): string {
  return selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function cssRule(css: string, selector: string): string {
  const re = new RegExp(`${escapeCssSelector(selector)}\\s*\\{[^}]+\\}`)
  return css.match(re)?.[0] ?? ''
}

/** Rounded menu rows must not paint border-top (it follows the corner radius). */
function assertStraightRoundedMenuHairline(
  css: string,
  selectors: { item: string; sibling: string },
) {
  const item = escapeCssSelector(selectors.item)
  assert.match(
    css,
    new RegExp(
      `${item}(?:\\s*,\\s*[^\\{]+)?\\s*\\{[^}]*position:\\s*relative`,
    ),
  )
  assert.equal(
    cssRule(css, selectors.sibling),
    '',
    `${selectors.sibling} must not set border-top`,
  )
  const hairline = cssRule(css, `${selectors.sibling}::before`)
  assert.match(hairline, /content:\s*''/)
  assert.match(hairline, /position:\s*absolute/)
  assert.match(hairline, /top:\s*0/)
  assert.match(hairline, /left:\s*0/)
  assert.match(hairline, /right:\s*0/)
  assert.match(hairline, /height:\s*1px/)
  const divider = selectors.item === '.studio-side-rail-menu-item'
    ? /background:\s*var\(--color-border\)/
    : /background:\s*var\(--glass-divider\)/
  assert.match(hairline, divider)
  assert.doesNotMatch(hairline, /border-radius:/)
  assert.doesNotMatch(
    css,
    new RegExp(`${escapeCssSelector(selectors.sibling)}\\s*\\{[^}]*border-top:`),
  )
}
