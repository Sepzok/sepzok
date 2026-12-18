import assert from 'node:assert/strict'
import { afterEach, before, describe, it } from 'node:test'
import { buildSlmProvidersView } from './hostSlmPrefs.ts'
import { ONDEVICE_MODEL_SMALL_ID } from './ondevice/ids.ts'

const PREFS_KEY = 'sepzok.llm.ondevice.v1'
const memory = new Map<string, string>()

before(() => {
  if (typeof localStorage !== 'undefined') return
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

describe('hostSlmPrefs', () => {
  afterEach(() => {
    memory.clear()
    localStorage.removeItem(PREFS_KEY)
  })

  it('lists only on-device models', () => {
    const view = buildSlmProvidersView({
      installedModelIds: [ONDEVICE_MODEL_SMALL_ID],
      activeModelId: ONDEVICE_MODEL_SMALL_ID,
      lightAppUsesOnDevice: true,
    })
    assert.equal(view.selectedId, ONDEVICE_MODEL_SMALL_ID)
    assert.ok(view.options.length > 0)
    assert.ok(view.options.every((o) => o.kind === 'ondevice'))
    assert.ok(!view.options.some((o) => o.id === 'pocket_official'))
  })
})
