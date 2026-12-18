import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readNativePreviewSlot } from './nativePreviewSlot.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('readNativePreviewSlot', () => {
  it('returns CSS px and never multiplies devicePixelRatio', () => {
    const slot = readNativePreviewSlot(
      {
        getBoundingClientRect: () => ({ left: 25, top: 92, width: 293, height: 634 }),
        offsetWidth: 390,
        offsetHeight: 844,
      },
      { width: 412, height: 915 },
    )
    assert.deepEqual(slot, {
      left: 25,
      top: 92,
      width: 293,
      height: 634,
      cssWidth: 390,
      cssHeight: 844,
      viewportWidth: 412,
      viewportHeight: 915,
    })
    assert.notEqual(slot?.width, Math.round(293 * 2.625))
  })

  it('returns null when the visual box is under 2px', () => {
    assert.equal(
      readNativePreviewSlot(
        {
          getBoundingClientRect: () => ({ left: 0, top: 0, width: 1.5, height: 634 }),
          offsetWidth: 390,
          offsetHeight: 844,
        },
        { width: 412, height: 915 },
      ),
      null,
    )
  })

  it('returns null when the host viewport is missing', () => {
    assert.equal(
      readNativePreviewSlot(
        {
          getBoundingClientRect: () => ({ left: 25, top: 92, width: 293, height: 634 }),
          offsetWidth: 390,
          offsetHeight: 844,
        },
        { width: 0, height: 915 },
      ),
      null,
    )
  })
})

