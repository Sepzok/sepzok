import assert from 'node:assert/strict'
import { afterEach, before, describe, it } from 'node:test'
import {
  DEFAULT_STUDIO_CHROME_ID,
  isStudioChromeId,
  loadStudioChromeId,
  saveStudioChromeId,
  STUDIO_CHROME_IDS,
  STUDIO_CHROME_KEY,
} from './chrome.ts'

const memory = new Map<string, string>()

before(() => {
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
})

afterEach(() => {
  memory.clear()
})

describe('studio chrome persist', () => {
  it('accepts only the side rail chrome plugin', () => {
    assert.deepEqual([...STUDIO_CHROME_IDS], ['studio-chrome-rail'])
    assert.equal(isStudioChromeId('studio-chrome-rail'), true)
    assert.equal(isStudioChromeId('studio-chrome-mascot'), false)
  })

  it('defaults to the side rail and ignores unknown stored ids', () => {
    assert.equal(DEFAULT_STUDIO_CHROME_ID, 'studio-chrome-rail')
    assert.equal(loadStudioChromeId(), DEFAULT_STUDIO_CHROME_ID)
    memory.set(STUDIO_CHROME_KEY, 'studio-chrome-mascot')
    assert.equal(loadStudioChromeId(), 'studio-chrome-rail')
    saveStudioChromeId('studio-chrome-rail')
    assert.equal(loadStudioChromeId(), 'studio-chrome-rail')
    saveStudioChromeId('nope')
    assert.equal(loadStudioChromeId(), DEFAULT_STUDIO_CHROME_ID)
  })
})
