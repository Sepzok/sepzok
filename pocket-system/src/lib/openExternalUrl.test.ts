import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { openExternalUrl } from './openExternalUrl.ts'

const originalLocation = globalThis.location
const originalWindow = (globalThis as unknown as { window?: unknown }).window

function setLocation(hostname: string) {
  Object.defineProperty(globalThis, 'location', {
    configurable: true,
    value: { hostname },
  })
}

function setWindow(partial: Record<string, unknown>) {
  ;(globalThis as unknown as { window: Record<string, unknown> }).window = {
    open() {
      return null
    },
    ...partial,
  }
}

function clearHost() {
  if (originalWindow !== undefined) {
    ;(globalThis as unknown as { window?: unknown }).window = originalWindow
  } else {
    delete (globalThis as unknown as { window?: unknown }).window
  }
  Object.defineProperty(globalThis, 'location', {
    configurable: true,
    value: originalLocation,
  })
}

describe('openExternalUrl', () => {
  afterEach(() => {
    clearHost()
  })

  it('web: uses window.open and reports failure when blocked', () => {
    setLocation('localhost')
    let opened: string | null = null
    setWindow({
      open(url: string) {
        opened = url
        return null
      },
    })
    const blocked = openExternalUrl('https://pay.example/x')
    assert.equal(blocked.ok, false)
    assert.equal(opened, 'https://pay.example/x')
    let features: string | undefined = 'unset'
    const tab = { opener: {} as unknown }
    setWindow({
      open(url: string, _target?: string, f?: string) {
        opened = url
        features = f
        return tab as unknown as Window
      },
    })
    const ok = openExternalUrl('https://pay.example/y')
    assert.equal(ok.ok, true)
    assert.equal(opened, 'https://pay.example/y')
    assert.equal(features, undefined, 'noopener would make a successful open return null')
    assert.equal(tab.opener, null)
  })

  it('web: resolves same-origin paths before opening', () => {
    setLocation('localhost')
    let opened = ''
    setWindow({
      location: { origin: 'https://sepzok.com' },
      open(url: string) {
        opened = url
        return { opener: null } as unknown as Window
      },
    })
    const out = openExternalUrl('/legal/zh-CN/privacy-policy.html')
    assert.equal(out.ok, true)
    assert.equal(opened, 'https://sepzok.com/legal/zh-CN/privacy-policy.html')
  })

  it('android: missing bridge returns a clear error', () => {
    setLocation('appassets.androidplatform.net')
    setWindow({ __sepzokHostBridgeToken: 'tok' })
    const out = openExternalUrl('https://pay.example/checkout')
    assert.equal(out.ok, false)
    if (!out.ok) assert.match(out.error, /打开失败|failed/i)
  })

  it('android: systemUiRpc openExternal member call succeeds on envelope', () => {
    setLocation('appassets.androidplatform.net')
    const bridge = {
      systemUiRpc(token: string, method: string, bodyJson: string) {
        if (this !== bridge) throw new Error('non-injected object')
        assert.equal(token, 'tok')
        assert.equal(method, 'openExternal')
        assert.deepEqual(JSON.parse(bodyJson), { url: 'https://pay.example/z' })
        return JSON.stringify({ ok: true, status: 200, body: { opened: true } })
      },
    }
    setWindow({
      __sepzokHostBridgeToken: 'tok',
      SepzokAndroid: bridge,
    })
    assert.deepEqual(openExternalUrl('https://pay.example/z'), { ok: true })
  })

  it('android: body.error is surfaced', () => {
    setLocation('appassets.androidplatform.net')
    setWindow({
      __sepzokHostBridgeToken: 'tok',
      SepzokAndroid: {
        systemUiRpc() {
          return JSON.stringify({ ok: false, status: 400, body: { error: '只支持 https 链接。' } })
        },
      },
    })
    const out = openExternalUrl('http://bad.example')
    assert.equal(out.ok, false)
    if (!out.ok) assert.equal(out.error, '只支持 https 链接。')
  })

  it('android: non-JSON reply is reported as invalid', () => {
    setLocation('appassets.androidplatform.net')
    setWindow({
      __sepzokHostBridgeToken: 'tok',
      SepzokAndroid: { systemUiRpc: () => 'not json' },
    })
    assert.equal(openExternalUrl('https://pay.example/q').ok, false)
  })

  it('ios: missing bridge returns a clear error', () => {
    setLocation('appassets.sepzok.runtime')
    setWindow({ __sepzokHostBridgeToken: 'tok' })
    const out = openExternalUrl('https://pay.example/a')
    assert.equal(out.ok, false)
    if (!out.ok) assert.match(out.error, /打开失败|failed/i)
  })

  it('ios: member call succeeds on ShellRpc envelope', () => {
    setLocation('appassets.sepzok.runtime')
    const bridge = {
      openExternalUrl(token: string, url: string) {
        if (this !== bridge) throw new Error('non-injected object')
        assert.equal(token, 'tok')
        assert.equal(url, 'https://pay.example/ios')
        return JSON.stringify({ ok: true, status: 200, body: { opened: true } })
      },
    }
    setWindow({
      __sepzokHostBridgeToken: 'tok',
      SepzokIos: bridge,
    })
    assert.deepEqual(openExternalUrl('https://pay.example/ios'), { ok: true })
  })

  it('ios: body.error is surfaced on failure', () => {
    setLocation('appassets.sepzok.runtime')
    setWindow({
      __sepzokHostBridgeToken: 'tok',
      SepzokIos: {
        openExternalUrl() {
          return JSON.stringify({
            ok: false,
            status: 400,
            body: { error: '只支持 https 链接。' },
          })
        },
      },
    })
    const out = openExternalUrl('http://bad.example')
    assert.equal(out.ok, false)
    if (!out.ok) assert.equal(out.error, '只支持 https 链接。')
  })

  it('mac: member call succeeds on ShellRpc envelope', () => {
    setLocation('appassets.sepzok.desktop')
    const bridge = {
      openExternalUrl(token: string, url: string) {
        if (this !== bridge) throw new Error('non-injected object')
        assert.equal(token, 'tok')
        assert.equal(url, 'https://pay.example/mac')
        return JSON.stringify({ ok: true, status: 200, body: { opened: true } })
      },
    }
    setWindow({
      __sepzokHostBridgeToken: 'tok',
      SepzokMac: bridge,
    })
    assert.deepEqual(openExternalUrl('https://pay.example/mac'), { ok: true })
  })

  it('mac: envelope failure without body.error uses generic message', () => {
    setLocation('appassets.sepzok.desktop')
    setWindow({
      __sepzokHostBridgeToken: 'tok',
      SepzokMac: {
        openExternalUrl() {
          return JSON.stringify({ ok: false, status: 403, body: {} })
        },
      },
    })
    const out = openExternalUrl('https://pay.example/mac')
    assert.equal(out.ok, false)
    if (!out.ok) assert.match(out.error, /打开失败|failed/i)
  })
})