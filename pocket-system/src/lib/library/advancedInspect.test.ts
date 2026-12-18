import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  ADVANCED_INSPECT_STORAGE_KEY,
  buildAdvancedInspectActionIds,
  insertAdvancedInspectActions,
  inspectTabForAction,
  loadAdvancedInspect,
  saveAdvancedInspect,
  subscribeAdvancedInspect,
} from './advancedInspect.ts'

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

describe('advancedInspect', () => {
  afterEach(() => {
    store.clear()
  })

  it('defaults to false', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStorageMock,
      configurable: true,
    })
    assert.equal(loadAdvancedInspect(), false)
  })

  it('saves on as 1 and loads true', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStorageMock,
      configurable: true,
    })
    assert.equal(saveAdvancedInspect(true), true)
    assert.equal(store.get(ADVANCED_INSPECT_STORAGE_KEY), '1')
    assert.equal(loadAdvancedInspect(), true)
  })

  it('clears key when off', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStorageMock,
      configurable: true,
    })
    assert.equal(saveAdvancedInspect(true), true)
    assert.equal(saveAdvancedInspect(false), true)
    assert.equal(store.has(ADVANCED_INSPECT_STORAGE_KEY), false)
    assert.equal(loadAdvancedInspect(), false)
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
    assert.equal(saveAdvancedInspect(true), false)
  })

  it('notifies subscribers only after a successful save', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStorageMock,
      configurable: true,
    })
    let n = 0
    const unsub = subscribeAdvancedInspect(() => {
      n += 1
    })
    assert.equal(saveAdvancedInspect(true), true)
    assert.equal(n, 1)
    assert.equal(saveAdvancedInspect(false), true)
    assert.equal(n, 2)
    unsub()
    assert.equal(saveAdvancedInspect(true), true)
    assert.equal(n, 2)
  })

  it('offers view code and view data only when advanced is on', () => {
    assert.deepEqual(buildAdvancedInspectActionIds(false), [])
    assert.deepEqual(buildAdvancedInspectActionIds(true), [
      'inspectCode',
      'inspectData',
    ])
    assert.equal(inspectTabForAction('inspectCode'), 'code')
    assert.equal(inspectTabForAction('inspectData'), 'data')
  })

  it('inserts inspect actions before delete', () => {
    const items = insertAdvancedInspectActions(
      [
        { id: 'open' },
        { id: 'edit' },
        { id: 'delete' },
      ],
      [{ id: 'inspectCode' }, { id: 'inspectData' }],
    )
    assert.deepEqual(
      items.map((item) => item.id),
      ['open', 'edit', 'inspectCode', 'inspectData', 'delete'],
    )
    assert.deepEqual(
      insertAdvancedInspectActions([{ id: 'edit' }], [{ id: 'inspectCode' }]).map(
        (item) => item.id,
      ),
      ['edit', 'inspectCode'],
    )
    assert.deepEqual(
      insertAdvancedInspectActions([{ id: 'open' }], []).map((item) => item.id),
      ['open'],
    )
  })
})
