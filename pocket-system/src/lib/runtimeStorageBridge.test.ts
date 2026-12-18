import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildRuntimeDocument } from './runtime.ts'
import {
  STORAGE_BRIDGE_FAIL_SENTINEL,
  installSandboxStorageBridge,
} from './runtimeStorageBridge.ts'

describe('sandbox storage bridge', () => {
  it('does not inject a throwing stub', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      {},
    )
    assert.match(srcdoc, /__sepzokStorageInjected/)
    assert.doesNotMatch(srcdoc, new RegExp(STORAGE_BRIDGE_FAIL_SENTINEL))
    assert.doesNotMatch(srcdoc, /failingStub/)
    assert.doesNotMatch(srcdoc, /__sepzok_ls_probe__/)
    assert.match(srcdoc, /type !== 'apply'|type!=='apply'/)
  })

  it('applies host setItem without persist loop', () => {
    const target: Record<string, unknown> = {
      addEventListener(
        _type: string,
        handler: (event: { data: unknown }) => void,
      ) {
        ;(target as { __onMessage?: (e: { data: unknown }) => void }).__onMessage =
          handler
      },
    }
    installSandboxStorageBridge(target, { a: '1' })
    const ls = target.localStorage as Storage
    assert.equal(ls.getItem('a'), '1')
    const onMessage = (
      target as { __onMessage?: (e: { data: unknown }) => void }
    ).__onMessage
    assert.ok(onMessage)
    onMessage!({
      data: {
        source: 'sepzap-storage',
        type: 'apply',
        method: 'setItem',
        key: 'a',
        value: '2',
      },
    })
    assert.equal(ls.getItem('a'), '2')
  })

  it('ignores apply from a window that is not the parent', () => {
    const parent = { name: 'host' }
    const other = { name: 'other' }
    let handler: ((event: { data: unknown; source?: unknown }) => void) | undefined
    const target: Record<string, unknown> = {
      parent,
      addEventListener(
        _type: string,
        fn: (event: { data: unknown; source?: unknown }) => void,
      ) {
        handler = fn
      },
    }
    installSandboxStorageBridge(target, { a: '1' })
    const ls = target.localStorage as Storage
    handler!({
      data: {
        source: 'sepzap-storage',
        type: 'apply',
        method: 'setItem',
        key: 'a',
        value: 'nope',
      },
      source: other,
    })
    assert.equal(ls.getItem('a'), '1')
    handler!({
      data: {
        source: 'sepzap-storage',
        type: 'apply',
        method: 'setItem',
        key: 'a',
        value: '2',
      },
      source: parent,
    })
    assert.equal(ls.getItem('a'), '2')
  })

  it('replaces a throwing native localStorage', () => {
    const native = {
      getItem() {
        throw new Error('SecurityError')
      },
      setItem() {
        throw new Error('SecurityError')
      },
      removeItem() {
        throw new Error('SecurityError')
      },
      clear() {
        throw new Error('SecurityError')
      },
      key() {
        throw new Error('SecurityError')
      },
      get length() {
        throw new Error('SecurityError')
      },
    }
    const target: Record<string, unknown> = { localStorage: native }
    Object.defineProperty(target, 'localStorage', {
      configurable: true,
      get() {
        return native
      },
    })
    installSandboxStorageBridge(target, { 'my-app-notes': '[]' })
    const ls = target.localStorage as Storage
    ls.setItem('my-app-notes', '[{"n":1}]')
    assert.equal(ls.getItem('my-app-notes'), '[{"n":1}]')
  })

  it('overlays methods when localStorage is non-configurable', () => {
    const native: {
      store: Record<string, string>
      getItem: (key: string) => string | null
      setItem: (key: string, value: string) => void
      removeItem: (key: string) => void
      clear: () => void
      key: (index: number) => string | null
    } = {
      store: {},
      getItem(key) {
        return Object.prototype.hasOwnProperty.call(this.store, key)
          ? this.store[key]
          : null
      },
      setItem() {
        throw new Error('SecurityError')
      },
      removeItem() {},
      clear() {},
      key() {
        return null
      },
    }
    const target: Record<string, unknown> = {}
    Object.defineProperty(target, 'localStorage', {
      configurable: false,
      enumerable: true,
      get() {
        return native
      },
      set() {
        throw new Error('non-configurable')
      },
    })
    installSandboxStorageBridge(target, {})
    const ls = (target as { localStorage: typeof native }).localStorage
    ls.setItem('k', 'v')
    assert.equal(ls.getItem('k'), 'v')
  })

  it('native /live/ overlay injects the same bridge without allow-same-origin', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const kt = readFileSync(
      join(
        here,
        '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioSandboxStorage.kt',
      ),
      'utf8',
    )
    assert.match(kt, /__sepzokStorageInjected/)
    assert.match(kt, /__sepzokCameraInjected/)
    assert.match(kt, /sepzap-storage/)
    assert.match(kt, /type!=='apply'/)
    assert.match(kt, /event.source!==window.parent/)
    assert.match(kt, /sepzok-camera/)
    assert.match(kt, /overlayNative/)
    assert.match(kt, /rejectStoredValue/)
    assert.doesNotMatch(kt, /sandbox=.*allow-same-origin/)
    const live = readFileSync(
      join(
        here,
        '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioLivePreview.kt',
      ),
      'utf8',
    )
    assert.match(live, /StudioSandboxStorage\.wrapIfHtml/)
  })

  it('rejects a file data URL before it is stored', () => {
    const target: Record<string, unknown> = {}
    installSandboxStorageBridge(target, { note: 'ok' })
    const ls = target.localStorage as Storage
    const file = 'data:image/jpeg;base64,' + 'A'.repeat(32)
    assert.throws(() => ls.setItem('photo', file), /应用存储|app storage/i)
    assert.equal(ls.getItem('photo'), null)
    assert.equal(ls.getItem('note'), 'ok')
    assert.throws(
      () =>
        buildRuntimeDocument(
          {
            'index.html':
              '<!doctype html><html><head></head><body></body></html>',
          },
          'index.html',
          { storageSnapshot: { photo: file } },
        ),
      /应用存储|app storage/i,
    )
  })
})
