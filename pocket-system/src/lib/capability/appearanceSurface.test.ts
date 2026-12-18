import { resolveFiber } from './hostPluginState.ts'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  applyHostPlugin,
  registerHostPlugin,
  resetHostPluginRuntimeForTests,
} from './context.ts'
import {
  resolveActiveSkinId,
} from './appearanceSurface.ts'
import { HOST_SPACES } from './hostPlugins.ts'
import { saveSkinId } from '../skin.ts'
import { resetSlotBackendsForTests } from './slots.ts'

const originalLocalStorage = globalThis.localStorage

function mockLocalStorage(seed: Record<string, string> = {}) {
  const store = new Map(Object.entries(seed))
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key: string) {
        return store.has(key) ? store.get(key)! : null
      },
      setItem(key: string, value: string) {
        store.set(key, String(value))
      },
      removeItem(key: string) {
        store.delete(key)
      },
      clear() {
        store.clear()
      },
    },
  })
}

afterEach(() => {
  resetHostPluginRuntimeForTests()
  resetSlotBackendsForTests()
  if (originalLocalStorage === undefined) {
    delete globalThis.localStorage
  } else {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: originalLocalStorage,
    })
  }
})

describe('appearanceSurface', () => {
  it('resolveActiveSkinId reads reconciled ui.skin inject', () => {
    registerHostPlugin({
      resolveState: resolveFiber,
      id: 'skin-test',
      kind: 'skin',
      space: HOST_SPACES.uiSkin,
      provides: [HOST_SPACES.uiSkin],
      requires: [],
      layer: 'L0',
      titleKey: 'a',
      summaryKey: 'a',
      apply: (ctx) => {
        ctx.provide(HOST_SPACES.uiSkin, { id: 'cobalt', kind: 'builtin' })
      },
    })
    applyHostPlugin('skin-test')
    assert.equal(resolveActiveSkinId(), 'cobalt')
  })

  it('resolveActiveSkinId falls back to persisted skin before inject', () => {
    mockLocalStorage()
    saveSkinId('editorial')
    assert.equal(resolveActiveSkinId(), 'editorial')
  })
})
