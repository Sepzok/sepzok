import { readAppSource } from '../../scripts/lib/read-app-source.mjs'
import {
  readComponentsCss,
  readInUseHomeCss,
} from '../../scripts/lib/read-styles-source.mjs'
import { readStudioCss } from '../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  BACKDROP_PAINT_BLEED_MIN,
  BACKDROP_PAINT_CONTROL_MIN,
  BACKDROP_PAINT_DELTA_FLAT_MAX,
  BACKDROP_PAINT_DELTA_OK_MIN,
  BACKDROP_PAINT_PROBE_BLUR,
  BACKDROP_PAINT_PROBE_CONTROL,
  BACKDROP_PAINT_PROBE_PLATE,
  BACKDROP_PROBE_BLUR_PX,
  BACKDROP_PROBE_MAX_FAILED_LAUNCHES,
  backdropStepBleed,
  classifyBackdropProbeControl,
  classifyBackdropProbeDelta,
  currentWebviewMajor,
  DEFAULT_HOST_BACKDROP_PAINT,
  HOST_BACKDROP_PAINT_ATTEMPTS_KEY,
  HOST_BACKDROP_PAINT_KEY,
  HOST_BACKDROP_PAINT_REPORT_KEY,
  applyHostBackdropPaint,
  applyHostBackdropPaintFromCache,
  ensureHostBackdropPaintProbed,
  findBackdropPaintGlassTarget,
  hasNativeVisibleCapture,
  isHostBackdropPaint,
  loadHostBackdropPaint,
  needsAndroidBackdropPaintProbe,
  needsBackdropPaintFixture,
  parseAndroidBackdropPaintTrust,
  parseAndroidBackdropPaintTrustInfo,
  probeHostBackdropPaint,
  probeHostBackdropPaintDetailed,
  readHostBackdropPaint,
  readHostBackdropPaintReport,
  resetHostBackdropPaintForTests,
  saveHostBackdropPaint,
  setBackdropPaintProbeMode,
  trustCssBackdropPaint,
  trustCssBackdropWithoutFixture,
} from './hostBackdropPaint.ts'
import {
  GLASS_PLATE_ALPHA_FLAT_DARK,
  GLASS_PLATE_ALPHA_FLAT_LIGHT,
  GLASS_PLATE_ALPHA_OK_DARK,
  GLASS_PLATE_ALPHA_OK_LIGHT,
  glassPlateAlpha,
  glassPlateFill,
} from './appIcons/listBitmap.ts'
import { readStyleBundle } from '../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))
const stylesRoot = join(here, '../styles')

function readHostStyleSheet(name: string) {
  if (name === 'components.css') return readComponentsCss()
  if (name === 'studio.css') return readStudioCss()
  if (name === 'in-use-home.css') return readInUseHomeCss()
  if (name === 'host-chrome.css' || name === 'shell-nav.css') {
    return readStyleBundle(join(stylesRoot, name))
  }
  return readFileSync(join(stylesRoot, name), 'utf8')
}

/** Stored cache paint for a v5 `{paint, webview}` record, or undefined. */
function storedPaint(store: Map<string, string>): unknown {
  const raw = store.get(HOST_BACKDROP_PAINT_KEY)
  return raw ? (JSON.parse(raw) as { paint?: unknown }).paint : undefined
}

