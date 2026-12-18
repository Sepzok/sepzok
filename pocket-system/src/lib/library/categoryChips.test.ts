import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  CATEGORY_CHIPS_STORAGE_KEY,
  loadCategoryChipsOpen,
  saveCategoryChipsOpen,
} from './categoryChips.ts'

const store = new Map<string, string>()

const localStorageMock = {
  getItem(key: string) {
    return store.has(key) ? store.get(key)! : null
  },
  setItem(key: string, value: string) {
    store.set(key, String(value))
  },
  removeItem(key: string) {
    store.delete(key)
  },
}

describe('categoryChips', () => {
  afterEach(() => {
    store.clear()
  })

  it('defaults to closed', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStorageMock,
      configurable: true,
    })
    assert.equal(loadCategoryChipsOpen(), false)
  })

  it('saves open as 1 and loads true', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStorageMock,
      configurable: true,
    })
    assert.equal(saveCategoryChipsOpen(true), true)
    assert.equal(store.get(CATEGORY_CHIPS_STORAGE_KEY), '1')
    assert.equal(loadCategoryChipsOpen(), true)
  })

  it('clears key when closed', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStorageMock,
      configurable: true,
    })
    assert.equal(saveCategoryChipsOpen(true), true)
    assert.equal(saveCategoryChipsOpen(false), true)
    assert.equal(store.has(CATEGORY_CHIPS_STORAGE_KEY), false)
    assert.equal(loadCategoryChipsOpen(), false)
  })

  it('returns false when storage throws', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem() {
          throw new Error('denied')
        },
        setItem() {
          throw new Error('denied')
        },
        removeItem() {
          throw new Error('denied')
        },
      },
      configurable: true,
    })
    assert.equal(saveCategoryChipsOpen(true), false)
  })
})
