import { readStudioViewSource } from '../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  PREVIEW_KEYBOARD,
  PREVIEW_LANDSCAPE,
  PREVIEW_PHONE_SHORT_SIDE,
  PREVIEW_PORTRAIT,
  previewDeviceSize,
  previewSceneVisualSize,
  shouldShowPreviewBezel,
  shouldShowPreviewDeviceChrome,
  snapPreviewSceneScale,
} from './previewDevice.ts'

const root = dirname(fileURLToPath(import.meta.url))

describe('previewDeviceSize', () => {
  it('uses 390×844 portrait and 844×390 landscape', () => {
    assert.deepEqual(previewDeviceSize('portrait'), PREVIEW_PORTRAIT)
    assert.deepEqual(previewDeviceSize('landscape'), PREVIEW_LANDSCAPE)
    assert.equal(PREVIEW_PORTRAIT.width, 390)
    assert.equal(PREVIEW_PORTRAIT.height, 844)
    assert.equal(PREVIEW_LANDSCAPE.width, 844)
    assert.equal(PREVIEW_LANDSCAPE.height, 390)
  })

  it('keeps keyboard inset at 280', () => {
    assert.equal(PREVIEW_KEYBOARD, 280)
  })
})

describe('preview scale helper is not a user scene', () => {
  it('only multiplies CSS px and does not pick a device scene', () => {
    const css = previewDeviceSize('portrait')
    const visual = previewSceneVisualSize(css, 0.5)
    assert.deepEqual(visual, { width: 195, height: 422 })
    assert.deepEqual(previewDeviceSize('portrait'), css)
    const src = readFileSync(join(root, 'previewDevice.ts'), 'utf8')
    assert.match(src, /previewSceneVisualSize/)
    assert.doesNotMatch(src, /isNativeShell/)
    assert.doesNotMatch(src, /user scene/)
  })

  it('snaps zoom to a whole CSS-pixel visual width without changing iframe px', () => {
    const css = previewDeviceSize('portrait')
    const snapped = snapPreviewSceneScale(css, 0.73)
    const visual = previewSceneVisualSize(css, snapped)
    assert.equal(visual.width, Math.round(css.width * 0.73))
    assert.equal(visual.width, Math.round(visual.width))
    assert.equal(snapPreviewSceneScale(css, 1), 1)
    assert.deepEqual(previewDeviceSize('portrait'), css)
    assert.equal(css.width, 390)
    assert.equal(css.height, 844)
    const src = readFileSync(join(root, 'previewDevice.ts'), 'utf8')
    assert.match(src, /snapPreviewSceneScale/)
    assert.doesNotMatch(src, /devicePixelRatio/)
  })

  it('shows bezel on chrome hosts, including the create work stage', () => {
    assert.equal(shouldShowPreviewBezel({ chromeHost: true }), true)
    assert.equal(shouldShowPreviewBezel({ chromeHost: false }), false)
    const src = readFileSync(join(root, 'previewDevice.ts'), 'utf8')
    const float = readFileSync(join(root, '../components/PreviewFloatWindow.tsx'), 'utf8')
    assert.doesNotMatch(src, /framedCreate/)
    assert.doesNotMatch(float, /framedCreate/)
  })
})

