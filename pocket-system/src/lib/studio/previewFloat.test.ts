import { readStudioCss, readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  PREVIEW_BEZEL_CHROME_PX,
  PREVIEW_COMPOSER_RESERVE,
  PREVIEW_FLOAT_PAD,
  PREVIEW_GUTTER_MIN,
  PREVIEW_TRIAL_HINT_HIDE_MS,
  clearPreviewTrialHintDismissals,
  createPreviewStageLayoutOpts,
  dismissPreviewTrialHint,
  isPreviewTrialHintDismissed,
  computePreviewKeyboardTranslateY,
  latchCreateUnderlayHostSize,
  PREVIEW_KEYBOARD_FOCUS_MARGIN_PX,
  previewTrialHintVisible,
  PREVIEW_PIP_SHORT_SIDE,
  attentionModeAfterContentAppears,
  clampPreviewFloatOrigin,
  defaultPipOrigin,
  inspectCanvasBox,
  inspectContentBox,
  inspectLayout,
  parsePreviewFloatStored,
  pipChromeSize,
  pipVisualSize,
  PREVIEW_BEZEL_RADIUS_PX,
  PREVIEW_BEZEL_RING_PX,
  previewBezelVisualChrome,
  previewBezelVisualRadius,
  previewBezelVisualRing,
  previewChromeSize,
  previewFloatFillsHost,
  previewFloatSceneCss,
  previewOrientationCss,
  resolvePreviewAttentionMode,
  isOverlayPreviewRequested,
  requestPreviewOverlayAttention,
  resetOverlayPreviewRequestedForTests,
  registerCreatePreviewPane,
  unregisterCreatePreviewPane,
  getCreatePreviewPane,
  resetCreatePreviewPaneForTests,
  setOverlayPreviewRequested,
  shouldPortalParkedPreview,
  shouldPushPreviewFullscreenBack,
  takePreviewOverlayCommand,
} from './previewFloat.ts'
import { previewDeviceSize, previewSceneVisualSize } from '../previewDevice.ts'
import { readStyleBundle } from '../../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('computePreviewKeyboardTranslateY', () => {
  const base = {
    keyboardOpen: true,
    enabled: true,
    measuredHeight: 400,
    hostHeight: 600,
    stageTop: 50,
    stageScale: 1,
    margin: PREVIEW_KEYBOARD_FOCUS_MARGIN_PX,
  }

  it('does not pan when the input is already above the keyboard', () => {
    assert.equal(
      computePreviewKeyboardTranslateY({
        ...base,
        focusRect: { top: 60, bottom: 104 },
      }),
      0,
    )
  })

  it('pans by the needed amount for a mid-screen input', () => {
    assert.equal(
      computePreviewKeyboardTranslateY({
        ...base,
        focusRect: { top: 380, bottom: 424 },
      }),
      -90,
    )
  })

  it('clamps pan to host shrink for a bottom input', () => {
    assert.equal(
      computePreviewKeyboardTranslateY({
        ...base,
        focusRect: { top: 760, bottom: 810 },
      }),
      -200,
    )
  })

  it('clamps pan so the input top stays below the top margin', () => {
    assert.equal(
      computePreviewKeyboardTranslateY({
        ...base,
        focusRect: { top: 80, bottom: 600 },
      }),
      -114,
    )
  })

  it('returns zero without a focus rect', () => {
    assert.equal(
      computePreviewKeyboardTranslateY({ ...base, focusRect: null }),
      0,
    )
  })

  it('returns zero when the keyboard is closed or pan is disabled', () => {
    assert.equal(
      computePreviewKeyboardTranslateY({
        ...base,
        keyboardOpen: false,
        focusRect: { top: 380, bottom: 424 },
      }),
      0,
    )
    assert.equal(
      computePreviewKeyboardTranslateY({
        ...base,
        enabled: false,
        focusRect: { top: 380, bottom: 424 },
      }),
      0,
    )
  })
})

describe('parsePreviewFloatStored', () => {
  it('roundtrips a valid v2 payload', () => {
    const row = {
      v: 2 as const,
      mode: 'inspect' as const,
      fullscreenFromInspect: true,
      left: 24,
      top: 40,
    }
    assert.deepEqual(parsePreviewFloatStored(JSON.stringify(row)), row)
  })

  it('returns null for garbage, v1, and unknown modes', () => {
    assert.equal(parsePreviewFloatStored(null), null)
    assert.equal(parsePreviewFloatStored('{'), null)
    assert.equal(parsePreviewFloatStored(JSON.stringify({ v: 2 })), null)
    assert.equal(
      parsePreviewFloatStored(
        JSON.stringify({
          v: 1,
          chromeHost: true,
          sceneId: 'phone-portrait',
          windowed: true,
          scale: 1,
          left: 0,
          top: 0,
        }),
      ),
      null,
    )
    assert.equal(
      parsePreviewFloatStored(
        JSON.stringify({
          v: 2,
          mode: 'collapsed',
          fullscreenFromInspect: false,
          left: 0,
          top: 0,
        }),
      ),
      null,
    )
    assert.equal(
      parsePreviewFloatStored(
        JSON.stringify({
          v: 2,
          mode: 'pip',
          fullscreenFromInspect: false,
          left: Number.NaN,
          top: 0,
        }),
      ),
      null,
    )
  })
})

describe('resolvePreviewAttentionMode', () => {
  it('collapses empty starters and opens inspect after content appears', () => {
    assert.equal(resolvePreviewAttentionMode({ empty: true, stored: null }), 'collapsed')
    assert.equal(resolvePreviewAttentionMode({ empty: false, stored: null }), 'inspect')
    assert.equal(attentionModeAfterContentAppears(), 'inspect')
  })

  it('restores inspect only when stored and the app is not empty', () => {
    const stored = parsePreviewFloatStored(
      JSON.stringify({
        v: 2,
        mode: 'inspect',
        fullscreenFromInspect: false,
        left: 10,
        top: 10,
      }),
    )
    assert.equal(resolvePreviewAttentionMode({ empty: false, stored }), 'inspect')
    assert.equal(resolvePreviewAttentionMode({ empty: true, stored }), 'collapsed')
    const leftoverPip = parsePreviewFloatStored(
      JSON.stringify({
        v: 2,
        mode: 'pip',
        fullscreenFromInspect: true,
        left: 10,
        top: 10,
      }),
    )
    assert.equal(resolvePreviewAttentionMode({ empty: false, stored: leftoverPip }), 'inspect')
  })
})

describe('preview orientation CSS', () => {
  it('uses 390×844 portrait and 844×390 landscape for the iframe', () => {
    assert.deepEqual(previewOrientationCss(false), { width: 390, height: 844 })
    assert.deepEqual(previewOrientationCss(true), { width: 844, height: 390 })
    assert.deepEqual(previewDeviceSize('portrait'), previewOrientationCss(false))
    assert.deepEqual(previewDeviceSize('landscape'), previewOrientationCss(true))
  })

  it('does not change iframe CSS px when only the visual scale changes', () => {
    const css = previewOrientationCss(false)
    const visual = previewSceneVisualSize(css, 0.5)
    assert.deepEqual(visual, { width: 195, height: 422 })
    assert.deepEqual(previewOrientationCss(false), css)
    assert.notEqual(css.width, visual.width)
  })
})

