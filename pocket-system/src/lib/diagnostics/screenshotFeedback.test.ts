import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
import {
  bindScreenshotChipRoute,
  bindStudioScreenshotAttach,
  bindUserFeedbackHost,
  captureCurrentScreen,
  captureVisibleFromNative,
  parseScreenshotTakenDetail,
  peekScreenshotChipRoute,
  requestOpenUserFeedback,
  requestStudioScreenshotAttach,
  resetScreenshotDebounce,
  resolveScreenshotChipRoute,
  shouldAcceptScreenshotEvent,
  shouldCaptureOnOpen,
  shouldUseDomCaptureFallback,
} from './screenshotFeedback.ts'

afterEach(() => {
  resetScreenshotDebounce()
})

describe('screenshotFeedback', () => {
  it('parses screenshot event detail', () => {
    assert.deepEqual(parseScreenshotTakenDetail(null), { dataUrl: null })
    assert.deepEqual(parseScreenshotTakenDetail({}), { dataUrl: null })
    assert.deepEqual(parseScreenshotTakenDetail({ dataUrl: 'x' }), { dataUrl: null })
    const url = 'data:image/jpeg;base64,abc'
    assert.deepEqual(parseScreenshotTakenDetail({ dataUrl: url }), { dataUrl: url })
  })

  it('debounces rapid screenshot events', () => {
    assert.equal(shouldAcceptScreenshotEvent(1000), true)
    assert.equal(shouldAcceptScreenshotEvent(1200), false)
    assert.equal(shouldAcceptScreenshotEvent(2000), true)
  })

  it('does not auto-capture when opening feedback from settings', () => {
    assert.equal(shouldCaptureOnOpen('settings'), false)
    assert.equal(shouldCaptureOnOpen('screenshot'), false)
    assert.equal(shouldCaptureOnOpen('session'), false)
    assert.equal(shouldCaptureOnOpen('capture'), true)
  })

  it('skips DOM capture fallback inside the installed app', () => {
    const prev = (globalThis as { window?: unknown }).window
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { SepzokAndroid: {} },
    })
    try {
      assert.equal(shouldUseDomCaptureFallback(), false)
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: prev,
      })
    }
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {},
    })
    try {
      assert.equal(shouldUseDomCaptureFallback(), true)
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: prev,
      })
    }
  })

  it('routes open requests to the bound host', () => {
    const seen: string[] = []
    const ids: Array<string | undefined> = []
    const unbind = bindUserFeedbackHost((opts) => {
      seen.push(opts.source)
      ids.push(opts.sessionId)
    })
    requestOpenUserFeedback({ source: 'settings' })
    requestOpenUserFeedback({ source: 'screenshot', screenshotDataUrl: null })
    requestOpenUserFeedback({ source: 'session', sessionId: 'live:app-1' })
    unbind()
    requestOpenUserFeedback({ source: 'capture' })
    assert.deepEqual(seen, ['settings', 'screenshot', 'session'])
    assert.deepEqual(ids, [undefined, undefined, 'live:app-1'])
  })

  it('captureVisibleFromNative requires a member call and host token', () => {
    const prevAndroid = (globalThis as { window?: unknown }).window
    const calls: string[] = []
    const bridge = {
      captureVisible(this: unknown, token: string) {
        if (this !== bridge) throw new Error('non-injected object')
        calls.push(token)
        return JSON.stringify({ ok: true, dataUrl: 'data:image/jpeg;base64,QQ' })
      },
    }
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        SepzokAndroid: bridge,
        __sepzokHostBridgeToken: 'host-token',
      },
    })
    try {
      const url = captureVisibleFromNative()
      assert.equal(url, 'data:image/jpeg;base64,QQ')
      assert.deepEqual(calls, ['host-token'])
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: prevAndroid,
      })
    }
  })

  it('iOS BridgeScript exposes captureVisible', () => {
    const bridge = readFileSync(
      join(here, '../../../apps/ios-shell/Sepzok/Shell/BridgeScript.swift'),
      'utf8',
    )
    assert.match(bridge, /captureVisible:\s*function/)
    assert.match(bridge, /memoryInfo:\s*function/)
    assert.match(bridge, /peekLastCrash:\s*function/)
    assert.match(bridge, /noteJsCrash:\s*function/)
  })

  it('captureVisibleFromNative uses SepzokIos when Android is absent', () => {
    const prev = (globalThis as { window?: unknown }).window
    const calls: string[] = []
    const bridge = {
      captureVisible(this: unknown, token: string) {
        if (this !== bridge) throw new Error('non-injected object')
        calls.push(token)
        return JSON.stringify({ ok: true, dataUrl: 'data:image/jpeg;base64,ios' })
      },
    }
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        SepzokIos: bridge,
        __sepzokHostBridgeToken: 'ios-token',
      },
    })
    try {
      assert.equal(captureVisibleFromNative(), 'data:image/jpeg;base64,ios')
      assert.deepEqual(calls, ['ios-token'])
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: prev,
      })
    }
  })

  it('routes light-app and home screenshots to Studio, host chrome to none', () => {
    assert.deepEqual(
      resolveScreenshotChipRoute({
        view: 'run',
        runOrStudioAppId: 'app-1',
        homeAppId: 'home-1',
      }),
      { kind: 'studio', appId: 'app-1' },
    )
    assert.deepEqual(
      resolveScreenshotChipRoute({
        view: 'home',
        runOrStudioAppId: null,
        homeAppId: 'home-1',
      }),
      { kind: 'studio', appId: 'home-1' },
    )
    assert.deepEqual(
      resolveScreenshotChipRoute({
        view: 'scene',
        runOrStudioAppId: null,
        homeAppId: 'home-1',
      }),
      { kind: 'studio', appId: 'home-1' },
    )
    assert.deepEqual(
      resolveScreenshotChipRoute({
        view: 'studio',
        runOrStudioAppId: 'app-1',
        homeAppId: 'home-1',
      }),
      { kind: 'none' },
    )
    assert.deepEqual(
      resolveScreenshotChipRoute({
        view: 'settings',
        runOrStudioAppId: 'app-1',
        homeAppId: 'home-1',
      }),
      { kind: 'none' },
    )
    assert.deepEqual(
      resolveScreenshotChipRoute({
        view: 'library',
        runOrStudioAppId: null,
        homeAppId: 'home-1',
      }),
      { kind: 'none' },
    )
  })

  it('peeks the bound screenshot route and falls back to none', () => {
    assert.deepEqual(peekScreenshotChipRoute(), { kind: 'none' })
    const unbind = bindScreenshotChipRoute(() => ({
      kind: 'studio',
      appId: 'app-9',
    }))
    assert.deepEqual(peekScreenshotChipRoute(), {
      kind: 'studio',
      appId: 'app-9',
    })
    unbind()
    assert.deepEqual(peekScreenshotChipRoute(), { kind: 'none' })
  })

  it('attaches a screenshot only while Studio is bound', () => {
    const seen: Array<string | null> = []
    assert.equal(requestStudioScreenshotAttach('data:image/jpeg;base64,QQ'), false)
    const unbind = bindStudioScreenshotAttach((url) => {
      seen.push(url)
    })
    assert.equal(requestStudioScreenshotAttach('data:image/jpeg;base64,QQ'), true)
    unbind()
    assert.equal(requestStudioScreenshotAttach('data:image/jpeg;base64,WW'), false)
    assert.deepEqual(seen, ['data:image/jpeg;base64,QQ'])
  })

  it('threads sessionId through the host without inventing one', () => {
    const host = readFileSync(
      join(here, '../../components/ScreenshotFeedbackHost.tsx'),
      'utf8',
    )
    assert.match(host, /sessionId: opts\.sessionId/)
    assert.match(host, /appId: opts\.appId/)
    assert.match(host, /sessionId=\{modal\.sessionId\}/)
    assert.match(host, /appId=\{modal\.appId\}/)
    assert.match(host, /onGoLogin/)
    assert.match(host, /onDone=\{\(message, tone, extra\)/)
    assert.match(host, /diagnosticCode: extra\?\.diagnosticCode/)
    assert.doesNotMatch(host, /sessionId:\s*['"]live/)
  })

  it('sizes the DOM capture from the current phone pixels', () => {
    const src = readFileSync(join(here, 'screenshotFeedback.ts'), 'utf8')
    assert.match(src, /captureDomPixelSize\(window\)/)
  })

  it('captureCurrentScreen does not clone the DOM in the installed app', async () => {
    const prev = (globalThis as { window?: unknown }).window
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        SepzokAndroid: {
          captureVisible() {
            return JSON.stringify({ ok: false })
          },
        },
        __sepzokHostBridgeToken: 'host-token',
      },
    })
    try {
      assert.equal(await captureCurrentScreen(), null)
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: prev,
      })
    }
  })

  it('captureVisibleFromNative returns null without token', () => {
    const prev = (globalThis as { window?: unknown }).window
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        SepzokAndroid: {
          captureVisible() {
            return JSON.stringify({ ok: true, dataUrl: 'data:image/jpeg;base64,QQ' })
          },
        },
        __sepzokHostBridgeToken: '',
      },
    })
    try {
      assert.equal(captureVisibleFromNative(), null)
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: prev,
      })
    }
  })
})