describe('preview attention-mode wiring', () => {
  it('does not add pocket-force-landscape from the device frame', () => {
    const src = readFileSync(join(root, '../components/PreviewDeviceFrame.tsx'), 'utf8')
    assert.doesNotMatch(src, /pocket-force-landscape/)
  })

  it('PreviewDeviceChrome keeps protruding side buttons on the matte shell', () => {
    const src = readFileSync(join(root, '../components/PreviewDeviceFrame.tsx'), 'utf8')
    assert.match(src, /preview-device-btns/)
    assert.match(src, /is-silent/)
    assert.match(src, /is-vol-up/)
    assert.match(src, /is-vol-down/)
    assert.match(src, /is-power/)
    const css = readFileSync(join(root, '../styles/preview-device.css'), 'utf8')
    assert.match(css, /\.preview-device-btn\.is-silent \{[\s\S]*left:\s*-14px/)
    assert.match(css, /\.preview-device-btn\.is-power \{[\s\S]*right:\s*-14px/)
  })

  it('PreviewFrame only wraps the device chrome when the helper allows it', () => {
    const src = readFileSync(join(root, '../components/PreviewFrame.tsx'), 'utf8')
    assert.match(src, /shouldShowPreviewDeviceChrome/)
    assert.match(src, /PreviewFloatWindow/)
    assert.match(src, /nativeIsolatePreview/)
    assert.match(src, /preview-native-slot/)
    assert.match(src, /studioAgentPreviewShow/)
    assert.doesNotMatch(src, /srcDoc/)
    assert.doesNotMatch(src, /<select/)
    const float = readFileSync(join(root, '../components/PreviewFloatWindow.tsx'), 'utf8')
    assert.doesNotMatch(float, /<select/)
    assert.doesNotMatch(float, /PREVIEW_SCENE_IDS/)
    assert.doesNotMatch(float, /studio\.preview\.scene\./)
    assert.match(float, /shouldShowPreviewBezel/)
    assert.match(float, /PreviewDeviceFrame/)
    assert.match(float, /bezel=\{false\}/)
    assert.match(float, /nativeIsolatePreview/)
    assert.match(float, /preview-float-scene-native/)
    assert.doesNotMatch(float, /outline:\s*solid/)
  })

  it('Studio and i18n no longer expose device-scene sizes', () => {
    const view = readStudioViewSource()
    const frame = readFileSync(join(root, '../components/PreviewFrame.tsx'), 'utf8')
    const float = readFileSync(join(root, '../components/PreviewFloatWindow.tsx'), 'utf8')
    const zh = readFileSync(join(root, 'i18n/locales/zh-CN/studio.ts'), 'utf8')
    const en = readFileSync(join(root, 'i18n/locales/en/studio.ts'), 'utf8')
    for (const src of [view, frame, float, zh, en]) {
      assert.doesNotMatch(src, /PREVIEW_SCENE_IDS/)
      assert.doesNotMatch(src, /studio\.preview\.scene\./)
    }
    assert.doesNotMatch(zh, /手机竖屏/)
    assert.doesNotMatch(zh, /studio\.preview\.scene\.thisDevice/)
    assert.doesNotMatch(zh, /'studio.preview.pip'/)
    assert.match(zh, /'studio.preview.collapse': '收起'/)
    assert.match(zh, /'studio.preview.open': '测试'/)
    assert.match(zh, /'studio.preview.openApp': '打开'/)
    assert.match(zh, /'studio.preview.pinHome': '主屏幕'/)
    assert.match(zh, /'studio.preview.packApp': '安装'/)
    assert.doesNotMatch(zh, /'studio.preview.fullscreen'/)
    assert.match(zh, /'studio.preview.trialHint': '当前为预览，填写的内容不会保留到正式使用'/)
    assert.match(frame, /empty=\{emptyStarter\}/)
    assert.match(frame, /isEmptyStarterApp/)
    assert.match(frame, /railActions=\{railActions\}/)
    assert.match(view, /railActions=\{previewRail\}/)
    assert.match(view, /createModeRunEnabled && !emptyStarterPreview/)
    assert.match(view, /fullscreen: previewStack === 'fullscreen'/)
  })

  it('PreviewDeviceFrame does not fit-scale with a second transform', () => {
    const src = readFileSync(join(root, '../components/PreviewDeviceFrame.tsx'), 'utf8')
    assert.doesNotMatch(src, /ResizeObserver/)
    assert.doesNotMatch(src, /transform: `scale/)
  })

  it('scales the iframe once in WebKit and iOS while keeping zoom in Chromium', () => {
    const float = readFileSync(join(root, '../components/PreviewFloatWindow.tsx'), 'utf8')
    const css = readFileSync(join(root, '../styles/preview-device.css'), 'utf8')
    assert.match(float, /snapPreviewSceneScale/)
    assert.match(
      float,
      /isIosShell\(\)\s*\|\|\s*CSS\.supports\('-webkit-nbsp-mode: space'\)\s*\? \{ transform: `scale\(\$\{stageScale\}\)` \}\s*: \{ zoom: stageScale \}/,
    )
    assert.match(css, /\.preview-float-scene \{[^}]*transform-origin:\s*top left/)
    assert.match(css, /\.preview-float-scene-native \{[\s\S]*zoom:\s*1/)
    assert.doesNotMatch(
      css,
      /(?<![-\w])\.preview-float-scene \{[^}]*transform:\s*scale/,
    )
    assert.doesNotMatch(css, /\.preview-float-screen \{[^}]*contain:\s*paint/)
  })

  it('in-phone keyboard listens for the preview focus message', () => {
    const src = readFileSync(join(root, '../components/PreviewDeviceFrame.tsx'), 'utf8')
    assert.match(src, /source !== 'sepzok-preview'/)
    assert.doesNotMatch(src, /pocket-preview/)
  })

  it('plain frames do not stamp data-preview-device unless the host frames them', () => {
    const src = readFileSync(join(root, '../components/PreviewDeviceFrame.tsx'), 'utf8')
    assert.match(src, /const phone = bezel \|\| framed/)
    assert.match(src, /framed = false/)
    assert.match(src, /\.\.\.\(phone/)
    assert.match(src, /'data-preview-device'/)
    assert.match(src, /: \{\}\)/)
  })

  it('capture still targets the Studio preview iframe', () => {
    const capture = readFileSync(join(root, 'studio/previewCapture.ts'), 'utf8')
    assert.match(capture, /\.studio-preview-host iframe\.preview-frame/)
  })
})

describe('shouldShowPreviewDeviceChrome', () => {
  const prevLocation = (globalThis as { location?: Location }).location
  const prevWindow = (globalThis as { window?: unknown }).window
  const prevNavigator = (globalThis as { navigator?: Navigator }).navigator

  afterEach(() => {
    if (prevLocation) {
      ;(globalThis as { location: Location }).location = prevLocation
    } else {
      delete (globalThis as { location?: Location }).location
    }
    if (prevWindow) {
      ;(globalThis as { window: unknown }).window = prevWindow
    } else {
      delete (globalThis as { window?: unknown }).window
    }
    if (prevNavigator) {
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: prevNavigator,
      })
    }
  })

  function setHost(hostname: string) {
    ;(globalThis as { location: { hostname: string } }).location = { hostname }
  }

  function setViewport(opts: {
    width: number
    height: number
    hoverNone?: boolean
    coarse?: boolean
    ua?: string
    uaMobile?: boolean | null
  }) {
    ;(globalThis as { window: unknown }).window = {
      innerWidth: opts.width,
      innerHeight: opts.height,
      matchMedia: (query: string) => ({
        matches:
          query.includes('hover: none') &&
          query.includes('pointer: coarse') &&
          Boolean(opts.hoverNone) &&
          Boolean(opts.coarse),
      }),
    }
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        userAgent:
          opts.ua ??
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120.0.0.0',
        userAgentData:
          opts.uaMobile == null ? undefined : { mobile: opts.uaMobile },
      },
    })
  }

  it('is on for desktop, installed, and phone Studio preview', () => {
    setHost('localhost')
    assert.equal(shouldShowPreviewDeviceChrome(), true)
    setHost('appassets.androidplatform.net')
    assert.equal(shouldShowPreviewDeviceChrome(), true)
    setHost('appassets.sepzod.runtime')
    assert.equal(shouldShowPreviewDeviceChrome(), true)
  })

  it('keeps RunView unframed and still frames Studio create on phone or installed', () => {
    setHost('appassets.androidplatform.net')
    assert.equal(shouldShowPreviewDeviceChrome({ surface: 'studio-create' }), true)
    assert.equal(shouldShowPreviewDeviceChrome({ surface: 'run' }), false)
    setHost('localhost')
    setViewport({ width: 390, height: 844, hoverNone: true, coarse: true })
    assert.equal(shouldShowPreviewDeviceChrome({ surface: 'studio-create' }), true)
    assert.equal(shouldShowPreviewDeviceChrome({ surface: 'run' }), false)
  })

  it('stays on for a phone browser (coarse, no hover, short side)', () => {
    setHost('localhost')
    setViewport({ width: 390, height: 844, hoverNone: true, coarse: true })
    assert.equal(shouldShowPreviewDeviceChrome(), true)
    setViewport({ width: 844, height: 390, hoverNone: true, coarse: true })
    assert.equal(shouldShowPreviewDeviceChrome(), true)
    assert.ok(PREVIEW_PHONE_SHORT_SIDE >= 390)
  })

  it('stays on for a narrow desktop window (mouse, not coarse)', () => {
    setHost('localhost')
    setViewport({ width: 390, height: 844, hoverNone: false, coarse: false })
    assert.equal(shouldShowPreviewDeviceChrome(), true)
  })

  it('stays on for a tablet-sized coarse viewport', () => {
    setHost('localhost')
    setViewport({ width: 768, height: 1024, hoverNone: true, coarse: true })
    assert.equal(shouldShowPreviewDeviceChrome(), true)
  })

  it('stays on for desktop DevTools phone (userAgentData.mobile + short side)', () => {
    setHost('localhost')
    setViewport({
      width: 390,
      height: 844,
      hoverNone: false,
      coarse: false,
      uaMobile: true,
    })
    assert.equal(shouldShowPreviewDeviceChrome(), true)
  })

  it('stays on for desktop DevTools phone (Mobile UA when no client hint)', () => {
    setHost('localhost')
    setViewport({
      width: 844,
      height: 390,
      hoverNone: false,
      coarse: false,
      ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148',
      uaMobile: null,
    })
    assert.equal(shouldShowPreviewDeviceChrome(), true)
  })

  it('stays on for desktop DevTools iPhone (Mobile UA even if client hint stays false)', () => {
    setHost('localhost')
    setViewport({
      width: 390,
      height: 844,
      hoverNone: false,
      coarse: false,
      ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148',
      uaMobile: false,
    })
    assert.equal(shouldShowPreviewDeviceChrome(), true)
  })
})