describe('previewFloatSceneCss', () => {
  it('fills the measured host when fullscreen underlay / run asks for host scene', () => {
    const tall = { width: 390, height: 720 }
    const wide = { width: 430, height: 800 }
    assert.equal(
      previewFloatFillsHost({
        fullscreen: true,
        chromeHost: true,
        inlineScene: false,
      }),
      true,
    )
    assert.equal(
      previewFloatFillsHost({
        chromeHost: true,
        inlineScene: true,
      }),
      true,
    )
    assert.equal(
      previewFloatFillsHost({
        chromeHost: false,
        inlineScene: false,
      }),
      true,
    )
    assert.equal(
      previewFloatFillsHost({
        chromeHost: true,
        inlineScene: false,
      }),
      false,
    )
    assert.deepEqual(
      previewFloatSceneCss({ fillHost: true, landscape: false, host: tall }),
      tall,
    )
    assert.deepEqual(
      previewFloatSceneCss({ fillHost: true, landscape: true, host: wide }),
      wide,
    )
    const fillScaleTall = Math.min(
      tall.width / Math.max(1, tall.width),
      tall.height / Math.max(1, tall.height),
    )
    const fillScaleWide = Math.min(
      wide.width / Math.max(1, wide.width),
      wide.height / Math.max(1, wide.height),
    )
    assert.equal(fillScaleTall, 1)
    assert.equal(fillScaleWide, 1)
  })

  it('keeps the fixed phone scene when framed preview is not filling the host', () => {
    const host = { width: 390, height: 720 }
    assert.deepEqual(
      previewFloatSceneCss({ fillHost: false, landscape: false, host }),
      previewOrientationCss(false),
    )
    assert.deepEqual(
      previewFloatSceneCss({ fillHost: false, landscape: true, host }),
      previewOrientationCss(true),
    )
    const fixed = previewFloatSceneCss({
      fillHost: false,
      landscape: false,
      host,
    })
    const letterboxScale = Math.min(
      host.width / Math.max(1, fixed.width),
      host.height / Math.max(1, fixed.height),
    )
    assert.ok(letterboxScale < 1)
    assert.ok(host.width - fixed.width * letterboxScale > 0)
  })

  it('PreviewFloatWindow and PreviewFrame use host scene only when fullscreen', () => {
    const float = readFileSync(
      join(here, '../../components/PreviewFloatWindow.tsx'),
      'utf8',
    )
    const frame = readFileSync(
      join(here, '../../components/PreviewFrame.tsx'),
      'utf8',
    )
    assert.match(float, /previewFloatFillsHost\(/)
    assert.match(float, /previewFloatSceneCss\(\{\s*fillHost:\s*isFullscreen/)
    assert.match(frame, /previewFloatFillsHost\(/)
    assert.match(frame, /previewFloatSceneCss\(\{/)
    assert.doesNotMatch(float, /const css = previewOrientationCss\(landscape\)/)
    assert.doesNotMatch(
      float,
      /isFullscreen =\s*Boolean\(createPreview\?\.fullscreen\) \|\| !chromeHost \|\| inlineScene/,
    )
  })
})

describe('pipVisualSize', () => {
  it('keeps phone aspect with a 120–160 CSS px short side', () => {
    const portrait = pipVisualSize({ width: 390, height: 844 })
    const landscape = pipVisualSize({ width: 844, height: 390 })
    assert.equal(portrait.width, PREVIEW_PIP_SHORT_SIDE)
    assert.ok(portrait.width >= 120 && portrait.width <= 160)
    assert.ok(Math.abs(portrait.width / portrait.height - 390 / 844) < 1e-9)
    assert.equal(landscape.height, PREVIEW_PIP_SHORT_SIDE)
    assert.ok(Math.abs(landscape.width / landscape.height - 844 / 390) < 1e-9)
  })

  it('adds bezel chrome around the scene so the pip box can show the frame', () => {
    const visual = pipVisualSize({ width: 390, height: 844 })
    const outer = pipChromeSize(visual, PREVIEW_BEZEL_CHROME_PX)
    assert.deepEqual(outer, previewChromeSize(visual, PREVIEW_BEZEL_CHROME_PX))
    assert.ok(outer.width >= visual.width + PREVIEW_BEZEL_CHROME_PX * 2)
    assert.ok(outer.height >= visual.height + PREVIEW_BEZEL_CHROME_PX * 2)
    assert.deepEqual(pipChromeSize(visual, 0), visual)
    assert.ok(PREVIEW_GUTTER_MIN >= 64)
    assert.ok(PREVIEW_GUTTER_MIN <= 88)
  })

  it('keeps a landscape pip outer box at least visual plus bezel', () => {
    const visual = pipVisualSize({ width: 844, height: 390 })
    const outer = pipChromeSize(visual, PREVIEW_BEZEL_CHROME_PX)
    assert.ok(outer.width >= visual.width + PREVIEW_BEZEL_CHROME_PX * 2)
    assert.ok(outer.height >= visual.height + PREVIEW_BEZEL_CHROME_PX * 2)
  })

  it('sizes the pip outer box with scaled chrome, not a fixed 12px ring', () => {
    const css = previewOrientationCss(false)
    const visual = pipVisualSize(css)
    const pipScale = PREVIEW_PIP_SHORT_SIDE / css.width
    const chrome = previewBezelVisualChrome(pipScale)
    const outer = pipChromeSize(visual, chrome)
    assert.equal(outer.width, visual.width + chrome * 2)
    assert.equal(outer.height, visual.height + chrome * 2)
    assert.ok(chrome < PREVIEW_BEZEL_CHROME_PX)
    assert.ok(previewBezelVisualRing(pipScale) < PREVIEW_BEZEL_RING_PX)
  })
})

describe('previewBezelVisualRadius', () => {
  it('scales the logical 47px corner with the scene, not a fixed wrap radius', () => {
    const portrait = previewOrientationCss(false)
    const landscape = previewOrientationCss(true)
    const pipScale = PREVIEW_PIP_SHORT_SIDE / portrait.width
    const landScale = PREVIEW_PIP_SHORT_SIDE / landscape.height
    assert.equal(PREVIEW_BEZEL_RADIUS_PX, 47)
    assert.equal(previewBezelVisualRadius(1), PREVIEW_BEZEL_RADIUS_PX)
    assert.equal(previewBezelVisualRadius(0.5), PREVIEW_BEZEL_RADIUS_PX * 0.5)
    assert.equal(previewBezelVisualRadius(pipScale), PREVIEW_BEZEL_RADIUS_PX * pipScale)
    assert.equal(previewBezelVisualRadius(landScale), PREVIEW_BEZEL_RADIUS_PX * landScale)
    assert.equal(previewBezelVisualRadius(pipScale), previewBezelVisualRadius(landScale))
    assert.ok(previewBezelVisualRadius(pipScale) < PREVIEW_BEZEL_RADIUS_PX)
    assert.equal(previewBezelVisualRadius(0), PREVIEW_BEZEL_RADIUS_PX)
    assert.equal(previewBezelVisualRadius(Number.NaN), PREVIEW_BEZEL_RADIUS_PX)
  })

  it('scales the logical 10px ring and 16px chrome with the same scene scale', () => {
    const pipScale = PREVIEW_PIP_SHORT_SIDE / previewOrientationCss(false).width
    const landScale = PREVIEW_PIP_SHORT_SIDE / previewOrientationCss(true).height
    assert.equal(PREVIEW_BEZEL_RING_PX, 10)
    assert.equal(PREVIEW_BEZEL_CHROME_PX, 16)
    assert.equal(previewBezelVisualRing(1), PREVIEW_BEZEL_RING_PX)
    assert.equal(previewBezelVisualChrome(1), PREVIEW_BEZEL_CHROME_PX)
    assert.equal(previewBezelVisualRing(pipScale), PREVIEW_BEZEL_RING_PX * pipScale)
    assert.equal(previewBezelVisualChrome(pipScale), PREVIEW_BEZEL_CHROME_PX * pipScale)
    assert.equal(previewBezelVisualRing(0.5), PREVIEW_BEZEL_RING_PX * 0.5)
    assert.equal(previewBezelVisualChrome(0.5), PREVIEW_BEZEL_CHROME_PX * 0.5)
    assert.equal(previewBezelVisualRing(pipScale), previewBezelVisualRing(landScale))
    assert.equal(previewBezelVisualChrome(pipScale), previewBezelVisualChrome(landScale))
    assert.ok(previewBezelVisualRing(pipScale) < PREVIEW_BEZEL_RING_PX)
    assert.ok(previewBezelVisualChrome(pipScale) < PREVIEW_BEZEL_CHROME_PX)
    assert.equal(previewBezelVisualRing(0), PREVIEW_BEZEL_RING_PX)
    assert.equal(previewBezelVisualChrome(Number.NaN), PREVIEW_BEZEL_CHROME_PX)
  })
})

describe('inspect layout', () => {
  const host = { width: 1200, height: 800 }
  const dock = 80

  it('uses the host minus pad and dock, not a 0.9 box', () => {
    const box = inspectCanvasBox(host, dock)
    assert.equal(box.width, host.width - PREVIEW_FLOAT_PAD * 2)
    assert.equal(box.height, host.height - dock - PREVIEW_FLOAT_PAD * 2)
    assert.notEqual(box.width, host.width * 0.9)
    assert.notEqual(box.height, (host.height - dock) * 0.9)
  })

  it('reserves a side rail for portrait 390×844', () => {
    const layout = inspectLayout({ width: 390, height: 844 }, host, dock)
    assert.equal(layout.gutter, 'end')
    assert.ok(layout.leftoverW >= PREVIEW_GUTTER_MIN)
    assert.ok(Math.abs(layout.visual.width / layout.visual.height - 390 / 844) < 1e-9)
  })

  it('reserves a bottom rail for landscape 844×390', () => {
    const layout = inspectLayout({ width: 844, height: 390 }, host, dock)
    assert.equal(layout.gutter, 'bottom')
    assert.ok(layout.leftoverH >= PREVIEW_GUTTER_MIN)
    assert.ok(Math.abs(layout.visual.width / layout.visual.height - 844 / 390) < 1e-9)
  })

  it('does not subtract a composer twice when the host is already inset', () => {
    const framed = inspectCanvasBox(host, 0, { composerReserve: 0 })
    const overlay = inspectCanvasBox(host, 0, {
      composerReserve: PREVIEW_COMPOSER_RESERVE,
    })
    assert.equal(framed.height, host.height - PREVIEW_FLOAT_PAD * 2)
    assert.equal(
      overlay.height,
      host.height - PREVIEW_COMPOSER_RESERVE - PREVIEW_FLOAT_PAD * 2,
    )
    assert.ok(overlay.height < framed.height)
  })

  it('does not shrink the inspect canvas for a trial overlay', () => {
    const layout = readFileSync(join(here, 'previewFloat.ts'), 'utf8')
    const float = readFileSync(join(here, '../../components/PreviewFloatWindow.tsx'), 'utf8')
    assert.doesNotMatch(layout, /hintReserve/)
    assert.doesNotMatch(layout, /PREVIEW_TRIAL_HINT_RESERVE/)
    assert.doesNotMatch(layout, /PREVIEW_TRIAL_HINT_SLOT/)
    assert.doesNotMatch(layout, /createPreviewStageLayoutOpts[\s\S]*hintSlot/)
    assert.doesNotMatch(float, /hintReserve/)
    assert.doesNotMatch(float, /PREVIEW_TRIAL_HINT_RESERVE/)
    const plain = inspectCanvasBox(host, 0)
    assert.equal(plain.top, PREVIEW_FLOAT_PAD)
    assert.equal(plain.height, host.height - PREVIEW_FLOAT_PAD * 2)
  })

  it('sizes inspect to the device plus rail, not the leftover canvas', () => {
    const phone = { width: 390, height: 1200 }
    const portrait = inspectLayout({ width: 390, height: 844 }, phone, 0)
    const portraitChrome = previewBezelVisualChrome(portrait.scale)
    const framed = inspectContentBox(portrait, {
      composerReserve: 0,
      bezelChrome: portraitChrome,
    })
    const phoneBox = inspectCanvasBox(phone, 0)
    const portraitInnerW = phoneBox.width - PREVIEW_GUTTER_MIN
    assert.equal(portrait.gutter, 'end')
    assert.ok(
      Math.abs(portrait.scale - portraitInnerW / (390 + PREVIEW_BEZEL_CHROME_PX * 2)) <
        1e-9,
    )
    assert.notEqual(
      portrait.scale,
      Math.max(0.05, (portraitInnerW - PREVIEW_BEZEL_CHROME_PX * 2) / 390),
    )
    assert.notEqual(framed.height, portrait.box.height)
    assert.equal(
      framed.width,
      portrait.visual.width + portraitChrome * 2 + PREVIEW_GUTTER_MIN,
    )
    assert.equal(framed.height, portrait.visual.height + portraitChrome * 2)
    assert.ok(framed.top + framed.height <= phone.height)

    const landscape = inspectLayout({ width: 844, height: 390 }, host, dock)
    const landChrome = previewBezelVisualChrome(landscape.scale)
    const landBox = inspectContentBox(landscape, {
      composerReserve: 0,
      bezelChrome: landChrome,
    })
    const landCanvas = inspectCanvasBox(host, dock)
    const landInnerW = landCanvas.width
    const landInnerH = landCanvas.height - PREVIEW_GUTTER_MIN
    assert.equal(landscape.gutter, 'bottom')
    assert.ok(
      Math.abs(
        landscape.scale -
          Math.min(
            landInnerW / (844 + PREVIEW_BEZEL_CHROME_PX * 2),
            landInnerH / (390 + PREVIEW_BEZEL_CHROME_PX * 2),
          ),
      ) < 1e-9,
    )
    assert.notEqual(
      landscape.scale,
      Math.min(
        Math.max(1, landInnerW - PREVIEW_BEZEL_CHROME_PX * 2) / 844,
        Math.max(1, landInnerH - PREVIEW_BEZEL_CHROME_PX * 2) / 390,
      ),
    )
    assert.notEqual(landBox.height, landscape.box.height)
    assert.equal(
      landBox.height,
      landscape.visual.height + landChrome * 2 + PREVIEW_GUTTER_MIN,
    )
    assert.ok(landBox.top + landBox.height <= host.height - dock)
  })

  it('adds overlay composer only when reserved, never on framed create', () => {
    const layout = inspectLayout({ width: 390, height: 844 }, host, dock)
    const chrome = previewBezelVisualChrome(layout.scale)
    const framed = inspectContentBox(layout, {
      composerReserve: 0,
      bezelChrome: chrome,
    })
    const overlay = inspectContentBox(layout, {
      composerReserve: PREVIEW_COMPOSER_RESERVE,
      bezelChrome: chrome,
    })
    assert.equal(overlay.height, framed.height + PREVIEW_COMPOSER_RESERVE)
    assert.equal(framed.height, layout.visual.height + chrome * 2)
    const implicit = inspectContentBox(layout, { composerReserve: 0 })
    assert.deepEqual(implicit, framed)
    assert.notEqual(implicit.height, layout.visual.height + PREVIEW_BEZEL_CHROME_PX * 2)
  })

  it('latches framed contain-fit host height while the soft keyboard is open', () => {
    const closed = latchCreateUnderlayHostSize({
      measured: { width: 390, height: 720 },
      latchedHeight: null,
      keyboardOpen: false,
      enabled: true,
    })
    assert.equal(closed.latchedHeight, 720)
    assert.equal(closed.host.height, 720)
    assert.equal(closed.translateY, 0)

    const openShorter = latchCreateUnderlayHostSize({
      measured: { width: 390, height: 420 },
      latchedHeight: closed.latchedHeight,
      keyboardOpen: true,
      enabled: true,
    })
    assert.equal(openShorter.host.height, 720)
    assert.equal(openShorter.latchedHeight, 720)
    assert.notEqual(openShorter.host.height, 420)
    assert.equal(openShorter.translateY, 420 - 720)

    const disabled = latchCreateUnderlayHostSize({
      measured: { width: 390, height: 420 },
      latchedHeight: 720,
      keyboardOpen: true,
      enabled: false,
    })
    assert.equal(disabled.host.height, 420)
    assert.equal(disabled.latchedHeight, null)
    assert.equal(disabled.translateY, 0)

    // fillHost underlay (inlineScene) must not latch — taller CSS than the
    // layout box leaves a stale iframe keyboard-inset blank after dismiss.
    assert.equal(
      previewFloatFillsHost({ chromeHost: true, inlineScene: true }),
      true,
    )
    const fillHostOpen = latchCreateUnderlayHostSize({
      measured: { width: 390, height: 420 },
      latchedHeight: 720,
      keyboardOpen: true,
      enabled: false,
    })
    assert.equal(fillHostOpen.host.height, 420)
    assert.equal(fillHostOpen.latchedHeight, null)

    const floatSrc = readFileSync(join(here, '../../components/PreviewFloatWindow.tsx'), 'utf8')
    assert.match(floatSrc, /latchCreateUnderlayHostSize/)
    assert.match(floatSrc, /computePreviewKeyboardTranslateY/)
    assert.match(floatSrc, /sepzok-preview-focus-input/)
    assert.match(floatSrc, /keyboard-open/)
    assert.match(floatSrc, /enabled:\s*Boolean\(createPreview\)\s*&&\s*!fillHost/)
    assert.match(floatSrc, /keyboardTranslateY/)
    assert.match(floatSrc, /translateY\(\$\{keyboardTranslateY\}px\)/)
    assert.match(floatSrc, /MutationObserver/)
    assert.match(floatSrc, /onLayoutShift/)
    assert.doesNotMatch(
      floatSrc,
      /enabled:\s*Boolean\(createPreview\)\s*&&\s*inlineScene/,
    )
  })

  it('centers a create test stage without a side rail', () => {
    const phone = { width: 390, height: 720 }
    const css = { width: 390, height: 844 }
    const stageOpts = createPreviewStageLayoutOpts(PREVIEW_BEZEL_CHROME_PX)
    const stage = inspectLayout(css, phone, 0, stageOpts)
    const rail = inspectLayout(css, phone, 0)
    const chrome = previewBezelVisualChrome(stage.scale)
    const framed = inspectContentBox(stage, {
      composerReserve: 0,
      bezelChrome: chrome,
    })
    const containFit = Math.min(
      stage.box.width / (css.width + PREVIEW_BEZEL_CHROME_PX * 2),
      stage.box.height / (css.height + PREVIEW_BEZEL_CHROME_PX * 2),
    )
    const shrunkFit = containFit * 0.86
    assert.equal(stage.gutter, 'none')
    assert.notEqual(stage.gutter, 'end')
    assert.notEqual(stage.leftoverW, PREVIEW_GUTTER_MIN)
    assert.ok(stage.leftoverW > 0)
    assert.ok(stage.leftoverH > 0)
    assert.ok(Math.abs(stage.scale - containFit) < 1e-9)
    assert.notEqual(stage.scale, shrunkFit)
    assert.ok(stage.scale > rail.scale)
    assert.ok(
      Math.abs(framed.left - (stage.box.left + (stage.box.width - framed.width) / 2)) <
        1e-9,
    )
    assert.ok(
      Math.abs(framed.top - (stage.box.top + (stage.box.height - framed.height) / 2)) <
        1e-9,
    )
    assert.ok(Math.abs(framed.height - stage.box.height) < 1e-6)
    assert.ok(framed.width < stage.box.width)
    assert.equal(stage.box.left, PREVIEW_FLOAT_PAD)
    assert.equal(stage.box.height, phone.height - PREVIEW_FLOAT_PAD * 2)
    const layoutSrc = readFileSync(join(here, 'previewFloat.ts'), 'utf8')
    assert.doesNotMatch(layoutSrc, /CREATE_PREVIEW_STAGE_FIT/)
    assert.doesNotMatch(layoutSrc, /CREATE_PREVIEW_STAGE_PAD/)
    assert.doesNotMatch(layoutSrc, /CREATE_PREVIEW_HINT_SLOT/)
    assert.doesNotMatch(layoutSrc, /PREVIEW_TRIAL_HINT_SLOT/)
    assert.doesNotMatch(
      layoutSrc,
      /createPreviewStageLayoutOpts[\s\S]*?stageFit:/,
    )
    assert.doesNotMatch(
      layoutSrc,
      /createPreviewStageLayoutOpts[\s\S]*?hintSlot:/,
    )
    const landscape = inspectLayout(
      { width: 844, height: 390 },
      phone,
      0,
      stageOpts,
    )
    assert.equal(landscape.gutter, 'none')
    assert.notEqual(landscape.gutter, 'bottom')
  })

  it('hides the trial caption after the named delay', () => {
    assert.equal(PREVIEW_TRIAL_HINT_HIDE_MS, 5000)
    assert.equal(previewTrialHintVisible(0, 0), true)
    assert.equal(previewTrialHintVisible(0, PREVIEW_TRIAL_HINT_HIDE_MS - 1), true)
    assert.equal(previewTrialHintVisible(0, PREVIEW_TRIAL_HINT_HIDE_MS), false)
    assert.equal(previewTrialHintVisible(1000, 7000), false)
  })

  it('keeps trial hint dismiss across remounts for the same app', () => {
    clearPreviewTrialHintDismissals()
    assert.equal(isPreviewTrialHintDismissed('app-a'), false)
    dismissPreviewTrialHint('app-a')
    assert.equal(isPreviewTrialHintDismissed('app-a'), true)
    assert.equal(isPreviewTrialHintDismissed('app-b'), false)
    clearPreviewTrialHintDismissals()
    assert.equal(isPreviewTrialHintDismissed('app-a'), false)
  })

  it('does not shrink the create stage for a trial caption', () => {
    const phone = { width: 390, height: 720 }
    const css = { width: 390, height: 844 }
    const opts = createPreviewStageLayoutOpts(PREVIEW_BEZEL_CHROME_PX)
    assert.equal(opts.hintSlot, undefined)
    const stage = inspectLayout(css, phone, 0, opts)
    const chrome = previewBezelVisualChrome(stage.scale)
    const framed = inspectContentBox(stage, {
      composerReserve: 0,
      bezelChrome: chrome,
    })
    assert.equal(stage.box.height, phone.height - PREVIEW_FLOAT_PAD * 2)
    const slotted = inspectLayout(css, phone, 0, { ...opts, hintSlot: 64 })
    const slottedChrome = previewBezelVisualChrome(slotted.scale)
    const slottedFramed = inspectContentBox(slotted, {
      composerReserve: 0,
      bezelChrome: slottedChrome,
    })
    assert.ok(framed.height > slottedFramed.height)
    const cssSrc = readFileSync(
      join(here, '../../styles/preview-device.css'),
      'utf8',
    )
    assert.match(
      cssSrc,
      /\.preview-float-host\.is-create-stage > \.preview-float-trial-hint\.is-stage-below/,
    )
    assert.doesNotMatch(
      cssSrc,
      /\.preview-float-scene-wrap > \.preview-float-trial-hint\.is-stage-below/,
    )
    assert.doesNotMatch(
      cssSrc,
      /\.preview-float-scene-wrap:has\(>\s*\.preview-float-trial-hint\)/,
    )
  })
})

describe('shouldPortalParkedPreview', () => {
  it('portals only when parked with content and an explicit request', () => {
    assert.equal(
      shouldPortalParkedPreview({
        sessionActive: false,
        empty: false,
        requested: true,
      }),
      true,
    )
    assert.equal(
      shouldPortalParkedPreview({
        sessionActive: true,
        empty: false,
        requested: true,
      }),
      false,
    )
    assert.equal(
      shouldPortalParkedPreview({
        sessionActive: false,
        empty: true,
        requested: true,
      }),
      false,
    )
    assert.equal(
      shouldPortalParkedPreview({
        sessionActive: false,
        empty: false,
        requested: false,
      }),
      false,
    )
  })

  it('treats an open bubble alone as not requested', () => {
    assert.equal(
      shouldPortalParkedPreview({
        sessionActive: false,
        empty: false,
        requested: false,
      }),
      false,
    )
  })
})

describe('overlay preview request', () => {
  afterEach(() => {
    resetOverlayPreviewRequestedForTests()
    resetCreatePreviewPaneForTests()
  })

  it('sets requested inspect when Popal asks to open overlay preview', () => {
    requestPreviewOverlayAttention('app-a', 'inspect')
    assert.equal(isOverlayPreviewRequested('app-a'), true)
    assert.deepEqual(takePreviewOverlayCommand('app-a'), {
      appId: 'app-a',
      attention: 'inspect',
    })
    setOverlayPreviewRequested('app-a', false)
    assert.equal(isOverlayPreviewRequested('app-a'), false)
  })
})

describe('pip origin', () => {
  it('defaults to a corner above the dock and clamps invalid positions', () => {
    const host = { width: 1000, height: 800 }
    const visual = pipVisualSize({ width: 390, height: 844 })
    const origin = defaultPipOrigin(visual, host, 80)
    const overlay = defaultPipOrigin(visual, host, 80, { corner: 'end-start' })
    assert.ok(origin.left >= 16)
    assert.ok(origin.top >= 16)
    assert.ok(origin.top + visual.height <= host.height - 80)
    assert.equal(overlay.top, PREVIEW_FLOAT_PAD)
    assert.ok(overlay.top < origin.top)
    const clamped = clampPreviewFloatOrigin(
      { left: -400, top: 9999, width: visual.width, height: visual.height },
      host,
      80,
    )
    assert.ok(clamped.left >= 16)
    assert.ok(clamped.top < 800)
  })
})

describe('shouldPushPreviewFullscreenBack', () => {
  it('only pushes when the user entered fullscreen from inspect outside create-IM', () => {
    assert.equal(
      shouldPushPreviewFullscreenBack({
        createIm: false,
        fullscreen: true,
        enteredFromInspect: true,
      }),
      true,
    )
    assert.equal(
      shouldPushPreviewFullscreenBack({
        createIm: false,
        fullscreen: true,
        enteredFromInspect: false,
      }),
      false,
    )
    assert.equal(
      shouldPushPreviewFullscreenBack({
        createIm: true,
        fullscreen: true,
        enteredFromInspect: true,
      }),
      false,
    )
    assert.equal(
      shouldPushPreviewFullscreenBack({
        createIm: false,
        fullscreen: false,
        enteredFromInspect: true,
      }),
      false,
    )
  })
})

describe('preview float UI source', () => {
  it('does not keep a device-scene menu in the float window', () => {
    const float = readFileSync(join(here, '../../components/PreviewFloatWindow.tsx'), 'utf8')
    assert.doesNotMatch(float, /PREVIEW_SCENE_IDS/)
    assert.doesNotMatch(float, /studio\.preview\.scene\./)
    assert.doesNotMatch(float, /<select/)
    assert.doesNotMatch(float, /studio\.preview\.pip/)
    assert.doesNotMatch(float, /studio\.preview\.fullscreen/)
    assert.doesNotMatch(float, /studio\.preview\.exitFullscreen/)
    assert.match(float, /\{t\('studio.preview.collapse'\)\}/)
    assert.match(float, /\{t\('studio.preview.openApp'\)\}/)
    assert.match(float, /\{t\('studio.preview.pinHome'\)\}/)
    assert.match(float, /\{t\('studio.preview.packApp'\)\}/)
    assert.match(float, /studio\.preview\.trialHint/)
    assert.doesNotMatch(float, /markPreviewTrialUsed/)
    assert.match(float, /preview-float-trial-hint/)
    assert.match(float, /preview-float-trial-hint-dismiss/)
    assert.match(float, /dismissTrialHint/)
    assert.match(float, /trialHintDismissed/)
    assert.match(float, /STUDIO_PREVIEW_TRIAL_EVENT/)
    assert.match(float, /chrome\.common\.close/)
    assert.match(float, /showHostTrialHint = showTrialCaption && !isFullscreen/)
    assert.match(float, /\(\!createIm \|\| createPreviewVisible\)/)
    const frame = readFileSync(join(here, '../../components/PreviewFrame.tsx'), 'utf8')
    const view = readStudioViewSource()
    assert.match(frame, /createPreviewVisible=\{createPreviewVisible\}/)
    assert.match(view, /createPreviewVisible=\{previewCoversList\}/)
    assert.doesNotMatch(float, /!isFullscreen && !createIm/)
    assert.doesNotMatch(float, /isFullscreen && !createIm \? trialHint/)
    assert.match(
      float,
      /showDeskTrialHint && createIm && !nativeIsolatePreview \? trialHint/,
    )
    assert.match(float, /showDeskTrialHint && !createIm \? trialHint/)
    assert.match(float, /PREVIEW_TRIAL_HINT_HIDE_MS/)
    assert.match(float, /createStageLive \|\| attention !== 'collapsed'/)
    assert.match(float, /createStageLive = createIm && createPreviewVisible/)
    assert.match(float, /if \(empty && !createStageLive\)/)
    assert.match(float, /data-trial-shown=\{trialCaptionSeen \? '1' : undefined\}/)
    assert.match(float, /attention !== 'inspect'/)
    assert.match(float, /createPreviewStageLayoutOpts/)
    assert.match(float, /is-stage-below/)
    assert.match(float, /createIm \? ' is-create-stage'/)
    assert.match(float, /onTrialHintChange/)
    assert.match(float, /if \(!createIm\) \{\s*setStageTrialHintOpen\(true\)/)
    assert.match(float, /if \(!showHostTrialHint \|\| trialHintDismissedRef\.current\) return/)
    assert.doesNotMatch(float, /if \(!createIm \|\| !showHostTrialHint\) \{\s*setStageTrialHintOpen\(true\)/)
    assert.doesNotMatch(
      float,
      /className="preview-float-screen"[\s\S]{0,900}showDeskTrialHint && createIm && !nativeIsolatePreview \? trialHint/,
    )
    assert.match(
      float,
      /className=\{floatClass\}[\s\S]*?<\/div>\s*(?:\{\/\*[\s\S]*?\*\/\}\s*)?\{showDeskTrialHint && createIm && !nativeIsolatePreview \? trialHint : null\}/,
    )
    assert.match(
      float,
      /hidden=\{attention === 'collapsed' && !createIm\}[\s\S]*\{showDeskTrialHint && !createIm \? trialHint : null\}/,
    )
    assert.doesNotMatch(
      float,
      /\{showDeskTrialHint && !createIm \? trialHint : null\}[\s\S]*className=\{floatClass\}/,
    )
    assert.doesNotMatch(float, /PreviewPipIcon/)
    assert.doesNotMatch(float, /PreviewCollapseIcon/)
    assert.doesNotMatch(float, /PreviewFullscreenIcon/)
    assert.match(float, /pipChromeSize/)
    assert.match(float, /inspectContentBox/)
    assert.doesNotMatch(float, /inspect\.box\.height \+ inspectComposer/)
    assert.match(float, /empty/)
    assert.match(float, /if \(createPreview\) return 'inspect'/)
    assert.match(float, /if \(overlayPreview\) return 'inspect'/)
    assert.match(float, /!overlayPreview/)
    assert.match(float, /setOverlayPreviewRequested\(appId, false\)/)
    assert.doesNotMatch(float, /overlayPreview \? null : \(/)
    assert.doesNotMatch(
      float,
      /if \(overlayPreview && !overlayPreviewRef\.current && !empty\) \{\s*setAttentionMode\('pip'\)/,
    )
    assert.match(float, /createPortal/)
    assert.match(float, /getCreatePreviewPane/)
    assert.match(float, /subscribeCreatePreviewPane/)
    assert.match(float, /createPane \? createPortal\(hostNode, createPane\)/)
    assert.doesNotMatch(float, /studio\.nav\.back/)
    assert.match(float, />\s*\{t\('studio.preview.collapse'\)\}\s*</)
    assert.match(float, />\s*\{t\('studio.rail.capture'\)\}\s*</)
    assert.match(float, />\s*\{t\('studio.preview.openApp'\)\}\s*</)
    assert.match(float, /createIm\s*\?\s*null/)
    const sheet = readFileSync(
      join(here, '../../views/studio/StudioCreateSheet.tsx'),
      'utf8',
    )
    assert.doesNotMatch(sheet, /previewCommands/)
    assert.doesNotMatch(view, /data-testid="create-preview-commands"/)
    assert.doesNotMatch(view, /data-testid="create-preview-open-app"/)
    assert.doesNotMatch(view, /data-testid="create-preview-pin-home"/)
    assert.doesNotMatch(view, /data-testid="create-preview-collapse"/)
    assert.match(view, /studioAgentPreviewCapture\(\)/)
    assert.match(view, /canStartStudioCapture/)
    assert.doesNotMatch(
      view,
      /busy \|\| captureBusy \|\| awaitingUser \|\| captureImage/,
    )
    assert.match(float, /disabled=\{empty\}/)
    assert.match(float, /className="preview-float-collapsed"[\s\S]+goInspect\(\)/)
    assert.doesNotMatch(float, /studio.createIm.process/)
    assert.doesNotMatch(float, /createPreview\?\.onProcess/)
    assert.doesNotMatch(float, /<img/)
    const css = readFileSync(join(here, '../../styles/preview-device.css'), 'utf8')
    assert.match(css, /\.preview-float-trial-hint \{/)
    assert.doesNotMatch(css, /writing-mode:\s*vertical-rl/)
    assert.match(css, /\.preview-float-trial-hint \{[\s\S]*position:\s*absolute/)
    assert.match(css, /\.preview-float-trial-hint \{[\s\S]*?pointer-events:\s*none/)
    assert.match(css, /preview-float-trial-hint-dismiss/)
    assert.doesNotMatch(
      css,
      /\.preview-float-scene-wrap:has\(>\s*\.preview-float-trial-hint\)\s*>\s*\.preview-float-screen/,
    )
    assert.doesNotMatch(
      css,
      /\.preview-float-scene-wrap:has\(>\s*\.preview-float-trial-hint\)\s*>\s*\.preview-float-screen\s*\*/,
    )
    assert.match(
      css,
      /\.preview-float-trial-hint \{[^}]*pointer-events:\s*none/,
    )
    assert.doesNotMatch(
      css,
      /\.preview-float-trial-hint \{[^}]*pointer-events:\s*auto/,
    )
    assert.match(
      css,
      /\.preview-float-trial-hint-dismiss \{[^}]*pointer-events:\s*auto/,
    )
    assert.match(float, /dismissPreviewTrialHint/)
    assert.match(float, /isPreviewTrialHintDismissed/)
    assert.match(float, /onPointerDown/)
    assert.match(float, /stopPropagation/)
    assert.doesNotMatch(
      css,
      /\.preview-float\.is-full > \.preview-float-trial-hint \{[\s\S]*position:\s*relative/,
    )
    assert.match(css, /\.preview-float-trial-hint \{[\s\S]*font-weight:\s*600/)
    assert.match(
      css,
      /\.preview-float-host\.is-create-stage > \.preview-float-trial-hint\.is-stage-below \{/,
    )
    const stageHint = css.match(
      /\.preview-float-host\.is-create-stage > \.preview-float-trial-hint\.is-stage-below \{[^}]+\}/,
    )
    assert.ok(stageHint)
    assert.match(stageHint[0], /top:\s*auto/)
    assert.match(stageHint[0], /bottom:\s*12px/)
    assert.match(stageHint[0], /z-index:\s*40/)
    assert.doesNotMatch(
      css,
      /\.preview-float-scene-wrap > \.preview-float-trial-hint\.is-stage-below/,
    )
    assert.match(css, /\.preview-float-host\.is-create-stage \{/)
    assert.match(css, /\.preview-float-collapsed \{[\s\S]*top:\s*16px/)
    assert.match(css, /\.preview-float\.is-pip \{[\s\S]*overflow:\s*visible/)
    assert.match(css, /\.preview-float\.is-pip \.preview-float-stage \{[\s\S]*overflow:\s*visible/)
    assert.match(
      css,
      /\.preview-float-scene-wrap\.is-bezel-host \{[\s\S]*background:\s*transparent/,
    )
    assert.match(
      css,
      /\.preview-float-scene-wrap\.is-bezel-host \{[\s\S]*border-radius:\s*var\(--preview-bezel-visual-radius\)/,
    )
    const wrapRule = css.match(
      /\.preview-float-scene-wrap\.is-bezel-host \{[^}]+\}/,
    )
    assert.ok(wrapRule)
    assert.match(wrapRule[0], /overflow:\s*visible/)
    assert.doesNotMatch(wrapRule[0], /border-radius:\s*28px/)
    assert.doesNotMatch(wrapRule[0], /0 0 0/)
    assert.match(
      css,
      /\.preview-device-chassis \{[\s\S]*var\(--preview-bezel-visual-ring/,
    )
    assert.match(css, /\.preview-device-chassis::before \{/)
    assert.match(css, /--preview-bezel-spec-hi:\s*rgba\(255, 255, 255, 0\.14\)/)
    assert.match(css, /--preview-bezel-spec-lo:/)
    assert.match(css, /--preview-bezel-shade:/)
    assert.match(css, /--preview-glass-hi:\s*rgba\(255, 255, 255, 0\.16\)/)
    assert.match(css, /--preview-glass-well:\s*rgba\(0, 0, 0, 0\.42\)/)
    assert.match(
      css,
      /\.preview-device\.is-bezel \.preview-device-stage \{[\s\S]*inset 0 0 0 1\.5px var\(--preview-glass-well\)/,
    )
    assert.match(
      css,
      /\.preview-float-scene-wrap\.is-bezel-host > \.preview-float-screen \{[\s\S]*inset 0 0 0 1\.5px var\(--preview-glass-well\)/,
    )
    assert.match(css, /\.preview-device-island \{[\s\S]*width:\s*126px/)
    assert.match(css, /\.preview-device-island \{[\s\S]*top:\s*10px/)
    assert.match(css, /\.preview-device-island \{[\s\S]*height:\s*37px/)
    assert.match(css, /\.preview-device-island-lens \{/)
    assert.match(css, /\.preview-device-btn\.is-silent \{/)
    assert.match(css, /\.preview-device-btn\.is-vol-up \{/)
    assert.match(css, /\.preview-device-btn\.is-vol-down \{/)
    assert.match(css, /\.preview-device-btn\.is-power \{/)
    assert.match(
      css,
      /\.preview-device-btn\.is-silent \{[\s\S]*left:\s*-14px[\s\S]*width:\s*4px/,
    )
    assert.match(
      css,
      /\.preview-device-btn\.is-power \{[\s\S]*right:\s*-14px[\s\S]*width:\s*4px/,
    )
    assert.match(
      css,
      /\.preview-device-btn \{[\s\S]*linear-gradient\(180deg,\s*#5a5a62/,
    )
    assert.match(
      css,
      /\.preview-float-scene-wrap\.is-bezel-host \.preview-device-btn\.is-vol-up \{[\s\S]*-14px \* var\(--preview-device-scale/,
    )
    assert.doesNotMatch(css, /\.preview-device-btn\.is-silent \{[\s\S]*left:\s*-13px/)
    assert.doesNotMatch(css, /\.preview-device-btn \{[\s\S]*var\(--preview-bezel-metal-mid\)/)
    assert.doesNotMatch(css, /\.preview-device-notch \{/)
    assert.doesNotMatch(css, /width:\s*92px;[\s\S]{0,80}height:\s*22px/)
    assert.match(
      css,
      /\.preview-float\.is-inspect \.preview-float-scene-wrap\.is-bezel-host \{[\s\S]*overflow:\s*visible/,
    )
    assert.doesNotMatch(
      css,
      /\.preview-float\.is-inspect \.preview-float-scene-wrap \{[\s\S]*overflow:\s*visible/,
    )
    assert.match(css, /\.preview-device\.is-bezel \{[\s\S]*border-radius:\s*47px/)
    assert.match(css, /\.preview-float-scene-native \{[\s\S]*transform:\s*none/)
    assert.match(
      css,
      /\.preview-float-scene-wrap\.is-bezel-host \.preview-device\.is-bezel[\s\S]*?box-shadow:\s*none/,
    )
    assert.match(float, /is-bezel-host/)
    assert.match(float, /previewBezelVisualRadius\(stageScale\)/)
    assert.match(float, /previewBezelVisualRing\(stageScale\)/)
    assert.match(float, /previewBezelVisualChrome\(/)
    assert.match(float, /previewChromeSize\(stageVisual, framedBezel\)/)
    assert.match(float, /--preview-bezel-visual-radius/)
    assert.match(float, /--preview-bezel-visual-ring/)
    assert.match(float, /--preview-device-scale/)
    assert.doesNotMatch(float, /--preview-bezel-inset/)
    assert.match(float, /framedBezel > 0 \? stageVisual\.width/)
    assert.match(float, /PreviewDeviceChrome/)
    assert.match(float, /framedBezel > 0 && !nativeIsolatePreview/)
    assert.doesNotMatch(float, /island=\{!nativeIsolatePreview\}/)
    assert.doesNotMatch(float, /data-preview-wide/)
    assert.match(float, /preview-float-screen/)
    assert.match(float, /is-origin-motion/)
    assert.match(
      css,
      /\.preview-float\.is-origin-motion:not\(\.is-create-stage\) \.preview-float-screen \{[\s\S]*visibility:\s*hidden/,
    )
    assert.match(float, /framedBezel > 0 \? previewChromeSize/)
    assert.doesNotMatch(float, /padding:\s*inspectBezel/)
    assert.doesNotMatch(float, /attention === 'pip'\s*\? pipOuter/)
    assert.match(css, /\.preview-float \{[\s\S]*pointer-events:\s*none/)
    assert.match(css, /\.preview-float\.is-pip \{[\s\S]*pointer-events:\s*auto/)
    assert.match(css, /\.preview-float\.is-full \{[\s\S]*pointer-events:\s*auto/)
    assert.match(css, /\.preview-float\.is-full \{[\s\S]*background:\s*var\(--color-bg\)/)
    const inspectRule = css.match(/\.preview-float\.is-inspect \{[^}]+\}/)
    assert.ok(inspectRule)
    assert.doesNotMatch(inspectRule[0], /--color-bg-elevated/)
    assert.doesNotMatch(inspectRule[0], /pointer-events:\s*auto/)
    assert.match(css, /\.preview-float-stage,\s*\.preview-float-rail-slot \{\s*pointer-events:\s*auto/)
    const railBtn = css.match(/\.preview-float-rail-btn\.btn \{[^}]+\}/)
    assert.ok(railBtn)
    assert.match(railBtn[0], /background:\s*var\(--preview-bezel-body\)/)
    assert.match(railBtn[0], /color:\s*var\(--preview-bezel-face\)/)
    assert.match(railBtn[0], /border-color:\s*var\(--preview-bezel-ring\)/)
    assert.match(railBtn[0], /box-shadow:\s*var\(--preview-float-elev\)/)
    assert.match(railBtn[0], /width:\s*100%/)
    assert.match(railBtn[0], /height:\s*44px/)
    assert.doesNotMatch(railBtn[0], /transparent/)
    assert.doesNotMatch(railBtn[0], /--color-bg-panel/)
    assert.match(css, /--preview-bezel-body:\s*#141416/)
    assert.match(css, /--preview-bezel-ring:\s*#2c2c30/)
    assert.match(css, /--preview-bezel-press:\s*#0e0e10/)
    assert.match(css, /--preview-bezel-metal-hi:\s*#3a3a40/)
    assert.match(css, /--preview-bezel-metal-mid:\s*#1c1c1f/)
    assert.doesNotMatch(css, /--preview-bezel-metal-hi:\s*#c4c4cc/)
    assert.doesNotMatch(css, /#c4c4cc/)
    assert.match(
      css,
      /--preview-device-elev:\s*0 10px 24px rgba\(15, 18, 24, 0\.1\)/,
    )
    assert.match(css, /--preview-float-elev:\s*0 8px 16px rgba\(20, 22, 28, 0\.14\)/)
    assert.match(
      css,
      /\.preview-float-host\.is-create-stage \{[\s\S]*--preview-device-elev:[\s\S]*0 40px 72px/,
    )
    assert.match(
      css,
      /\.preview-float-host\.is-create-stage \{[\s\S]*0 48px 80px/,
    )
    assert.match(
      css,
      /\.preview-float-host\.is-create-stage \{[\s\S]*ellipse 58% 46%/,
    )
    assert.match(
      css,
      /\.preview-device,\s*\.preview-float-host \{[\s\S]*--preview-bezel-body:/,
    )
    assert.match(
      css,
      /\.preview-float-rail-btn\.btn:active:not\(:disabled\) \{[\s\S]*var\(--preview-bezel-press\)/,
    )
    assert.match(
      css,
      /\.preview-device\.is-bezel \{[\s\S]*box-shadow:[\s\S]*var\(--preview-device-elev\)/,
    )
    assert.match(
      css,
      /\.preview-float-scene-wrap\.is-bezel-host \{[\s\S]*var\(--preview-device-elev\)/,
    )
    assert.match(
      css,
      /\.preview-float-rail-btn\.btn \{[\s\S]*var\(--preview-float-elev\)/,
    )
    const rail = css.match(/(?<![-\w])\.preview-float-rail \{[^}]+\}/)
    assert.ok(rail)
    assert.match(rail[0], /padding:\s*4px/)
    assert.doesNotMatch(css, /0 18px 40px/)
    assert.doesNotMatch(css, /0 \d+px 3\d+px/)
    assert.match(
      css,
      /\.preview-float-rail-btn\.btn:hover:not\(:disabled\) \{[\s\S]*background:\s*var\(--preview-bezel-ring\)/,
    )
    assert.match(css, /\.preview-float-rail-btn\.btn:focus-visible \{/)
    assert.match(css, /\.preview-float-rail-btn\.btn:active:not\(:disabled\) \{/)
    assert.match(css, /\.preview-float-rail-btn\.btn:disabled,/)
    assert.match(
      css,
      /\.preview-float\.is-gutter-end \.preview-float-rail-slot \{[\s\S]*flex-direction:\s*column/,
    )
    assert.match(
      css,
      /\.preview-float\.is-gutter-bottom \.preview-float-rail \{[\s\S]*flex-direction:\s*row/,
    )
    assert.match(
      css,
      /\.preview-float\.is-gutter-bottom \.preview-float-rail-btn\.btn \{[\s\S]*flex:\s*1 1 0/,
    )
    const railSlot = css.match(/\.preview-float-rail-slot \{[^}]+\}/)
    assert.ok(railSlot)
    assert.doesNotMatch(railSlot[0], /background:/)
    assert.doesNotMatch(float, /preview-float-rail-btn[\s\S]{0,80}variant="ghost"/)
    assert.doesNotMatch(float, /variant="ghost"[\s\S]{0,80}preview-float-rail-btn/)
    const pipStage = css.match(
      /\.preview-float\.is-pip \.preview-float-stage \{[^}]+\}/,
    )
    assert.ok(pipStage)
    assert.match(pipStage[0], /overflow:\s*visible/)
    assert.doesNotMatch(pipStage[0], /overflow:\s*hidden/)
  })

  it('keeps phone shell and embedded page in one stacking unit below dialogs', () => {
    const css = readFileSync(join(here, '../../styles/preview-device.css'), 'utf8')
    const studio = readStudioCss()
    const shell = readStyleBundle(join(here, '../../styles/shell-nav.css'))
    const float = readFileSync(join(here, '../../components/PreviewFloatWindow.tsx'), 'utf8')
    const view = readStudioViewSource()
    const wrapRule = css.match(
      /(?<![-\w])\.preview-float-scene-wrap \{\s*position:\s*relative;\s*z-index:\s*1;\s*isolation:\s*isolate;[^}]+\}/,
    )
    const deviceRule = css.match(/(?<![-\w])\.preview-device \{[^}]+\}/)
    const stageRule = css.match(/(?<![-\w])\.preview-device-stage \{[^}]+\}/)
    const sceneRule = css.match(/(?<![-\w])\.preview-float-scene \{[^}]+\}/)
    const modalRule = shell.match(/\.modal-backdrop \{[^}]+\}/)
    assert.ok(wrapRule)
    assert.ok(deviceRule)
    assert.ok(stageRule)
    assert.ok(sceneRule)
    assert.ok(modalRule)
    assert.match(deviceRule[0], /z-index:\s*1/)
    assert.match(stageRule[0], /z-index:\s*2/)
    assert.match(sceneRule[0], /z-index:\s*2/)
    assert.match(css, /\.preview-float-host \{[\s\S]*z-index:\s*5/)
    assert.match(css, /(?<![-\w])\.preview-float \{[\s\S]*z-index:\s*5/)
    assert.match(modalRule[0], /z-index:\s*var\(--z-modal\)/)
    assert.match(studio, /\.studio-dock \{[\s\S]*?z-index:\s*43/)
    assert.doesNotMatch(css, /\.preview-float-host \{[\s\S]*z-index:\s*[6-9]/)
    assert.doesNotMatch(css, /(?<![-\w])\.preview-float \{[\s\S]*z-index:\s*[6-9]/)
    assert.doesNotMatch(studio, /\.studio-dock \{[^}]*z-index:\s*[12];/)
    assert.doesNotMatch(studio, /(?:^|\n)\.studio-create-sheet \{[^}]*z-index:\s*2;/)
    assert.doesNotMatch(
      css,
      /\.preview-float-scene-wrap\.is-bezel-host\.is-native-slot \{[\s\S]*box-shadow:\s*none/,
    )
    assert.match(css, /\.preview-float-scene-wrap\.is-bezel-host > \.preview-float-screen \{/)
    assert.match(css, /inset:\s*0/)
    assert.match(
      css,
      /\.preview-float-scene-wrap\.is-bezel-host > \.preview-device-island \{[\s\S]*10px \* var\(--preview-device-scale/,
    )
    assert.match(
      css,
      /\.preview-float-scene-wrap\.is-bezel-host \.preview-device\.is-plain \{[\s\S]*border-radius:\s*47px/,
    )
    assert.doesNotMatch(css, /data-preview-wide/)
    assert.doesNotMatch(
      css,
      /\.preview-float-scene-wrap\.is-bezel-host > \.preview-float-screen \{[\s\S]*preview-bezel-inset/,
    )
    assert.doesNotMatch(css, /\.preview-float-screen \{[^}]*contain:\s*paint/)
    assert.doesNotMatch(css, /\.preview-float-screen \{[^}]*isolation:\s*isolate/)
    assert.doesNotMatch(css, /\.studio-create-pager\.is-moving/)
    assert.match(float, /is-native-slot/)
    assert.match(float, /preview-float-screen/)
    assert.match(view, /visible=\{sessionActive \|\| overlayPreview\}/)
    assert.match(view, /occludedByHost=/)
    assert.match(view, /Boolean\(captureImage\)/)
    assert.match(view, /occludeNativePreview: false/)
    assert.doesNotMatch(view, /hostDialogCoversPreview/)
    assert.doesNotMatch(view, /nativeCoveredByHostDialog/)
    assert.doesNotMatch(view, /conversationDialogCoversPreview/)

    const frame = readFileSync(join(here, '../../components/PreviewFrame.tsx'), 'utf8')
    const backdrop = readFileSync(
      join(here, '../../components/HostModalBackdrop.tsx'),
      'utf8',
    )
    assert.match(frame, /if \(hideNativePreview\) \{[\s\S]*?studioAgentPreviewHide\(\)/)
    assert.match(frame, /overlayOccludesNativePreview/)
    assert.match(frame, /if \(hideNativePreview \|\| !rainVariant/)
    assert.match(frame, /isCreatePagerMoving\(\)/)
    assert.match(frame, /subscribeCreatePagerMoving/)
    assert.match(frame, /phase === 'hide'/)
    assert.doesNotMatch(frame, /nativeCoveredByHostDialog/)
    assert.match(float, /occludeNativePreview: false/)
    assert.match(backdrop, /createPortal/)
    assert.match(backdrop, /document\.body/)
    assert.match(backdrop, /pushOverlayBack/)
    assert.match(backdrop, /className="modal-backdrop"/)
    assert.doesNotMatch(backdrop, /occludeNativePreview:\s*false/)
    const srcRoot = join(here, '../..')
    const walkTsx = (dir: string): string[] => {
      const out: string[] = []
      for (const ent of readdirSync(dir, { withFileTypes: true })) {
        if (ent.name === 'node_modules' || ent.name.startsWith('.')) continue
        const p = join(dir, ent.name)
        if (ent.isDirectory()) out.push(...walkTsx(p))
        else if (ent.name.endsWith('.tsx')) out.push(p)
      }
      return out
    }
    const backdropPath = join(here, '../../components/HostModalBackdrop.tsx')
    for (const rel of [
      'Modal.tsx',
      'PortPicker.tsx',
      'ShareReceiverPicker.tsx',
      'AppReportModal.tsx',
      'UserFeedbackModal.tsx',
      'StudioOfficialRepairModal.tsx',
    ]) {
      assert.match(
        readFileSync(join(here, '../../components', rel), 'utf8'),
        /HostModalBackdrop/,
      )
    }
    for (const file of walkTsx(srcRoot)) {
      if (file === backdropPath) continue
      const src = readFileSync(file, 'utf8')
      assert.doesNotMatch(
        src,
        /className="modal-backdrop"/,
        `${file} must use HostModalBackdrop instead of painting modal-backdrop`,
      )
    }
  })
})

describe('create preview pane stack', () => {
  afterEach(() => {
    resetCreatePreviewPaneForTests()
  })

  it('keeps the preview face pane when the process stage unregisters', () => {
    const processPane = { id: 'process' } as unknown as HTMLElement
    const previewPane = { id: 'preview' } as unknown as HTMLElement
    registerCreatePreviewPane(processPane)
    registerCreatePreviewPane(previewPane)
    assert.equal(getCreatePreviewPane(), previewPane)
    unregisterCreatePreviewPane(processPane)
    assert.equal(getCreatePreviewPane(), previewPane)
  })

  it('null register is a no-op and does not wipe the stack', () => {
    const previewPane = { id: 'preview' } as unknown as HTMLElement
    registerCreatePreviewPane(previewPane)
    registerCreatePreviewPane(null)
    assert.equal(getCreatePreviewPane(), previewPane)
  })

  it('CreateWorkStage cleanup unregisters by element, not null', () => {
    const pager = readFileSync(
      join(here, '../../views/studio/CreateSurfacePager.tsx'),
      'utf8',
    )
    assert.match(pager, /unregisterCreatePreviewPane\(el\)/)
    assert.doesNotMatch(pager, /registerCreatePreviewPane\(null\)/)
  })
})
