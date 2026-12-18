import { readAppSource } from '../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  isHostColdStartCoverSurface,
  notifyNativeHostFirstPaint,
  notifyNativeHostLastFrameEligible,
} from './hostColdStart.ts'

const here = dirname(fileURLToPath(import.meta.url))

afterEach(() => {
  delete (globalThis as { SepzokAndroid?: unknown }).SepzokAndroid
  delete (globalThis as { SepzokIos?: unknown }).SepzokIos
})

describe('hostColdStart', () => {
  it('treats only home and scene as cover surfaces', () => {
    assert.equal(isHostColdStartCoverSurface('home'), true)
    assert.equal(isHostColdStartCoverSurface('scene'), true)
    assert.equal(isHostColdStartCoverSurface('studio'), false)
    assert.equal(isHostColdStartCoverSurface('settings'), false)
    assert.equal(isHostColdStartCoverSurface('run'), false)
    assert.equal(isHostColdStartCoverSurface(null), false)
  })

  it('calls notifyHostFirstPaint when the Android bridge exists', () => {
    let n = 0
    ;(
      globalThis as unknown as {
        SepzokAndroid: { notifyHostFirstPaint: () => void }
      }
    ).SepzokAndroid = {
      notifyHostFirstPaint() {
        n += 1
      },
    }
    notifyNativeHostFirstPaint()
    assert.equal(n, 1)
  })

  it('calls notifyHostFirstPaint when the iOS bridge exists', () => {
    let n = 0
    ;(
      globalThis as unknown as {
        SepzokIos: { notifyHostFirstPaint: () => void }
      }
    ).SepzokIos = {
      notifyHostFirstPaint() {
        n += 1
      },
    }
    notifyNativeHostFirstPaint()
    assert.equal(n, 1)
  })

  it('no-ops without a bridge', () => {
    notifyNativeHostFirstPaint()
  })

  it('reports last-frame eligibility to Android only', () => {
    const seen: string[] = []
    ;(
      globalThis as unknown as {
        SepzokAndroid: {
          setHostLastFrameEligible: (token: string, v: string) => void
        }
      }
    ).SepzokAndroid = {
      setHostLastFrameEligible(_token, v) {
        seen.push(v)
      },
    }
    notifyNativeHostLastFrameEligible(true)
    notifyNativeHostLastFrameEligible(false)
    assert.deepEqual(seen, ['1', '0'])
  })

  it('dock interactive notifies native first paint', () => {
    const dock = readFileSync(join(here, 'hostDockFirst.ts'), 'utf8')
    assert.match(dock, /notifyNativeHostFirstPaint\(\)/)
    const app = readAppSource()
    assert.match(app, /notifyNativeHostLastFrameEligible/)
    assert.match(app, /isHostColdStartCoverSurface\(view\)/)
    const main = readFileSync(
      join(
        here,
        '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/MainActivity.kt',
      ),
      'utf8',
    )
    const policy = readFileSync(
      join(
        here,
        '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/HostColdStartPolicy.kt',
      ),
      'utf8',
    )
    const bridge = readFileSync(
      join(
        here,
        '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/bridge/PocketBridge.kt',
      ),
      'utf8',
    )
    assert.match(bridge, /fun notifyHostFirstPaint/)
    assert.match(bridge, /fun setHostLastFrameEligible/)
    assert.match(main, /hostLastFrameEligible/)
    assert.match(main, /onHomeSurface = hostLastFrameEligible/)
    assert.match(main, /HostColdStartPolicy\.shouldShowLastFrame/)
    assert.match(main, /HostLastFrameStore/)
    assert.doesNotMatch(main, /setContentView\(webView\)/)
    assert.match(main, /pokeHostViewportAfterResume/)
    assert.match(main, /__sepzokApplyHostViewport/)
    assert.match(main, /isUsableLastFrame/)
    assert.match(main, /PixelCopy\.request/)
    assert.match(main, /Bitmap\.createBitmap\(w, h, Bitmap\.Config\.ARGB_8888\)/)
    assert.match(main, /isUsableLastFrame\(bitmap\)[\s\S]{0,120}HostLastFrameStore\.file/)
    assert.match(main, /onWindowFocusChanged/)
    assert.match(main, /armForegroundLastFrameCapture/)
    assert.match(main, /captureLastFrameIfNeeded\(urgent/)
    assert.match(main, /HostLastFrameStore\.ageMs/)
    assert.match(policy, /fun isUsableLastFrame/)
    assert.match(policy, /fun isNearColdStartFill/)
    assert.match(policy, /fun shouldAttemptCapture/)
    assert.match(policy, /onHomeSurface: Boolean/)
    assert.match(policy, /MAX_FRAME_AGE_MS/)
    assert.match(policy, /FOREGROUND_CAPTURE_MIN_INTERVAL_MS/)
  })
})
