import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  addByokMonthPoints,
  readByokMonthPoints,
  recordByokHopIfNeeded,
  shanghaiMonthStartMs,
} from './byokPointsStore.ts'

const memory = new Map<string, string>()

function installLocalStorageMock() {
  const store = {
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
    removeItem(key: string) {
      memory.delete(key)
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
})

describe('byok month points', () => {
  it('accumulates in the Shanghai month and resets next month', () => {
    installLocalStorageMock()
    const start = shanghaiMonthStartMs(Date.UTC(2026, 8, 15, 4))
    assert.equal(addByokMonthPoints(40, start + 86_400_000), 40)
    assert.equal(addByokMonthPoints(160, start + 86_400_000), 200)
    assert.equal(readByokMonthPoints(start + 86_400_000), 200)
    const nextMonth = shanghaiMonthStartMs(start + 40 * 86_400_000)
    assert.equal(readByokMonthPoints(nextMonth), 0)
    assert.equal(addByokMonthPoints(10, nextMonth), 10)
  })

  it('ignores non-positive deltas', () => {
    installLocalStorageMock()
    assert.equal(addByokMonthPoints(0), 0)
    assert.equal(addByokMonthPoints(-4), 0)
  })

  it('records BYOK hops only; official and on-device stay off this store', () => {
    installLocalStorageMock()
    assert.equal(
      recordByokHopIfNeeded('pocket_proxy', 40, 'deepseek-flash'),
      0,
    )
    assert.equal(recordByokHopIfNeeded('ondevice', 40, 'deepseek-flash'), 0)
    assert.equal(recordByokHopIfNeeded('byok', 40, 'deepseek-v4-pro'), 160)
    assert.equal(readByokMonthPoints(), 160)
  })
})
