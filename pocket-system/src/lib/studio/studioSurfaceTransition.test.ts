import { readStudioCss } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  STUDIO_SURFACE_TRANSITION_MS,
  studioSurfaceDisplayParkMode,
  studioSurfaceMotionModifiers,
  studioSurfaceSessionActive,
  studioSurfaceShowBootCover,
  studioSurfaceTransitionFallbackMs,
  studioSurfaceTransitionIntent,
  studioSurfaceVisualForeground,
} from './studioSurfaceTransition.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('studioSurfaceTransition', () => {
  it('maps view/app intents for enter / exit / swap', () => {
    assert.deepEqual(
      studioSurfaceTransitionIntent({
        prevView: 'library',
        nextView: 'studio',
        prevAppId: null,
        nextAppId: 'a1',
      }),
      { type: 'enter', appId: 'a1' },
    )
    assert.deepEqual(
      studioSurfaceTransitionIntent({
        prevView: 'studio',
        nextView: 'library',
        prevAppId: 'a1',
        nextAppId: null,
      }),
      { type: 'exit', appId: 'a1' },
    )
    assert.deepEqual(
      studioSurfaceTransitionIntent({
        prevView: 'studio',
        nextView: 'studio',
        prevAppId: 'a1',
        nextAppId: 'a2',
      }),
      { type: 'swap', fromAppId: 'a1', toAppId: 'a2' },
    )
    assert.deepEqual(
      studioSurfaceTransitionIntent({
        prevView: 'studio',
        nextView: 'studio',
        prevAppId: 'a1',
        nextAppId: 'a1',
      }),
      { type: 'none' },
    )
  })

  it('keeps leaving session painted until exit ends', () => {
    assert.equal(
      studioSurfaceVisualForeground({
        isForeground: false,
        phase: 'exiting',
        appId: 'a1',
        exitAppId: 'a1',
      }),
      true,
    )
    assert.equal(
      studioSurfaceDisplayParkMode({
        parkMode: 'none',
        phase: 'exiting',
        appId: 'a1',
        exitAppId: 'a1',
      }),
      'foreground',
    )
    assert.equal(
      studioSurfaceDisplayParkMode({
        parkMode: 'offscreen',
        phase: 'idle',
        appId: 'a1',
        exitAppId: null,
      }),
      'offscreen',
    )
    assert.equal(
      studioSurfaceMotionModifiers({
        phase: 'entering',
        appId: 'a1',
        activeAppId: 'a1',
        exitAppId: null,
      }),
      'is-entering',
    )
    assert.equal(
      studioSurfaceMotionModifiers({
        phase: 'exiting',
        appId: 'a1',
        activeAppId: null,
        exitAppId: 'a1',
      }),
      'is-exiting',
    )
    assert.equal(STUDIO_SURFACE_TRANSITION_MS, 240)
    assert.equal(studioSurfaceTransitionFallbackMs(true), 16)
    assert.ok(
      studioSurfaceTransitionFallbackMs(false) >= STUDIO_SURFACE_TRANSITION_MS * 2,
    )
  })

  it('gates sessionActive / boot cover while preparing under enter', () => {
    assert.equal(
      studioSurfaceSessionActive({
        isForeground: true,
        phase: 'entering',
      }),
      false,
    )
    assert.equal(
      studioSurfaceSessionActive({
        isForeground: true,
        phase: 'entered',
      }),
      true,
    )
    assert.equal(
      studioSurfaceShowBootCover({
        isForeground: true,
        bodyPhase: 'body',
        motionPhase: 'entering',
      }),
      false,
    )
    assert.equal(
      studioSurfaceShowBootCover({
        isForeground: true,
        bodyPhase: 'boot',
        motionPhase: 'entering',
      }),
      true,
    )
  })

  it('wires AppRouter / StudioSessionHost / CSS without framer', () => {
    const router = readFileSync(join(here, '../../app/AppRouter.tsx'), 'utf8')
    const host = readFileSync(
      join(here, '../../views/studio/pieces/StudioSessionHost.tsx'),
      'utf8',
    )
    const hook = readFileSync(
      join(here, '../../hooks/useStudioSurfaceTransition.ts'),
      'utf8',
    )
    const css = readStudioCss()
    assert.match(router, /useStudioSurfaceTransition/)
    assert.match(router, /motionPhase=\{studioMotionPhase\}/)
    assert.match(router, /studioSurfaceSessionActive/)
    assert.match(host, /studioSurfaceDisplayParkMode/)
    assert.match(host, /studioSurfaceShowBootCover/)
    assert.match(host, /onAnimationEnd/)
    assert.match(host, /motionPhase === 'exiting'/)
    assert.match(host, /motionPhase === 'entering'/)
    // Live offscreen keeps body; idle park empties (device OOM).
    assert.match(host, /parkMode === 'offscreen'/)
    assert.match(host, /hostInert/)
    assert.match(host, /页面打开失败/)
    assert.match(hook, /if \(prevViewRef\.current !== view/)
    assert.match(css, /@keyframes studio-surface-enter/)
    assert.match(css, /@keyframes studio-surface-exit/)
    assert.match(css, /\.studio-session-host\.is-entering/)
    assert.match(css, /--studio-surface-ms:\s*0ms/)
    assert.match(css, /z-index:\s*5/)
    assert.doesNotMatch(router, /from ['"]framer-motion['"]/)
  })
})
