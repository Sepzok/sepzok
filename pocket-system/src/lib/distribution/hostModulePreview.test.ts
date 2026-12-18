import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { hostModulesOn } from './mode.ts'
import {
  isHostModuleEnabled,
  isHostModulePreviewOn,
  setHostModulePreviewOn,
  showHostModulePreviewSwitches,
  subscribeHostModulePreview,
} from './hostModulePreview.ts'

const originalLocalStorage = globalThis.localStorage
const originalWindow = globalThis.window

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
    },
  })
}

function setDistribution(value: string | undefined) {
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: value ? { __sepzokDistribution: value } : {},
  })
}

beforeEach(() => {
  mockLocalStorage()
  setDistribution('geek')
})

afterEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: originalWindow,
  })
})

describe('host module preview', () => {
  it('stays off on every shipping distribution while matrix caps are off', () => {
    assert.equal(isHostModulePreviewOn('draw'), false)
    assert.equal(isHostModuleEnabled('draw'), false)
    assert.equal(isHostModuleEnabled('voxel'), false)
    assert.equal(hostModulesOn(), false)
    assert.equal(showHostModulePreviewSwitches(), false)
    setDistribution('store')
    assert.equal(hostModulesOn(), false)
    setDistribution('dev')
    assert.equal(isHostModuleEnabled('draw'), false)
    assert.equal(isHostModuleEnabled('voxel'), false)
    assert.equal(showHostModulePreviewSwitches(), false)
  })

  it('developer storage cannot unlock modules while caps are off', () => {
    const seen: number[] = []
    const stop = subscribeHostModulePreview(() => seen.push(1))
    setHostModulePreviewOn('draw', true)
    assert.equal(isHostModuleEnabled('draw'), false)
    assert.equal(isHostModulePreviewOn('draw'), false)
    assert.equal(seen.length, 1)
    stop()
    setDistribution('store')
    assert.equal(isHostModuleEnabled('draw'), false)
    assert.equal(showHostModulePreviewSwitches(), false)
    assert.equal(hostModulesOn(), false)
  })
})
