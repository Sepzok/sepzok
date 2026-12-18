import assert from 'node:assert/strict'
import { afterEach, before, describe, it } from 'node:test'
import type { PointsGateSnapshot } from './pointsGate.ts'
import {
  dismissPointsGateNotice,
  isPointsGateNoticeDismissed,
  pointsGateNoticeDismissKey,
  resetPointsGateNoticeDismissForTests,
} from './pointsGateNoticeDismiss.ts'

function installSessionStoragePolyfill(): void {
  const g = globalThis as typeof globalThis & {
    sessionStorage?: Storage
  }
  if (g.sessionStorage && typeof g.sessionStorage.getItem === 'function') return
  const map = new Map<string, string>()
  g.sessionStorage = {
    get length() {
      return map.size
    },
    clear() {
      map.clear()
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null
    },
    key(index: number) {
      return [...map.keys()][index] ?? null
    },
    removeItem(key: string) {
      map.delete(key)
    },
    setItem(key: string, value: string) {
      map.set(key, String(value))
    },
  }
}

const exhausted: PointsGateSnapshot = {
  state: 'exhausted',
  remaining: 0,
  lastSpend: 120_000,
  action: 'getPoints',
  localReady: false,
}

const exhaustedRefilled: PointsGateSnapshot = {
  ...exhausted,
  state: 'ok',
  remaining: 500,
  action: 'none',
}

const exhaustedAgain: PointsGateSnapshot = {
  ...exhausted,
  remaining: 0,
}

describe('pointsGateNoticeDismiss', () => {
  before(() => {
    installSessionStoragePolyfill()
  })

  afterEach(() => {
    resetPointsGateNoticeDismissForTests()
  })

  it('dismiss key tracks gate identity fields', () => {
    const a = pointsGateNoticeDismissKey(exhausted)
    const b = pointsGateNoticeDismissKey({ ...exhausted })
    assert.equal(a, b)
    assert.notEqual(
      a,
      pointsGateNoticeDismissKey({ ...exhausted, remaining: 1 }),
    )
  })

  it('same snapshot stays hidden after dismiss', () => {
    assert.equal(isPointsGateNoticeDismissed(exhausted), false)
    dismissPointsGateNotice(exhausted)
    assert.equal(isPointsGateNoticeDismissed(exhausted), true)
    assert.equal(isPointsGateNoticeDismissed(exhausted), true)
  })

  it('different gate state shows the banner again', () => {
    dismissPointsGateNotice(exhausted)
    assert.equal(isPointsGateNoticeDismissed(exhaustedRefilled), false)
    dismissPointsGateNotice(exhaustedRefilled)
    assert.equal(isPointsGateNoticeDismissed(exhaustedAgain), false)
  })
})