describe('native preview slot callers', () => {
  it('PreviewFrame hides a tiny slot and does not multiply dpr', () => {
    const src = readFileSync(join(here, '../../components/PreviewFrame.tsx'), 'utf8')
    assert.match(src, /readNativePreviewSlot/)
    assert.match(src, /studioAgentPreviewHide/)
    assert.match(src, /bezel:\s*chromeHost/)
    assert.match(src, /onOriginMotionTick/)
    assert.match(src, /phase === 'hide'/)
    assert.match(src, /originMotionFrozenRef/)
    assert.match(src, /if \(originMotionFrozenRef\.current \|\| isCreatePagerMoving\(\)\)/)
    assert.match(src, /subscribeCreatePagerMoving/)
    assert.match(src, /createPreviewSlotInPager/)
    assert.match(src, /studioAgentPreviewHide\(\)/)
    assert.doesNotMatch(src, /onOriginMotionTick=\{\(\) => sendNativeSlotRef/)
    assert.doesNotMatch(src, /bezel:\s*false/)
    assert.match(
      src,
      /const css = previewFloatSceneCss\(\{\s*fillHost,\s*landscape,\s*host: \{ width: slot\.width, height: slot\.height \}/,
    )
    assert.match(src, /cssHeight: css\.height/)
    assert.match(src, /cssWidth: css\.width/)
    assert.match(src, /trialHint: trialHintRef\.current \?\? ''/)
    assert.match(src, /trialHintDismiss: trialHintDismissRef\.current \?\? ''/)
    assert.match(src, /onTrialHintChange/)
    assert.match(src, /studioAgentPreviewRain/)
    assert.match(src, /STUDIO_PREVIEW_RAIN_EVENT/)
    assert.match(src, /rainVariant, rainSource, rainActive, rainPersist/)
    assert.doesNotMatch(src, /nativeRain,\s*\n\s*nativeRain\?/)
    assert.match(src, /nativeIsolatePreview/)
    assert.doesNotMatch(src, /nativeCoveredByHostDialog/)
    assert.match(src, /occludedByHost/)
    assert.match(src, /hideNativePreview/)
    assert.match(src, /overlayOccludesNativePreview/)
    assert.match(src, /subscribeOverlayBack/)
    assert.match(src, /if \(hideNativePreview\) \{[\s\S]*?studioAgentPreviewHide\(\)/)
    assert.doesNotMatch(src, /devicePixelRatio/)
    assert.doesNotMatch(src, /box\.\w+ \* dpr/)
    assert.doesNotMatch(src, /srcDoc/)
    assert.doesNotMatch(src, /srcdoc/)
  })

  it('studioAgentPreviewShow forwards cssWidth and viewportWidth', () => {
    const src = readFileSync(join(here, '../studioAgentNative.ts'), 'utf8')
    assert.match(src, /cssWidth/)
    assert.match(src, /viewportWidth/)
    assert.match(src, /bezel: Boolean\(rect\.bezel\)/)
    assert.match(src, /trialHint: rect\.trialHint \?\? ''/)
    assert.match(src, /trialHintDismiss: rect\.trialHintDismiss \?\? ''/)
    assert.match(src, /STUDIO_PREVIEW_TRIAL_EVENT/)
    assert.match(src, /previewRain/)
    assert.match(src, /previewCapture/)
    assert.match(src, /studioAgentPreviewCapture/)
    assert.doesNotMatch(src, /previewRain[\s\S]{0,200}files:/)
  })

  it('native overlay uses chrome CSS mapping and loads a document once', () => {
    const studio = join(
      here,
      '../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio',
    )
    const preview = readFileSync(join(studio, 'StudioLivePreview.kt'), 'utf8')
    const capture = readFileSync(join(studio, 'StudioLivePreviewCapture.kt'), 'utf8')
    const bridges = readFileSync(join(studio, 'StudioPreviewBridges.kt'), 'utf8')
    const src = [preview, capture, bridges].join('\n')
    assert.match(src, /useWideViewPort = true/)
    assert.match(src, /documentLoadAction/)
    assert.match(src, /child\.post/)
    assert.match(src, /child\.width <= 0/)
    assert.match(src, /StudioLivePreviewFrame\.PATH/)
    assert.match(src, /clipToOutline/)
    assert.match(src, /chrome\.elevation \+ 1f/)
    assert.doesNotMatch(src, /chrome\.elevation \+ 8f/)
    assert.match(src, /previewRain/)
    assert.match(src, /SepzokPreviewRain/)
    assert.match(src, /SepzokPreviewTrial/)
    assert.match(src, /notifyTrialHintDismissed/)
    assert.match(src, /trialHintSuppressed/)
    assert.match(src, /sepzok-preview-trial/)
    assert.match(src, /trialHintDismiss/)
    assert.match(src, /onPageFinished/)
    assert.match(src, /fun applyTrial/)
    assert.match(src, /__sepzokTrialHint/)
    assert.match(preview, /fun capture\(\)[\s\S]*?val frame = overlay/)
    assert.match(preview, /captureOverlayJpeg\(activity, frame\)/)
    assert.match(capture, /import android\.view\.PixelCopy/)
    assert.doesNotMatch(src, /import android\.graphics\.PixelCopy/)
    assert.match(capture, /PixelCopy\.request/)
    assert.doesNotMatch(src, /displayMetrics\.density/)
    assert.doesNotMatch(src, /loadUrl\("https:\/\/\$ASSET_DOMAIN\/live\/\$entry"\)/)
    assert.match(src, /StudioSandboxStorage\.wrapIfHtml/)
    assert.match(src, /bindPreviewOverlayChrome/)
    assert.match(src, /mediaPlaybackRequiresUserGesture = false/)
    assert.match(src, /viewportWidth/)
    const chrome = readFileSync(
      join(
        here,
        '../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/MainActivity.kt',
      ),
      'utf8',
    )
    assert.match(chrome, /fun bindPreviewOverlayChrome/)
    assert.match(chrome, /hostWebChromeClient/)
    assert.match(chrome, /onPermissionRequest/)
  })

  it('overlay frame document nests /live/ iframe and not chrome srcdoc', () => {
    const src = readFileSync(
      join(
        here,
        '../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioLivePreviewFrame.kt',
      ),
      'utf8',
    )
    assert.match(src, /\/live\//)
    assert.match(src, /class="phone"/)
    assert.match(src, /class="chassis"/)
    assert.match(src, /BEZEL_CHROME_PX = 16/)
    assert.match(src, /BEZEL_RING_PX = 10/)
    assert.match(src, /border-radius:\$radius/)
    assert.match(src, /BEZEL_RADIUS_PX = 47/)
    assert.match(src, /class="island"/)
    assert.match(src, /island-lens/)
    assert.match(src, /width:126px;height:37px/)
    assert.match(src, /class="btns"/)
    assert.match(src, /btn is-silent/)
    assert.match(src, /btn is-vol-up/)
    assert.match(src, /btn is-vol-down/)
    assert.match(src, /btn is-power/)
    assert.match(src, /left:-14px;width:4px/)
    assert.match(src, /inset:\$\{chassisInset\}px/)
    assert.match(src, /BEZEL_RADIUS_PX \+ BEZEL_RING_PX/)
    assert.doesNotMatch(src, /is-wide/)
    assert.match(src, /inset 0 0 0 0.5px rgba\(255,255,255,0.16\)/)
    assert.match(src, /inset 0 0 0 1.5px rgba\(0,0,0,0.42\)/)
    assert.doesNotMatch(src, /0 0 0 10px #2c2c2e/)
    assert.doesNotMatch(src, /0 10px 22px rgba\(20,22,28,0.18\)/)
    assert.doesNotMatch(src, /0 18px 40px/)
    assert.doesNotMatch(src, /class="notch"/)
    assert.doesNotMatch(src, /BEZEL_RADIUS_PX = 28/)
    assert.doesNotMatch(src, /left:-13px;width:3px/)
    assert.match(src, /focus-input/)
    assert.match(src, /sepzok-preview/)
    assert.match(src, /interactive-widget=overlays-content/)
    assert.match(src, /html,body\{margin:0;width:\$\{boxW\}px;height:\$\{boxH\}px;overflow:hidden/)
    // The frame document must not embed the host chrome srcdoc. The only
    // `pocket-preview` tokens allowed are the safe-inset vars that runtime.ts
    // also sets on the web path (the native /live/ page has no runner inject).
    assert.doesNotMatch(
      src.replace(/--pocket-preview-safe-[tb]/g, ''),
      /pocket-preview/,
    )
    assert.doesNotMatch(src, /html,body\{margin:0;width:100%;height:100%/)
    const layout = readFileSync(
      join(
        here,
        '../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioLivePreviewLayout.kt',
      ),
      'utf8',
    )
    assert.match(layout, /fun verticalScale/)
    assert.match(layout, /val scaleY = verticalScale\(sx, sy\)/)
    assert.match(layout, /visualHeight \* scaleY/)
    assert.match(src, /\.device\{[\s\S]*?z-index:1/)
    assert.match(src, /\.stage\{[^}]*z-index:2/)
    assert.doesNotMatch(src, /\.stage\{[^}]*z-index:1/)
    assert.doesNotMatch(src, /srcdoc/)
    assert.doesNotMatch(src, /JSON\.stringify/)
    assert.doesNotMatch(src, /sandbox="[^"]*allow-same-origin/)
    assert.doesNotMatch(src, /allow=\"camera\"/)
    assert.match(src, /__sepzokCameraParentHost/)
    assert.match(src, /getUserMedia/)
    assert.match(src, /createImageBitmap/)
    assert.match(src, /id=\"trial\"/)
    assert.match(src, /id=\"trial-dismiss\"/)
    assert.match(src, /SepzokPreviewTrial/)
    assert.match(src, /__sepzokTrialHint/)
    assert.match(src, /\.trial\{[^}]*pointer-events:none/)
    assert.match(src, /\.trial-dismiss\{[^}]*pointer-events:auto/)
    assert.doesNotMatch(src, /\.device:has\(> \.trial\.is-on\) > \.stage/)
    assert.doesNotMatch(
      src,
      /\.device:has\(> \.trial\.is-on\) > \.stage \*\{pointer-events:none\}/,
    )
  })
})
