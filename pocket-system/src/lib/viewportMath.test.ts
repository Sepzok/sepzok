import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import {
  keyboardOpenModalMaxHeightPx,
  layoutImeOverlapPx,
  layoutResidualImePx,
  layoutViewportHeight,
  layoutVvConsumedImePx,
  MIN_STABLE_VIEWPORT_PX,
  nextClosedInnerHeight,
  scrollDeltaToFitRect,
  shouldMarkKeyboardOpen,
  iosShellLayoutHeightPx,
  nativeShellLayoutHeightPx,
  stableLayoutHeight,
  UNFOCUSED_STALE_VV_PX,
  visualViewportKeyboardInsetPx,
} from './viewportMath.ts'
import { readStyleBundle } from '../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('viewport ime overlap math', () => {
  it('does not double-count IME after the layout viewport already shrank', () => {
    assert.equal(
      layoutImeOverlapPx({
        innerHeight: 500,
        closedInnerHeight: 800,
        rawImePx: 300,
      }),
      0,
    )
    assert.equal(
      layoutImeOverlapPx({
        innerHeight: 800,
        closedInnerHeight: 800,
        rawImePx: 300,
      }),
      300,
    )
    assert.equal(
      layoutImeOverlapPx({
        innerHeight: 620,
        closedInnerHeight: 800,
        rawImePx: 300,
      }),
      120,
    )
    assert.equal(
      layoutImeOverlapPx({
        innerHeight: 800,
        closedInnerHeight: 800,
        rawImePx: 16,
      }),
      0,
    )
  })

  it('does not keep IME padding after --vvh already used visualViewport height', () => {
    assert.equal(
      layoutVvConsumedImePx({
        imeOpen: true,
        innerHeight: 800,
        vvHeight: 500,
        keyboardInset: 300,
      }),
      300,
    )
    assert.equal(
      layoutResidualImePx({
        innerHeight: 800,
        closedInnerHeight: 800,
        rawImePx: 300,
        vvConsumedPx: 300,
      }),
      0,
    )
    assert.equal(
      layoutVvConsumedImePx({
        imeOpen: true,
        innerHeight: 500,
        vvHeight: 500,
        keyboardInset: 300,
      }),
      0,
    )
    assert.equal(
      layoutResidualImePx({
        innerHeight: 500,
        closedInnerHeight: 800,
        rawImePx: 300,
        vvConsumedPx: 0,
      }),
      0,
    )
    assert.equal(
      layoutResidualImePx({
        innerHeight: 800,
        closedInnerHeight: 800,
        rawImePx: 300,
        vvConsumedPx: 0,
      }),
      300,
    )
    assert.equal(
      layoutVvConsumedImePx({
        imeOpen: false,
        innerHeight: 800,
        vvHeight: 500,
        keyboardInset: 300,
      }),
      0,
    )
  })

  it('keeps closed height while the keyboard is open', () => {
    assert.deepEqual(
      nextClosedInnerHeight({
        innerHeight: 500,
        rawImePx: 300,
        closedInnerHeight: 800,
        pendingClosedInnerHeight: 0,
      }),
      { closedInnerHeight: 800, pendingClosedInnerHeight: 0 },
    )
  })

  it('does not treat a one-frame IME lag as a new closed height', () => {
    const flicker = nextClosedInnerHeight({
      innerHeight: 500,
      rawImePx: 0,
      closedInnerHeight: 800,
      pendingClosedInnerHeight: 0,
    })
    assert.deepEqual(flicker, {
      closedInnerHeight: 800,
      pendingClosedInnerHeight: 500,
    })
    assert.deepEqual(
      nextClosedInnerHeight({
        innerHeight: 500,
        rawImePx: 300,
        closedInnerHeight: flicker.closedInnerHeight,
        pendingClosedInnerHeight: flicker.pendingClosedInnerHeight,
      }),
      { closedInnerHeight: 800, pendingClosedInnerHeight: 0 },
    )
  })

  it('immediately accepts a taller closed height after keyboard dismiss', () => {
    assert.deepEqual(
      nextClosedInnerHeight({
        innerHeight: 800,
        rawImePx: 0,
        closedInnerHeight: 500,
        pendingClosedInnerHeight: 0,
      }),
      { closedInnerHeight: 800, pendingClosedInnerHeight: 0 },
    )
  })

  it('accepts a new closed height after two settled samples', () => {
    const first = nextClosedInnerHeight({
      innerHeight: 640,
      rawImePx: 0,
      closedInnerHeight: 800,
      pendingClosedInnerHeight: 0,
    })
    assert.equal(first.closedInnerHeight, 800)
    assert.deepEqual(
      nextClosedInnerHeight({
        innerHeight: 640,
        rawImePx: 0,
        closedInnerHeight: first.closedInnerHeight,
        pendingClosedInnerHeight: first.pendingClosedInnerHeight,
      }),
      { closedInnerHeight: 640, pendingClosedInnerHeight: 0 },
    )
  })

  it('drops a stale keyboard-sized visualViewport after blur and keeps browser chrome', () => {
    const stale = visualViewportKeyboardInsetPx({
      layoutHeight: 844,
      vvHeight: 520,
      vvOffsetTop: 0,
      textEntryFocused: false,
    })
    assert.equal(stale, 0)
    assert.equal(
      shouldMarkKeyboardOpen({ overlap: 0, keyboardInset: stale, rawImePx: stale }),
      false,
    )
    assert.equal(
      layoutViewportHeight({ innerHeight: 844, vvHeight: 520, imeOpen: false }),
      844,
    )
    const focused = visualViewportKeyboardInsetPx({
      layoutHeight: 844,
      vvHeight: 520,
      vvOffsetTop: 0,
      textEntryFocused: true,
    })
    assert.equal(focused, 324)
    assert.equal(
      shouldMarkKeyboardOpen({
        overlap: 0,
        keyboardInset: focused,
        rawImePx: focused,
      }),
      true,
    )
    assert.equal(
      layoutViewportHeight({ innerHeight: 844, vvHeight: 520, imeOpen: true }),
      520,
    )
    const chrome = visualViewportKeyboardInsetPx({
      layoutHeight: 844,
      vvHeight: 844 - 80,
      vvOffsetTop: 0,
      textEntryFocused: false,
    })
    assert.equal(chrome, 80)
    assert.ok(80 < UNFOCUSED_STALE_VV_PX)
    assert.equal(
      visualViewportKeyboardInsetPx({
        layoutHeight: 844,
        vvHeight: 844 - UNFOCUSED_STALE_VV_PX,
        vvOffsetTop: 0,
        textEntryFocused: false,
      }),
      0,
    )
    assert.equal(
      visualViewportKeyboardInsetPx({
        layoutHeight: 844,
        vvHeight: 830,
        vvOffsetTop: 0,
        textEntryFocused: false,
      }),
      0,
    )
  })

  it('does not keep keyboard-open from a short visualViewport after IME close', () => {
    assert.equal(
      shouldMarkKeyboardOpen({ overlap: 0, keyboardInset: 16, rawImePx: 16 }),
      false,
    )
    assert.equal(
      shouldMarkKeyboardOpen({ overlap: 0, keyboardInset: 160, rawImePx: 160 }),
      true,
    )
    assert.equal(
      layoutViewportHeight({
        innerHeight: 800,
        vvHeight: 520,
        imeOpen: false,
      }),
      800,
    )
    assert.equal(
      layoutViewportHeight({
        innerHeight: 800,
        vvHeight: 520,
        imeOpen: true,
      }),
      520,
    )
  })

  it('sizes the keyboard-open modal to leftover backdrop height, not vvh minus keyboard twice', () => {
    assert.equal(
      keyboardOpenModalMaxHeightPx({ vvh: 800, imeBottom: 300 }),
      488,
    )
    assert.equal(
      keyboardOpenModalMaxHeightPx({ vvh: 500, imeBottom: 0 }),
      476,
    )
    assert.equal(
      keyboardOpenModalMaxHeightPx({ vvh: 520, imeBottom: 80 }),
      428,
    )
    assert.ok(
      keyboardOpenModalMaxHeightPx({ vvh: 800, imeBottom: 300 }) <
        keyboardOpenModalMaxHeightPx({ vvh: 800, imeBottom: 0 }),
    )
  })

  it('clamps a focused rect into the visible band without overshooting the top', () => {
    assert.equal(
      scrollDeltaToFitRect({ top: 520, bottom: 620 }, { top: 0, bottom: 500 }),
      132,
    )
    assert.equal(
      scrollDeltaToFitRect({ top: -40, bottom: 40 }, { top: 0, bottom: 500 }),
      -52,
    )
    assert.equal(
      scrollDeltaToFitRect({ top: 80, bottom: 160 }, { top: 0, bottom: 500 }),
      0,
    )
    assert.equal(
      scrollDeltaToFitRect({ top: 40, bottom: 480 }, { top: 0, bottom: 200 }),
      292,
    )
  })
})

