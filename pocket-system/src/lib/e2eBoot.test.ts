import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { applyE2eBootFromQuery } from './e2eBoot.ts'
import { resetE2eAuthForTests } from './e2eAuth.ts'
import { getLocale, setLocaleForTests } from './i18n/runtime.ts'
import { readStoredLocale } from './i18n/storage.ts'

const memory = new Map<string, string>()

function installLocalStorageMock() {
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
}

afterEach(() => {
  memory.clear()
  resetE2eAuthForTests()
  setLocaleForTests('zh-CN')
  if (Object.prototype.hasOwnProperty.call(globalThis, 'document')) {
    Reflect.deleteProperty(globalThis, 'document')
  }
})

describe('e2eBoot', () => {
  it('ignores query when not DEV', () => {
    installLocalStorageMock()
    const result = applyE2eBootFromQuery({
      search: '?pocket-e2e=1&pocket-e2e-locale=en',
      dev: false,
    })
    assert.equal(result.auth, null)
    assert.equal(result.locale, null)
    assert.equal(readStoredLocale(), null)
  })

  it('does nothing in production even when document exists', () => {
    const el = { dataset: {} as Record<string, string> }
    Object.defineProperty(globalThis, 'document', {
      value: { documentElement: el },
      configurable: true,
    })
    applyE2eBootFromQuery({
      search: '?pocket-e2e=1&pocket-e2e-locale=en',
      dev: false,
    })
    assert.equal(el.dataset.pocketE2e, undefined)
  })

  it('locks locale in DEV', () => {
    installLocalStorageMock()
    const result = applyE2eBootFromQuery({
      search: '?pocket-e2e=1&pocket-e2e-locale=en',
      dev: true,
    })
    assert.equal(result.locale, 'en')
    assert.equal(readStoredLocale(), 'en')
    assert.equal(getLocale(), 'en')
  })
})
