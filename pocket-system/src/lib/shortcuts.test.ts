import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  canPinAppShortcut,
  isAppShortcutPinned,
  requestPinAppShortcut,
} from './shortcuts.ts'

afterEach(() => {
  delete (globalThis as { window?: unknown }).window
})

describe('requestPinAppShortcut iOS envelope', () => {
  it('fails when pinShortcut returns invalid JSON (no silent ok)', async () => {
    ;(globalThis as { window: unknown }).window = {
      SepzokIos: {
        canPinShortcut: () => true,
        pinShortcut: () => 'not-json{',
      },
    }
    const result = await requestPinAppShortcut({ id: 'app-1', name: 'Demo' })
    assert.equal(result.ok, false)
    assert.equal(result.mode, 'unsupported')
  })

  it('fails when envelope ok is not true', async () => {
    ;(globalThis as { window: unknown }).window = {
      SepzokIos: {
        canPinShortcut: () => true,
        pinShortcut: () =>
          JSON.stringify({
            ok: false,
            status: 503,
            body: { error: '界面未就绪，无法展示添加到主屏幕引导' },
          }),
      },
    }
    const result = await requestPinAppShortcut({ id: 'app-1', name: 'Demo' })
    assert.equal(result.ok, false)
    assert.match(result.message, /界面未就绪/)
  })

  it('succeeds only when ok is true', async () => {
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'host-token',
      SepzokIos: {
        canPinShortcut: () => true,
        pinShortcut: (token: string, id: string) => {
          assert.equal(token, 'host-token')
          assert.equal(id, 'app-1')
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { message: 'guided-ok', guided: true },
          })
        },
      },
    }
    const result = await requestPinAppShortcut({ id: 'app-1', name: 'Demo' })
    assert.equal(result.ok, true)
    assert.equal(result.mode, 'native')
    assert.equal(result.message, 'guided-ok')
  })
})

describe('requestPinAppShortcut Android already pinned', () => {
  it('omits the confirm banner when the shortcut is already on the Home Screen', async () => {
    let pinCalls = 0
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'host-token',
      SepzokAndroid: {
        canPinShortcut: () => true,
        isShortcutPinned: (token: string, id: string) =>
          token === 'host-token' && id === 'app-1',
        pinShortcut: (token: string, id: string) => {
          assert.equal(token, 'host-token')
          assert.equal(id, 'app-1')
          pinCalls += 1
        },
      },
    }
    const result = await requestPinAppShortcut({ id: 'app-1', name: '系统快照' })
    assert.equal(result.ok, true)
    assert.equal(result.alreadyPinned, true)
    assert.equal(result.message, '')
    assert.equal(pinCalls, 1)
  })

  it('asks to confirm the system dialog when the shortcut is not pinned', async () => {
    ;(globalThis as { window: unknown }).window = {
      SepzokAndroid: {
        canPinShortcut: () => true,
        isShortcutPinned: () => false,
        pinShortcut: () => undefined,
      },
    }
    const result = await requestPinAppShortcut({ id: 'app-1', name: '系统快照' })
    assert.equal(result.ok, true)
    assert.equal(result.alreadyPinned, undefined)
    assert.match(
      result.message,
      /Confirm in the system dialog|请在系统对话框确认/,
    )
    assert.match(result.message, /系统快照/)
    assert.doesNotMatch(result.message, /^\s*$/)
  })

  it('still asks to confirm on old APKs without isShortcutPinned', async () => {
    ;(globalThis as { window: unknown }).window = {
      SepzokAndroid: {
        canPinShortcut: () => true,
        pinShortcut: () => undefined,
      },
    }
    const result = await requestPinAppShortcut({ id: 'app-1', name: 'Demo' })
    assert.equal(isAppShortcutPinned('app-1'), false)
    assert.equal(result.ok, true)
    assert.match(
      result.message,
      /Confirm in the system dialog|请在系统对话框确认/,
    )
  })
})

describe('iOS store tier', () => {
  it('has no guided pin shortcut on the store tier, keeps it elsewhere', () => {
    ;(globalThis as { window: unknown }).window = {
      SepzokIos: { canPinShortcut: () => true },
    }
    assert.equal(canPinAppShortcut(true), false)
    assert.equal(canPinAppShortcut(false), true)
  })
})