describe('hostBackdropPaint', () => {
  afterEach(() => {
    resetHostBackdropPaintForTests()
  })

  it('classifies plate↔blur channel delta as ok / flat / inconclusive', () => {
    assert.equal(
      classifyBackdropProbeDelta(
        {
          left: { r: 200, g: 200, b: 200 },
          right: { r: 180, g: 180, b: 180 },
        },
        {
          left: { r: 160, g: 170, b: 190 },
          right: { r: 140, g: 150, b: 170 },
        },
      ),
      'ok',
    )
    assert.equal(
      classifyBackdropProbeDelta(
        {
          left: { r: 200, g: 200, b: 200 },
          right: { r: 180, g: 180, b: 180 },
        },
        {
          left: { r: 201, g: 200, b: 200 },
          right: { r: 180, g: 181, b: 180 },
        },
      ),
      'flat',
    )
    assert.equal(
      classifyBackdropProbeDelta(
        {
          left: { r: 200, g: 200, b: 200 },
          right: { r: 180, g: 180, b: 180 },
        },
        {
          left: { r: 194, g: 198, b: 200 },
          right: { r: 176, g: 180, b: 180 },
        },
      ),
      'inconclusive',
    )
    assert.ok(BACKDROP_PAINT_DELTA_OK_MIN > BACKDROP_PAINT_DELTA_FLAT_MAX)
    const quarter = 64 * 0.25
    assert.ok(
      backdropStepBleed(BACKDROP_PROBE_BLUR_PX, quarter) >=
        BACKDROP_PAINT_BLEED_MIN + 15,
    )
    assert.ok(backdropStepBleed(12, quarter) < BACKDROP_PAINT_BLEED_MIN)
    assert.match(HOST_BACKDROP_PAINT_KEY, /\.v5$/)
  })

  it('defaults to flat until cache or probe', () => {
    assert.equal(DEFAULT_HOST_BACKDROP_PAINT, 'flat')
    assert.equal(isHostBackdropPaint('ok'), true)
    assert.equal(isHostBackdropPaint('flat'), true)
    assert.equal(isHostBackdropPaint('maybe'), false)
    assert.equal(loadHostBackdropPaint(), 'flat')
  })

  it('cache counts only for the WebView major that wrote it; v4 is never read', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
    const setUa = (ua: string) =>
      Object.defineProperty(globalThis, 'navigator', {
        value: { userAgent: ua },
        configurable: true,
      })
    const store = new Map<string, string>([
      [HOST_BACKDROP_PAINT_KEY, JSON.stringify({ paint: 'ok', webview: 120 })],
    ])
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, String(v)),
        removeItem: (k: string) => void store.delete(k),
      },
      configurable: true,
    })
    try {
      setUa('Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36')
      assert.equal(currentWebviewMajor(), 131)
      assert.equal(loadHostBackdropPaint(), 'flat', 'WebView 120 cache is no cache on 131')
      setUa('Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36')
      assert.equal(loadHostBackdropPaint(), 'ok')
      store.clear()
      store.set('sepzok.backdropPaint.v4', 'ok')
      assert.equal(loadHostBackdropPaint(), 'flat')
    } finally {
      if (original) Object.defineProperty(globalThis, 'navigator', original)
      else delete (globalThis as Record<string, unknown>).navigator
    }
  })

  it('treats missing capture bridge as non-native (desktop ok path)', () => {
    Object.defineProperty(globalThis, 'window', {
      value: {},
      configurable: true,
    })
    assert.equal(hasNativeVisibleCapture(), false)
    assert.equal(needsAndroidBackdropPaintProbe(), false)
    assert.equal(needsBackdropPaintFixture(), false)
  })

  it('iOS / Mac trust CSS blur and never set probe mode on the dock', async () => {
    const store = new Map<string, string>([[HOST_BACKDROP_PAINT_KEY, JSON.stringify({ paint: 'flat', webview: null })]])
    const dataset: Record<string, string | undefined> = {}
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, String(v))
        },
        removeItem: (k: string) => {
          store.delete(k)
        },
      },
      configurable: true,
    })
    Object.defineProperty(globalThis, 'document', {
      value: {
        documentElement: { dataset },
        querySelector: () => null,
        createElement: () => ({
          style: {},
          setAttribute() {},
          appendChild() {},
          remove() {},
          getAttribute: () => null,
          getBoundingClientRect: () => ({
            left: 0,
            top: 0,
            width: 64,
            height: 64,
          }),
        }),
      },
      configurable: true,
    })
    Object.defineProperty(globalThis, 'window', {
      value: {
        SepzokIos: { captureVisible: () => 'data:image/jpeg;base64,xx' },
        dispatchEvent() {},
        addEventListener() {},
        removeEventListener() {},
      },
      configurable: true,
    })
    Object.defineProperty(globalThis, 'location', {
      value: { hostname: 'appassets.sepzok.runtime' },
      configurable: true,
    })
    Object.defineProperty(globalThis, 'CSS', {
      value: { supports: () => true },
      configurable: true,
    })
    assert.equal(trustCssBackdropWithoutFixture(), true)
    assert.equal(needsAndroidBackdropPaintProbe(), false)
    assert.equal(await probeHostBackdropPaint(), 'ok')
    assert.equal(dataset.backdropPaintProbe, undefined)
    assert.equal(await ensureHostBackdropPaintProbed(), 'ok')
    assert.equal(storedPaint(store), 'ok')
    assert.equal(dataset.backdropPaint, 'ok')
  })

  it('Android uses dock dual-capture; browser skips native probe', async () => {
    Object.defineProperty(globalThis, 'location', {
      value: { hostname: 'localhost' },
      configurable: true,
    })
    Object.defineProperty(globalThis, 'CSS', {
      value: { supports: () => true },
      configurable: true,
    })
    Object.defineProperty(globalThis, 'window', {
      value: {},
      configurable: true,
    })
    Object.defineProperty(globalThis, 'document', {
      value: { documentElement: { dataset: {} }, querySelector: () => null },
      configurable: true,
    })
    assert.equal(trustCssBackdropWithoutFixture(), false)
    assert.equal(needsAndroidBackdropPaintProbe(), false)
    assert.equal(await probeHostBackdropPaint(), 'ok')

    Object.defineProperty(globalThis, 'window', {
      value: {
        SepzokAndroid: { sampleBackdropProbe: () => null },
        __sepzokHostBridgeToken: 't',
      },
      configurable: true,
    })
    Object.defineProperty(globalThis, 'location', {
      value: { hostname: 'appassets.androidplatform.net' },
      configurable: true,
    })
    assert.equal(needsAndroidBackdropPaintProbe(), true)
    assert.equal(needsBackdropPaintFixture(), true)
    const paint = readFileSync(join(here, 'hostBackdropPaint.ts'), 'utf8')
    assert.match(paint, /setBackdropPaintProbeMode\(null\)/)
    assert.doesNotMatch(paint, /data-backdrop-paint-probe['"]\s*,\s*['"]1['"]/)
    assert.doesNotMatch(paint, /#ff0000|#0000ff|linear-gradient\(to right/)
    assert.match(paint, /findBackdropPaintGlassTarget/)
    assert.match(paint, /classifyBackdropProbeDelta/)
  })

  it('findBackdropPaintGlassTarget prefers launcher / seat dock', () => {
    const dock = {
      getBoundingClientRect: () => ({
        left: 10,
        top: 700,
        width: 360,
        height: 64,
      }),
    }
    Object.defineProperty(globalThis, 'document', {
      value: {
        documentElement: { dataset: {} },
        querySelector: (sel: string) =>
          sel === '.launcher-dock' ? dock : null,
      },
      configurable: true,
    })
    assert.equal(findBackdropPaintGlassTarget(), dock)
    setBackdropPaintProbeMode(BACKDROP_PAINT_PROBE_PLATE)
    assert.equal(
      document.documentElement.dataset.backdropPaintProbe,
      BACKDROP_PAINT_PROBE_PLATE,
    )
    setBackdropPaintProbeMode(BACKDROP_PAINT_PROBE_BLUR)
    assert.equal(
      document.documentElement.dataset.backdropPaintProbe,
      BACKDROP_PAINT_PROBE_BLUR,
    )
    setBackdropPaintProbeMode(null)
    assert.equal(document.documentElement.dataset.backdropPaintProbe, undefined)
  })

  it('persists paint and mirrors onto document dataset', () => {
    const store = new Map<string, string>()
    const dataset: Record<string, string | undefined> = {}
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, String(v))
        },
        removeItem: (k: string) => {
          store.delete(k)
        },
      },
      configurable: true,
    })
    Object.defineProperty(globalThis, 'document', {
      value: { documentElement: { dataset } },
      configurable: true,
    })
    Object.defineProperty(globalThis, 'window', {
      value: {
        dispatchEvent() {},
        addEventListener() {},
        removeEventListener() {},
      },
      configurable: true,
    })
    saveHostBackdropPaint('ok')
    assert.equal(dataset.backdropPaint, 'ok')
    assert.equal(loadHostBackdropPaint(), 'ok')
    assert.equal(readHostBackdropPaint(), 'ok')
    assert.equal(storedPaint(store), 'ok')
    applyHostBackdropPaint('flat')
    assert.equal(dataset.backdropPaint, 'flat')
    assert.equal(applyHostBackdropPaintFromCache(), 'ok')
    assert.equal(dataset.backdropPaint, 'ok')
  })

  it('glassPlateFill uses light tint for ok and strong for flat', () => {
    assert.equal(
      glassPlateFill('#2563eb', 'light', 'ok'),
      `rgba(37, 99, 235, ${GLASS_PLATE_ALPHA_OK_LIGHT})`,
    )
    assert.equal(
      glassPlateFill('#2563eb', 'dark', 'ok'),
      `rgba(37, 99, 235, ${GLASS_PLATE_ALPHA_OK_DARK})`,
    )
    assert.equal(
      glassPlateFill('#2563eb', 'light', 'flat'),
      `rgba(37, 99, 235, ${GLASS_PLATE_ALPHA_FLAT_LIGHT})`,
    )
    assert.equal(
      glassPlateFill('#2563eb', 'dark', 'flat'),
      `rgba(37, 99, 235, ${GLASS_PLATE_ALPHA_FLAT_DARK})`,
    )
    assert.ok(GLASS_PLATE_ALPHA_OK_LIGHT < GLASS_PLATE_ALPHA_FLAT_LIGHT)
    assert.equal(glassPlateAlpha('light', 'ok'), GLASS_PLATE_ALPHA_OK_LIGHT)
  })

  it('wires idle probe after lists_ready and applies cache in main', () => {
    const app = readAppSource()
    const main = readFileSync(join(here, '../main.tsx'), 'utf8')
    const dock = readFileSync(join(here, 'hostDockFirst.ts'), 'utf8')
    const badge = readFileSync(join(here, '../components/AppIconBadge.tsx'), 'utf8')
    const paint = readFileSync(join(here, 'hostBackdropPaint.ts'), 'utf8')
    const css = readComponentsCss()
    assert.match(dock, /'backdrop_paint'/)
    assert.match(
      app,
      /whenBootIdle\(\(\) => \{[\s\S]*ensureHostBackdropPaintProbed[\s\S]*'backdrop_paint'/,
    )
    assert.match(main, /applyHostBackdropPaintFromCache\(\)/)
    assert.match(badge, /useHostBackdropPaint/)
    assert.match(badge, /subscribeHostBackdropPaint/)
    assert.match(css, /data-backdrop-paint='ok'/)
    assert.match(css, /--glass-plate-alpha/)
    assert.match(css, /data-backdrop-paint-probe/)
    assert.match(
      css,
      /html\[data-backdrop-paint-probe\]\s*\{[^}]*--host-dock-glass-alpha:\s*0\.35/s,
    )
    assert.match(
      css,
      /html\[data-backdrop-paint-probe='blur'\]:not\(\[data-backdrop-paint='ok'\]\) \.launcher-dock::before/,
    )
    assert.match(paint, /android\.sampleBackdropProbe\(token,/)
    assert.doesNotMatch(paint, /const\s+\w+\s*=\s*android\.sampleBackdropProbe/)
    assert.match(paint, /verdict !== 'inconclusive'/)
    assert.match(paint, /probeHostBackdropPaintDetailed/)
    assert.match(paint, /PixelCopy|composited/)
    assert.match(paint, /classifyBackdropProbeDelta/)
    assert.match(paint, /BACKDROP_PROBE_BLUR_PX/)
    assert.match(paint, /trustCssBackdropWithoutFixture/)
    assert.match(paint, /needsAndroidBackdropPaintProbe/)
    assert.match(paint, /isIosShell\(\) \|\| isMacShell\(\)/)
    assert.match(paint, /setBackdropPaintProbeMode\(null\)/)
    assert.doesNotMatch(paint, /mountProbeFixture/)
    const probeKt = readFileSync(
      join(here, '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/BackdropProbe.kt'),
      'utf8',
    )
    assert.match(probeKt, /fun sampleSync\(activity: MainActivity/)
    assert.match(probeKt, /PixelCopy\.request/)
    assert.match(probeKt, /VERSION\.SDK_INT >= 34/)
    assert.match(probeKt, /Request\.Builder\.ofWindow\(view\)/)
    assert.match(probeKt, /setSourceRect\(local\)/)
    assert.doesNotMatch(probeKt, /PixelCopy\.request\(\s*view,/)
    assert.doesNotMatch(probeKt, /drawWebViewJpeg|\.draw\(/)
    const bridge = readFileSync(
      join(
        here,
        '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/bridge/PocketBridge.kt',
      ),
      'utf8',
    )
    assert.match(bridge, /fun sampleBackdropProbe\(/)
    assert.match(bridge, /BackdropProbe\.sampleSync\(activity,/)
  })

  it('wallpaper chrome plates use rgba + paint vars (device menu / dock / tips)', () => {
    const tokens = readComponentsCss()
    const shell = readStyleBundle(join(here, '../styles/shell-nav.css'))
    const home = readInUseHomeCss()
    const host = readStyleBundle(join(here, '../styles/host-chrome.css'))
    const studio = readStudioCss()
    assert.match(tokens, /--host-panel-glass-alpha:\s*0\.96/)
    assert.match(tokens, /--host-popover-glass-alpha:\s*0\.96/)
    assert.match(tokens, /--host-tip-glass-alpha:\s*0\.9/)
    assert.match(tokens, /--host-sheet-glass-alpha:\s*0\.96/)
    assert.match(tokens, /--host-dim-glass-alpha:\s*0\.55/)
    assert.match(
      tokens,
      /html\[data-backdrop-paint='ok'\]\s*\{[^}]*--host-panel-glass-pct:\s*72%/s,
    )
    assert.match(
      tokens,
      /html\[data-backdrop-paint='ok'\]\s*\{[^}]*--host-tip-glass-pct:\s*56%/s,
    )
    assert.match(
      tokens,
      /html\[data-backdrop-paint='ok'\]\s*\{[^}]*--host-sheet-glass-pct:\s*88%/s,
    )
    assert.match(
      tokens,
      /html\[data-backdrop-paint='ok'\]\s*\{[^}]*--host-dim-glass-pct:\s*28%/s,
    )
    assert.match(
      home,
      /\.home-device-menu-panel\s*\{[^}]*background-color:\s*var\(--glass-sheet-bg\)/s,
    )
    assert.doesNotMatch(
      home,
      /\.home-device-menu-panel\s*\{[^}]*(--color-bg-panel|rgba\(255,\s*255,\s*255)/s,
    )
    assert.doesNotMatch(
      home,
      /\.home-device-menu-panel\s*\{[^}]*background:\s*color-mix\(in srgb, var\(--color-bg-panel, #fff\) 92%, transparent\)/s,
    )
    assert.match(
      shell,
      /\.sv-seat-dock\s*\{[^}]*background-color:\s*rgba\(248,\s*250,\s*252,\s*var\(--host-dock-glass-alpha\)\)/s,
    )
    assert.doesNotMatch(
      home,
      /\.host-home-info-tips,\s*\n\.host-home-info-parked\s*\{[^}]*var\(--host-tip-glass-alpha\)/s,
    )
    assert.match(
      home,
      /\.host-home-info-tips,\s*\n\.host-home-info-parked\s*\{[^}]*background:\s*transparent/s,
    )
    assert.match(
      host,
      /html\[data-host-wallpaper\] \.launcher-home-search-bar[\s\S]*?background-color:\s*rgba\(248,\s*250,\s*252,\s*var\(--host-tip-glass-alpha\)\)/,
    )
    assert.doesNotMatch(
      host,
      /html\[data-host-wallpaper\] \.launcher-home-search-bar\s*\{[^}]*background:\s*color-mix\(in srgb, #f8fafc 56%, transparent\)/s,
    )
    assert.match(
      studio,
      /\.studio-dock\s*\{[^}]*background:\s*var\(--glass-sheet-bg\)/s,
    )
    assert.doesNotMatch(
      studio,
      /(^|\n)\.studio-dock\s*\{[^}]*backdrop-filter/s,
    )
    assert.match(
      studio,
      /html\[data-backdrop-paint='ok'\] \.studio-dock\s*\{[^}]*backdrop-filter:\s*var\(--glass-tip-filter\)/s,
    )
    assert.doesNotMatch(
      studio,
      /\.studio-dock\s*\{[^}]*background:\s*color-mix\(in srgb, var\(--color-bg\) 88%, transparent\)/s,
    )
    assert.match(home, /\.chat-hold-overlay\s*\{[^}]*pointer-events:\s*none/s)
    assert.match(home, /\.chat-hold-overlay\s*\{[^}]*background:\s*none/s)
    assert.doesNotMatch(
      home,
      /\.chat-hold-overlay\s*\{[^}]*backdrop-filter/s,
    )
    assert.doesNotMatch(
      home,
      /\.chat-hold-overlay\s*\{[^}]*--host-dim-glass/s,
    )
    assert.doesNotMatch(tokens, /chat-hold-overlay/)
    assert.match(
      shell,
      /\.launcher-dock-menu\s*\{[^}]*background-color:\s*rgba\(255,\s*255,\s*255,\s*var\(--host-panel-glass-alpha\)\)/s,
    )
    assert.match(tokens, /html:not\(\[data-backdrop-paint='ok'\]\) \.home-device-menu-panel/)
    assert.match(tokens, /html:not\(\[data-backdrop-paint='ok'\]\) \.launcher-dock-menu/)
    // The options menu sits over icons the row blur cannot reach: a near-opaque
    // tint of the glass sheet family, never pure white, and no filter of its own.
    assert.match(
      home,
      /\.home-chat-dock-menu\s*\{[^}]*background-color:\s*rgba\(var\(--glass-tint-rgb\),\s*0\.98\)/s,
    )
    assert.doesNotMatch(home, /\.home-chat-dock-menu\s*\{[^}]*(#fff\b|#ffffff|--color-bg-panel)/s)
    assert.doesNotMatch(home, /\.home-chat-dock-menu-scrim/)
    assert.doesNotMatch(home, /\.home-chat-dock-menu\s*\{[^}]*backdrop-filter/s)
    assert.match(tokens, /backdrop-filter:\s*none/)
  })

  it('containers that hold blurred menus keep their blur on ::before (Backdrop Root)', () => {
    const styleDir = join(here, '../styles')
    const css = ['components.css', 'shell-nav.css', 'in-use-home.css']
      .map((name) => readHostStyleSheet(name))
      .join('\n')
      .replace(/\/\*[\s\S]*?\*\//g, '')
    for (const sel of ['.launcher-dock', '.home-chat-dock-row']) {
      const own = css
        .split('}')
        .filter((rule) => {
          const head = rule.split('{')[0] ?? ''
          return head
            .split(',')
            .some((s) => s.trim() === sel) && /\{/.test(rule)
        })
        .filter((rule) => /backdrop-filter\s*:/.test(rule))
      assert.deepEqual(own, [], `${sel} must not carry backdrop-filter itself`)
      const layer = css
        .split('}')
        .some((rule) => {
          const head = rule.split('{')[0] ?? ''
          const body = rule.split('{')[1] ?? ''
          if (!head.includes(`${sel}::before`) || !/backdrop-filter\s*:\s*blur\(/.test(body)) {
            return false
          }
          if (
            head
              .split(',')
              .some((s) => s.trim() === `${sel}::before`)
          ) {
            return true
          }
          return head.includes("data-backdrop-paint='ok'")
        })
      assert.ok(
        layer,
        `${sel}::before must carry the blur (plain ::before or under data-backdrop-paint=ok)`,
      )
      assert.match(
        css,
        new RegExp(
          `html:not\\(\\[data-backdrop-paint='ok'\\]\\) ${sel.replace('.', '\\.')}::before`,
        ),
        `${sel}::before must drop the blur unless the probe says ok`,
      )
    }
    assert.doesNotMatch(css, /\.host-home-info-tips::before/)
    assert.doesNotMatch(css, /\.host-home-info-parked::before/)
    assert.doesNotMatch(
      css,
      /\.host-home-info-tips\s*\{[^}]*backdrop-filter\s*:/,
    )
    assert.doesNotMatch(
      css,
      /\.host-home-info-parked\s*\{[^}]*backdrop-filter\s*:/,
    )
  })

  it('host styles with backdrop blur do not rely on color-mix-only fills', () => {
    const styleDir = join(here, '../styles')
    const files = [
      'components.css',
      'shell-nav.css',
      'in-use-home.css',
      'host-chrome.css',
      'studio.css',
    ]
    const offenders: string[] = []
    for (const name of files) {
      const css = readHostStyleSheet(name)
      const bare = css.replace(/\/\*[\s\S]*?\*\//g, '')
      const rules = bare.split('}')
      for (const rule of rules) {
        if (!/backdrop-filter\s*:/.test(rule)) continue
        if (!/background\s*:\s*color-mix\([^;]*transparent/.test(rule)) continue
        if (/background-color\s*:\s*rgba\s*\(/.test(rule)) continue
        const snippet = rule.replace(/\s+/g, ' ').trim().slice(0, 120)
        offenders.push(`${name}: ${snippet}`)
      }
    }
    assert.deepEqual(offenders, [])
  })

  describe('native backdrop paint trust (vivo / iQOO)', () => {
    /** Installs an Android installed-host shell with the given SepzokAndroid bridge. */
    function installAndroidHost(
      store: Map<string, string>,
      dataset: Record<string, string | undefined>,
      android: Record<string, unknown>,
      cssSupports = true,
    ): void {
      Object.defineProperty(globalThis, 'localStorage', {
        value: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => {
            store.set(k, String(v))
          },
          removeItem: (k: string) => {
            store.delete(k)
          },
        },
        configurable: true,
      })
      Object.defineProperty(globalThis, 'document', {
        value: { documentElement: { dataset }, querySelector: () => null },
        configurable: true,
      })
      Object.defineProperty(globalThis, 'window', {
        value: {
          SepzokAndroid: android,
          __sepzokHostBridgeToken: 't',
          dispatchEvent() {},
          addEventListener() {},
          removeEventListener() {},
        },
        configurable: true,
      })
      Object.defineProperty(globalThis, 'location', {
        value: { hostname: 'appassets.androidplatform.net' },
        configurable: true,
      })
      Object.defineProperty(globalThis, 'CSS', {
        value: { supports: () => cssSupports },
        configurable: true,
      })
    }

    it('css trust overwrites a cached flat with ok and never samples PixelCopy', async () => {
      const store = new Map<string, string>([[HOST_BACKDROP_PAINT_KEY, JSON.stringify({ paint: 'flat', webview: null })]])
      const dataset: Record<string, string | undefined> = {}
      let sampled = 0
      installAndroidHost(store, dataset, {
        systemUiRpc: (token: string, method: string) =>
          token === 't' && method === 'backdropPaintTrust'
            ? '{"ok":true,"status":200,"body":{"mode":"css","brand":null,"model":null}}'
            : '{"ok":false,"status":403,"body":{"error":"denied"}}',
        sampleBackdropProbe: () => {
          sampled += 1
          return null
        },
      })
      assert.equal(trustCssBackdropPaint(), true)
      assert.equal(needsAndroidBackdropPaintProbe(), false)
      assert.equal(await probeHostBackdropPaint(), 'ok')
      assert.equal(await ensureHostBackdropPaintProbed(), 'ok')
      assert.equal(storedPaint(store), 'ok')
      assert.equal(dataset.backdropPaint, 'ok')
      assert.equal(sampled, 0)
    })

    it('css trust with CSS unsupported records flat, not ok', async () => {
      const store = new Map<string, string>()
      const dataset: Record<string, string | undefined> = {}
      installAndroidHost(
        store,
        dataset,
        { systemUiRpc: () => '{"ok":true,"status":200,"body":{"mode":"css","brand":null,"model":null}}' },
        false,
      )
      assert.equal(await ensureHostBackdropPaintProbed(), 'flat')
      assert.equal(storedPaint(store), 'flat')
    })

    it('probe mode or a missing bridge keeps the cached flat and the PixelCopy path', async () => {
      for (const android of [
        { systemUiRpc: () => '{"ok":true,"status":200,"body":{"mode":"probe","brand":null,"model":null}}', sampleBackdropProbe: () => null },
        { systemUiRpc: () => '{"ok":false,"status":403,"body":{"error":"denied"}}', sampleBackdropProbe: () => null },
        { sampleBackdropProbe: () => null },
      ]) {
        const store = new Map<string, string>([[HOST_BACKDROP_PAINT_KEY, JSON.stringify({ paint: 'flat', webview: null })]])
        const dataset: Record<string, string | undefined> = {}
        installAndroidHost(store, dataset, android)
        assert.equal(trustCssBackdropPaint(), false)
        assert.equal(needsAndroidBackdropPaintProbe(), true)
        assert.equal(await ensureHostBackdropPaintProbed(), 'flat')
        assert.equal(storedPaint(store), 'flat')
      }
    })

    it('bad native replies never count as css trust', () => {
      assert.equal(parseAndroidBackdropPaintTrust('{"mode":"css"}'), true)
      assert.equal(parseAndroidBackdropPaintTrust('{"mode":"probe"}'), false)
      assert.equal(parseAndroidBackdropPaintTrust('{"mode":"CSS"}'), false)
      assert.equal(parseAndroidBackdropPaintTrust('{"mode":true}'), false)
      assert.equal(parseAndroidBackdropPaintTrust('not json'), false)
      assert.equal(parseAndroidBackdropPaintTrust('null'), false)
      assert.equal(parseAndroidBackdropPaintTrust(''), false)
      assert.equal(parseAndroidBackdropPaintTrust(undefined), false)
      const store = new Map<string, string>()
      const dataset: Record<string, string | undefined> = {}
      installAndroidHost(store, dataset, {
        systemUiRpc: () => {
          throw new Error('bridge gone')
        },
        sampleBackdropProbe: () => null,
      })
      assert.equal(trustCssBackdropPaint(), false)
    })

    it('calls the bridge as a member and never detaches the function', () => {
      const paint = readFileSync(join(here, 'hostBackdropPaint.ts'), 'utf8')
      assert.match(paint, /android\.systemUiRpc\(token, 'backdropPaintTrust', '\{\}'\)/)
      assert.match(paint, /typeof android\.systemUiRpc !== 'function'/)
      assert.doesNotMatch(paint, /const\s+\w+\s*=\s*android\.systemUiRpc/)
      assert.doesNotMatch(paint, /android\.backdropPaintTrust/)
    })

    it('native trust is keyed on vivo / iqoo in the Kotlin side only', () => {
      const dir = join(
        here,
        '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/bridge',
      )
      const trust = readFileSync(join(dir, 'BackdropPaintTrust.kt'), 'utf8')
      const bridge = readFileSync(join(dir, 'PocketBridge.kt'), 'utf8')
      const systemUi = readFileSync(join(dir, 'BridgeSystemUi.kt'), 'utf8')
      assert.match(trust, /setOf\("vivo", "iqoo"\)/)
      assert.doesNotMatch(bridge, /fun backdropPaintTrust/)
      assert.match(systemUi, /"backdropPaintTrust" -> \{/)
      assert.match(systemUi, /BackdropPaintTrust\.modeFor\(Build\.BRAND, Build\.MANUFACTURER\)/)
      assert.match(systemUi, /BackdropPaintTrust\.replyJson\(mode, Build\.BRAND, Build\.MODEL\)/)
      assert.doesNotMatch(bridge, /userAgent/)
    })

    it('parses brand and model for the report without changing css verdict', () => {
      assert.deepEqual(
        parseAndroidBackdropPaintTrustInfo('{"mode":"css","brand":"vivo","model":"V2145A"}'),
        { css: true, brand: 'vivo', model: 'V2145A' },
      )
      assert.deepEqual(
        parseAndroidBackdropPaintTrustInfo('{"mode":"probe","brand":"Redmi","model":null}'),
        { css: false, brand: 'Redmi', model: null },
      )
      assert.deepEqual(parseAndroidBackdropPaintTrustInfo('not json'), {
        css: false,
        brand: null,
        model: null,
      })
    })
  })

  describe('versioned cache, control sample, failed launches, report', () => {
    type Rgb = { r: number; g: number; b: number }
    const CHROME_131 =
      'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
    const PLATE: Rgb = { r: 200, g: 200, b: 200 }
    const CONTROL: Rgb = { r: 255, g: 255, b: 255 }

    function installEnv(opts: {
      store?: Map<string, string>
      trust?: string
      /** Sampled colour per probe mode; null = inconclusive capture. */
      pick?: (mode: string | undefined, nth: number) => Rgb | null
    }): { store: Map<string, string>; sampled: string[] } {
      const store = opts.store ?? new Map<string, string>()
      const dataset: Record<string, string | undefined> = {}
      const sampled: string[] = []
      const counts = new Map<string, number>()
      const dock = {
        getBoundingClientRect: () => ({ left: 10, top: 700, width: 360, height: 64 }),
      }
      Object.defineProperty(globalThis, 'localStorage', {
        value: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => void store.set(k, String(v)),
          removeItem: (k: string) => void store.delete(k),
        },
        configurable: true,
      })
      Object.defineProperty(globalThis, 'document', {
        value: {
          documentElement: { dataset },
          querySelector: (sel: string) => (sel === '.launcher-dock' ? dock : null),
        },
        configurable: true,
      })
      const trustReply = opts.trust
      Object.defineProperty(globalThis, 'window', {
        value: {
          SepzokAndroid: {
            ...(trustReply === undefined
              ? {}
              : {
                  systemUiRpc: (_token: string, method: string) =>
                    method === 'backdropPaintTrust' && trustReply !== undefined
                      ? JSON.stringify({ ok: true, status: 200, body: JSON.parse(trustReply) })
                      : JSON.stringify({ ok: false, status: 404, body: {} }),
                }),
            sampleBackdropProbe: () => {
              const mode = dataset.backdropPaintProbe
              const key = mode ?? ''
              const nth = (counts.get(key) ?? 0) + 1
              counts.set(key, nth)
              sampled.push(key)
              const rgb = opts.pick ? opts.pick(mode, nth) : PLATE
              if (!rgb) return null
              return JSON.stringify({
                ok: true,
                composited: true,
                left: rgb,
                right: rgb,
              })
            },
          },
          __sepzokHostBridgeToken: 't',
          dispatchEvent() {},
          addEventListener() {},
          removeEventListener() {},
        },
        configurable: true,
      })
      Object.defineProperty(globalThis, 'location', {
        value: { hostname: 'appassets.androidplatform.net' },
        configurable: true,
      })
      Object.defineProperty(globalThis, 'CSS', {
        value: { supports: () => true },
        configurable: true,
      })
      return { store, sampled }
    }

    it('control must separate from plate; flat needs control proof', async () => {
      assert.equal(
        classifyBackdropProbeControl(
          { left: PLATE, right: PLATE },
          { left: CONTROL, right: CONTROL },
        ),
        true,
      )
      assert.equal(
        classifyBackdropProbeControl(
          { left: PLATE, right: PLATE },
          { left: { r: 205, g: 200, b: 200 }, right: PLATE },
        ),
        false,
      )
      assert.ok(BACKDROP_PAINT_CONTROL_MIN > 0)

      // Sampler blind: control equals plate → inconclusive, nothing trusted.
      installEnv({ pick: () => PLATE })
      const blind = await probeHostBackdropPaintDetailed()
      assert.equal(blind.verdict, 'inconclusive')
      assert.equal(blind.controlDelta, 0)
      assert.equal(blind.plateBlurDelta, null)
    })

    it('flat needs control proof and two agreeing plate→blur rounds', async () => {
      installEnv({
        pick: (mode) => (mode === BACKDROP_PAINT_PROBE_CONTROL ? CONTROL : PLATE),
      })
      const out = await probeHostBackdropPaintDetailed()
      assert.equal(out.verdict, 'flat')
      assert.equal(out.plateBlurDelta, 0)
      assert.equal(out.controlDelta, 165)
    })

    it('mid-band blur delta is inconclusive, not flat', async () => {
      installEnv({
        pick: (mode) =>
          mode === BACKDROP_PAINT_PROBE_CONTROL
            ? CONTROL
            : mode === BACKDROP_PAINT_PROBE_BLUR
              ? { r: 190, g: 200, b: 200 }
              : PLATE,
      })
      const out = await probeHostBackdropPaintDetailed()
      assert.equal(out.verdict, 'inconclusive')
      assert.equal(out.plateBlurDelta, 10)
    })

    it('a second round that disagrees with a flat first round is inconclusive', async () => {
      installEnv({
        pick: (mode, nth) => {
          if (mode === BACKDROP_PAINT_PROBE_CONTROL) return CONTROL
          if (mode === BACKDROP_PAINT_PROBE_BLUR) {
            return nth === 1 ? PLATE : { r: 190, g: 200, b: 200 }
          }
          return PLATE
        },
      })
      assert.equal((await probeHostBackdropPaintDetailed()).verdict, 'inconclusive')
    })

    it('a strong blur delta is ok on one round', async () => {
      installEnv({
        pick: (mode) =>
          mode === BACKDROP_PAINT_PROBE_CONTROL
            ? CONTROL
            : mode === BACKDROP_PAINT_PROBE_BLUR
              ? { r: 160, g: 170, b: 190 }
              : PLATE,
      })
      assert.equal((await probeHostBackdropPaintDetailed()).verdict, 'ok')
    })

    it('inconclusive launch does not cache; the third failed launch records flat and stops probing', async () => {
      const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
      Object.defineProperty(globalThis, 'navigator', {
        value: undefined,
        configurable: true,
      })
      try {
        const store = new Map<string, string>([
          [
            HOST_BACKDROP_PAINT_ATTEMPTS_KEY,
            JSON.stringify({ webview: null, n: BACKDROP_PROBE_MAX_FAILED_LAUNCHES - 1 }),
          ],
        ])
        const env = installEnv({ store, pick: () => null })
        assert.equal(await ensureHostBackdropPaintProbed(), 'flat')
        assert.equal(storedPaint(store), 'flat')
        assert.equal(store.has(HOST_BACKDROP_PAINT_ATTEMPTS_KEY), false)
        const report = readHostBackdropPaintReport()
        assert.equal(report?.source, 'attempts-exhausted')
        const sampledBefore = env.sampled.length
        assert.equal(await ensureHostBackdropPaintProbed(), 'flat')
        assert.equal(env.sampled.length, sampledBefore, 'no probe after record')
      } finally {
        if (original) Object.defineProperty(globalThis, 'navigator', original)
        else delete (globalThis as Record<string, unknown>).navigator
      }
    })

    it('a conclusive ok clears the failed-launch counter', async () => {
      const store = new Map<string, string>([
        [HOST_BACKDROP_PAINT_ATTEMPTS_KEY, JSON.stringify({ webview: null, n: 2 })],
      ])
      installEnv({
        store,
        pick: (mode) =>
          mode === BACKDROP_PAINT_PROBE_CONTROL
            ? CONTROL
            : mode === BACKDROP_PAINT_PROBE_BLUR
              ? { r: 160, g: 170, b: 190 }
              : PLATE,
      })
      assert.equal(await ensureHostBackdropPaintProbed(), 'ok')
      assert.equal(storedPaint(store), 'ok')
      assert.equal(store.has(HOST_BACKDROP_PAINT_ATTEMPTS_KEY), false)
    })

    it('a WebView major change resets the failed-launch counter', async () => {
      const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
      Object.defineProperty(globalThis, 'navigator', {
        value: { userAgent: CHROME_131 },
        configurable: true,
      })
      try {
        const store = new Map<string, string>([
          [HOST_BACKDROP_PAINT_ATTEMPTS_KEY, JSON.stringify({ webview: 120, n: 2 })],
        ])
        installEnv({ store, pick: () => null })
        assert.equal(await ensureHostBackdropPaintProbed(), 'flat')
        assert.deepEqual(
          JSON.parse(store.get(HOST_BACKDROP_PAINT_ATTEMPTS_KEY) ?? 'null'),
          { webview: 131, n: 1 },
        )
        assert.equal(store.has(HOST_BACKDROP_PAINT_KEY), false, 'inconclusive is not cached')
      } finally {
        if (original) Object.defineProperty(globalThis, 'navigator', original)
        else delete (globalThis as Record<string, unknown>).navigator
      }
    })

    it('css trust writes a report with brand and model; a cache hit writes none', async () => {
      const store = new Map<string, string>()
      installEnv({
        store,
        trust: '{"mode":"css","brand":"vivo","model":"V2145A"}',
      })
      assert.equal(await ensureHostBackdropPaintProbed(), 'ok')
      const report = readHostBackdropPaintReport()
      assert.equal(report?.source, 'css-trust')
      assert.equal(report?.brand, 'vivo')
      assert.equal(report?.model, 'V2145A')
      assert.equal(report?.paint, 'ok')

      store.delete(HOST_BACKDROP_PAINT_REPORT_KEY)
      const hit = new Map<string, string>([
        [HOST_BACKDROP_PAINT_KEY, JSON.stringify({ paint: 'ok', webview: null })],
      ])
      installEnv({ store: hit })
      assert.equal(await ensureHostBackdropPaintProbed(), 'ok')
      assert.equal(hit.has(HOST_BACKDROP_PAINT_REPORT_KEY), false)
    })

    it('control CSS is opaque, keeps no blur, and blur stays on the blur mode only', () => {
      const css = readComponentsCss().replace(
        /\/\*[\s\S]*?\*\//g,
        '',
      )
      const rule = css.match(/html\[data-backdrop-paint-probe='control'\]\s*\{([^}]*)\}/)
      assert.ok(rule, 'control rule exists')
      assert.match(rule[1]!, /--host-dock-glass-alpha:\s*1\b/)
      assert.doesNotMatch(rule[1]!, /backdrop-filter/)
      assert.doesNotMatch(css, /data-backdrop-paint-probe='control'[^{]*\{[^}]*backdrop-filter/)
    })
  })
})