describe('stable layout height after background', () => {
  it('keeps the last good portrait and landscape heights when innerHeight is 0', () => {
    assert.equal(stableLayoutHeight(0, 800), 800)
    assert.equal(stableLayoutHeight(0, 390), 390)
    assert.equal(stableLayoutHeight(12, 844), 844)
    assert.equal(stableLayoutHeight(800, 390), 800)
    assert.equal(stableLayoutHeight(390, 800), 390)
  })

  it('does not invent a height and never stamps a zero --vvh', () => {
    assert.equal(stableLayoutHeight(0, 0), null)
    assert.equal(stableLayoutHeight(MIN_STABLE_VIEWPORT_PX - 1, 0), null)
    assert.equal(stableLayoutHeight(MIN_STABLE_VIEWPORT_PX, 0), MIN_STABLE_VIEWPORT_PX)
  })

  it('installed shells prefer native layout height when innerHeight is short', () => {
    assert.equal(
      nativeShellLayoutHeightPx({ innerHeight: 834, nativeLayoutHeightPx: 874 }),
      874,
    )
    assert.equal(
      nativeShellLayoutHeightPx({ innerHeight: 874, nativeLayoutHeightPx: 834 }),
      834,
    )
    assert.equal(
      nativeShellLayoutHeightPx({ innerHeight: 800, nativeLayoutHeightPx: 0 }),
      800,
    )
    assert.equal(
      iosShellLayoutHeightPx({ innerHeight: 834, iosLayoutHeightPx: 874 }),
      874,
    )
    assert.equal(
      iosShellLayoutHeightPx({ innerHeight: 874, iosLayoutHeightPx: 834 }),
      874,
    )
    assert.equal(
      iosShellLayoutHeightPx({ innerHeight: 800, iosLayoutHeightPx: 0 }),
      800,
    )
  })
})

