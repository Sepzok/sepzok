import { readLibraryCss } from '../../../scripts/lib/read-styles-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  DEFAULT_LIBRARY_APP_LAYOUT,
  LIBRARY_APP_LAYOUT_KEY,
  loadLibraryAppLayout,
  saveLibraryAppLayout,
} from './appLayout.ts'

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

afterEach(() => {
  store.clear()
})

describe('appLayout', () => {
  it('defaults to grid and persists list', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStorageMock,
      configurable: true,
    })
    assert.equal(loadLibraryAppLayout(), DEFAULT_LIBRARY_APP_LAYOUT)
    assert.equal(saveLibraryAppLayout('list'), true)
    assert.equal(store.get(LIBRARY_APP_LAYOUT_KEY), 'list')
    assert.equal(loadLibraryAppLayout(), 'list')
    assert.equal(saveLibraryAppLayout('grid'), true)
    assert.equal(store.has(LIBRARY_APP_LAYOUT_KEY), false)
  })

  it('pins the apps-page head so the plus menu stays above the list', () => {
    const css = readLibraryCss()
    const head =
      css.match(
        /\.library-store\.host-page \.host-page-head\s*\{[^}]+\}/,
      )?.[0] ?? ''
    assert.match(head, /position:\s*sticky/)
    assert.match(head, /top:\s*0/)
    assert.match(head, /z-index:\s*6/)
    assert.match(head, /background:\s*var\(--color-bg\)/)
  })
})
