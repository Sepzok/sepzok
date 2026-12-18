import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { setLocaleForTests } from './i18n/runtime.ts'
import {
  __setClipboardReadConfirmForTests,
  handleClipboardBridgeRequest,
  hasNativeClipboardBridge,
  isClipboardBridgeRequest,
  readClipboardText,
  writeClipboardText,
} from './clipboardHost.ts'

describe('pocket.clipboard host bridge', () => {
  const prevLocation = (globalThis as { location?: Location }).location

  beforeEach(() => {
    setLocaleForTests('zh-CN')
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'localhost',
    }
  })

  afterEach(() => {
    __setClipboardReadConfirmForTests(null)
    if (prevLocation) {
      ;(globalThis as { location: Location }).location = prevLocation
    } else {
      delete (globalThis as { location?: Location }).location
    }
    delete (globalThis as { window?: unknown }).window
    delete (globalThis as { navigator?: unknown }).navigator
  })

  it('isClipboardBridgeRequest validates shape', () => {
    assert.equal(
      isClipboardBridgeRequest({
        source: 'sepzap-clipboard',
        type: 'request',
        id: 1,
        method: 'write',
      }),
      true,
    )
    assert.equal(
      isClipboardBridgeRequest({
        source: 'sepzok-device',
        type: 'request',
        id: 1,
        method: 'write',
      }),
      false,
    )
  })

  it('web write throws when clipboard is missing', async () => {
    ;(globalThis as { navigator: object }).navigator = {}
    await assert.rejects(() => writeClipboardText('邀请码'), /剪贴板/)
  })

  it('native write calls clipboardRpc on the bridge object', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const calls: Array<{ method: string; body: string }> = []
    const bridge = {
      clipboardRpc(this: unknown, _token: string, method: string, bodyJson: string) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        calls.push({ method, body: bodyJson })
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { ok: true },
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    assert.equal(hasNativeClipboardBridge(), true)
    const result = await handleClipboardBridgeRequest({
      source: 'sepzap-clipboard',
      type: 'request',
      id: 2,
      method: 'write',
      params: { text: 'POCKET-INVITE' },
    })
    assert.deepEqual(result, { ok: true })
    assert.equal(calls[0]!.method, 'write')
    const sent = JSON.parse(calls[0]!.body) as { text: string }
    assert.equal(sent.text, 'POCKET-INVITE')
  })

  it('native read calls clipboardRpc read on the bridge object', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const calls: Array<{ method: string }> = []
    const bridge = {
      clipboardRpc(this: unknown, _token: string, method: string) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        calls.push({ method })
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { text: '已复制的邀请码' },
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    __setClipboardReadConfirmForTests(async () => true)
    const result = await handleClipboardBridgeRequest({
      source: 'sepzap-clipboard',
      type: 'request',
      id: 3,
      method: 'read',
    })
    assert.deepEqual(result, { text: '已复制的邀请码' })
    assert.equal(calls[0]!.method, 'read')
  })

  it('does not read the system clipboard when the user refuses', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const calls: string[] = []
    const bridge = {
      clipboardRpc(this: unknown, _token: string, method: string) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        calls.push(method)
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { text: 'secret-clip' },
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    __setClipboardReadConfirmForTests(async () => false)
    await assert.rejects(
      () =>
        handleClipboardBridgeRequest({
          source: 'sepzap-clipboard',
          type: 'request',
          id: 4,
          method: 'read',
        }),
      /取消/,
    )
    assert.deepEqual(calls, [])
  })

  it('web read throws when clipboard is missing', async () => {
    ;(globalThis as { navigator: object }).navigator = {}
    await assert.rejects(() => readClipboardText(), /剪贴板/)
  })

  it('uses SepzokIos.clipboardRpc on the installed iOS app', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.sepzod.runtime',
    }
    const bridge = {
      clipboardRpc(this: unknown, _token: string, method: string) {
        if (this !== bridge) {
          throw new Error("native bridge method can't be invoked on a non-injected object")
        }
        if (method === 'read') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { text: 'ios-clip' },
          })
        }
        return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokIos: bridge,
    }
    assert.equal(hasNativeClipboardBridge(), true)
    assert.equal((await readClipboardText()).text, 'ios-clip')
  })
})