describe('viewport residual ime wiring', () => {
  it('writes residual overlap and clamps focus without center/smooth scroll', () => {
    const src = readFileSync(join(here, 'viewport.ts'), 'utf8')
    assert.match(src, /layoutImeOverlapPx/)
    assert.match(src, /layoutResidualImePx/)
    assert.match(src, /layoutVvConsumedImePx/)
    assert.match(src, /layoutViewportHeight/)
    assert.match(src, /stableLayoutHeight/)
    assert.match(src, /visibilitychange/)
    assert.match(src, /pageshow/)
    assert.match(src, /__sepzokApplyHostViewport/)
    assert.match(src, /shouldMarkKeyboardOpen/)
    assert.match(src, /visualViewportKeyboardInsetPx/)
    assert.match(src, /textEntryFocused: isTextEntry\(document\.activeElement\)/)
    assert.doesNotMatch(src, /setRootPx\(root, '--vvh', `\$\{window\.innerHeight\}px`\)/)
    assert.doesNotMatch(src, /visibilitychange[\s\S]{0,200}refreshApps/)
    assert.match(src, /MutationObserver/)
    assert.match(src, /writeImeOverlap/)
    assert.match(src, /ensureInVisibleBand/)
    assert.match(src, /nearestOverflowY/)
    assert.doesNotMatch(src, /behavior:\s*'smooth'/)
    assert.doesNotMatch(src, /block:\s*'center'/)
    assert.doesNotMatch(src, /innerHeight \* 0\.82/)
  })

  it('sizes app-shell rows with classes only (no :has — old WebView drops it)', () => {
    const host = readStyleBundle(join(here, '../styles/host-chrome.css'))
    // Critical layout: lone main must not sit in an `auto` row when bottom nav
    // is hidden (orbit / immersed). Chrome <105 WebView has no :has().
    assert.match(
      host,
      /\.app-shell\s*\{[^}]*grid-template-rows:\s*minmax\(\s*0\s*,\s*1fr\s*\)/s,
    )
    assert.match(
      host,
      /\.app-shell\.has-bottom-nav\s*\{[^}]*grid-template-rows:\s*minmax\(\s*0\s*,\s*1fr\s*\)\s+auto/s,
    )
    assert.match(
      host,
      /\.app-shell-immersive\s*\{[^}]*grid-template-rows:\s*minmax\(\s*0\s*,\s*1fr\s*\)/s,
    )
    const rowRules = [
      ...host.matchAll(
        /([^{}/][^{]*?\.app-shell[^{]*?)\s*\{[^}]*grid-template-rows\s*:[^;}]+/g,
      ),
    ].map((m) => m[1].replace(/\s+/g, ' ').trim())
    assert.ok(rowRules.length >= 2, `expected app-shell row rules, got ${rowRules.length}`)
    for (const sel of rowRules) {
      assert.doesNotMatch(
        sel,
        /:has\s*\(/,
        `app-shell grid-template-rows selector must not use :has(): ${sel}`,
      )
    }
  })

  it('pads installed shells with residual --ime-bottom', () => {
    const host = readStyleBundle(join(here, '../styles/host-chrome.css'))
    const shell = readStyleBundle(join(here, '../styles/shell-nav.css'))
    assert.match(host, /--ime-bottom:\s*max\(/)
    assert.match(host, /var\(--ime-overlap,\s*var\(--keyboard-inset/)
    assert.match(
      host,
      /\.app-shell\s*\{[^}]*padding-bottom:\s*max\(\s*var\(--safe-bottom\),\s*var\(--ime-bottom/s,
    )
    assert.match(host, /\.app-shell\.has-bottom-nav\s*\{[^}]*padding-bottom:\s*0/s)
    assert.doesNotMatch(
      host,
      /html\.android-shell \.app-shell\s*\{[^}]*padding-bottom/s,
    )
    assert.doesNotMatch(
      host,
      /html\.ios-shell \.app-shell\s*\{[^}]*padding-bottom/s,
    )
    assert.doesNotMatch(
      host,
      /html\.android-shell \.app-shell[\s\S]*--android-ime-bottom/,
    )
    assert.match(
      shell,
      /html\.keyboard-open \.modal-backdrop\s*\{[^}]*grid-template-rows:\s*minmax\(0,\s*1fr\)/,
    )
    assert.match(
      shell,
      /html\.keyboard-open \.modal\s*\{[^}]*max-height:\s*100%/,
    )
    assert.doesNotMatch(
      shell,
      /html\.keyboard-open \.modal\s*\{[^}]*max-height:\s*calc\(\s*var\(--vvh/,
    )
    assert.match(
      shell,
      /html\.keyboard-open \.modal \.field-textarea[\s\S]*max-height:\s*8rem/,
    )
    assert.match(
      shell,
      /html\.keyboard-open \.user-feedback-modal \.user-feedback-shot[\s\S]*display:\s*none/,
    )
  })
})

describe('android shell system bar insets', () => {
  it('applies the native script as soon as the main document has a root', () => {
    const main = readFileSync(
      join(here, '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/MainActivity.kt'),
      'utf8',
    )
    const script = main.split('private fun insetInjectionScript')[1].split('"""')[1]
      .replace(/\$keyboardOpen/g, 'false').replace(/\$last\w+Px/g, '48')
    for (const mode of ['ready', 'parsing', 'iframe']) {
      const styles = new Map<string, string>()
      const root = {
        classList: { add() {}, toggle() {} },
        style: { setProperty: (key: string, value: string) => styles.set(key, value) },
      }
      const document = { documentElement: mode === 'ready' ? root : null }
      const window = { devicePixelRatio: 2, top: {} }
      if (mode !== 'iframe') window.top = window
      let observing = false
      let notify = () => {}
      class MutationObserver {
        constructor(callback: () => void) { notify = callback }
        observe(target: unknown) { assert.equal(target, document); observing = true }
        disconnect() { observing = false }
      }
      runInNewContext(script, { document, window, MutationObserver })
      if (mode === 'parsing') {
        notify() // A doctype can arrive before the root.
        assert.equal(observing, true)
        assert.equal(styles.size, 0)
        document.documentElement = root
        notify()
      }
      assert.equal(observing, false)
      assert.equal(styles.get('--safe-top'), mode === 'iframe' ? undefined : '24px')
    }
  })

  const main = readFileSync(
    join(
      here,
      '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/MainActivity.kt',
    ),
    'utf8',
  )
  const alert = readFileSync(
    join(
      here,
      '../../plugins/alert-fullscreen/android/src/main/kotlin/app/sepzok/plugin/alert/CallAlertActivity.kt',
    ),
    'utf8',
  )
  const host = readStyleBundle(join(here, '../styles/host-chrome.css'))

  it('uses enableEdgeToEdge before super.onCreate and disables contrast scrims', () => {
    const enableAt = main.indexOf('enableEdgeToEdge(')
    const superAt = main.indexOf('super.onCreate(savedInstanceState)')
    assert.ok(enableAt >= 0 && superAt > enableAt)
    assert.match(main, /SystemBarStyle\.light\(Color\.TRANSPARENT,\s*Color\.TRANSPARENT\)/)
    assert.match(main, /isStatusBarContrastEnforced\s*=\s*false/)
    assert.match(main, /isNavigationBarContrastEnforced\s*=\s*false/)
    assert.doesNotMatch(main, /setDecorFitsSystemWindows/)
    const alertEnableAt = alert.indexOf('enableEdgeToEdge(')
    const alertSuperAt = alert.indexOf('super.onCreate(savedInstanceState)')
    assert.ok(alertEnableAt >= 0 && alertSuperAt > alertEnableAt)
    assert.match(alert, /isStatusBarContrastEnforced\s*=\s*false/)
  })

  it('converts raw insets with WebView devicePixelRatio, not display density', () => {
    assert.match(main, /WindowInsetsCompat\.Type\.displayCutout\(\)/)
    assert.match(
      main,
      /Type\.systemBars\(\)\s*or\s*WindowInsetsCompat\.Type\.displayCutout\(\)/,
    )
    assert.match(main, /var dpr = window\.devicePixelRatio \|\| 1/)
    assert.match(main, /function cssPx\(raw\) \{ return \(Number\(raw\) \/ dpr\) \+ 'px'; \}/)
    assert.doesNotMatch(main, /fun cssPx\(raw: Int\)/)
    assert.doesNotMatch(main, /raw \/ density/)
    assert.match(main, /view\.setPadding\(0,\s*0,\s*0,\s*0\)/)
    assert.match(main, /setSupportZoom\(false\)/)
    assert.match(main, /setOnScrollChangeListener/)
    assert.match(main, /scrollTo\(0,\s*0\)/)
    assert.match(main, /--android-layout-height/)
    assert.match(main, /setProperty\('--vvh', layoutCss\)/)
    assert.match(main, /if \(layoutRaw > 0\)/)
    assert.match(main, /sepzok-android-layout/)
    assert.match(main, /addOnLayoutChangeListener/)
    assert.match(main, /v\.height == lastLayoutHeightPx/)
    assert.match(
      host,
      /html\.android-shell,\s*html\.android-shell body\s*\{[^}]*height:\s*var\(--vvh/s,
    )
    assert.match(
      host,
      /html\.android-shell\[data-host-wallpaper\]::before\s*\{[^}]*min-height:\s*var\(--android-layout-height/s,
    )
    const bridge = readFileSync(
      join(here, '../../apps/ios-shell/Sepzok/Shell/BridgeScript.swift'),
      'utf8',
    )
    assert.match(bridge, /--ios-layout-height/)
    assert.match(bridge, /setProperty\('--vvh'/)
    assert.match(main, /setProperty\('--safe-top'/)
    assert.match(main, /setProperty\('--safe-right'/)
    assert.match(main, /setProperty\('--safe-bottom'/)
    assert.match(main, /setProperty\('--safe-left'/)
    assert.match(main, /addDocumentStartJavaScript/)
    assert.match(main, /DOCUMENT_START_SCRIPT/)
    assert.match(main, /if \(window\.top !== window\) return/)
    assert.match(main, /catch \(e\) \{ return; \}/)
    assert.match(bridge, /setProperty\('--safe-top'/)
    assert.match(host, /--safe-top:\s*env\(safe-area-inset-top,\s*0px\)/)
    assert.doesNotMatch(
      host,
      /html\.android-shell\s*\{[^}]*--safe-top:\s*var\(--android-inset-top/,
    )
    assert.doesNotMatch(
      host,
      /html\.ios-shell\s*\{[^}]*--safe-top:\s*var\(--ios-inset-top/,
    )
  })
})
