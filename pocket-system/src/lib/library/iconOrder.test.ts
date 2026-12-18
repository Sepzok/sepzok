import { readLibraryCss } from '../../../scripts/lib/read-styles-source.mjs'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  cellsWithSqueezeHole,
  hydrateIconOrder,
  insertParkedAt,
  LAUNCHER_ICON_ORDER_KEY,
  loadIconOrder,
  padIconOrderSlots,
  parseIconOrder,
  resolveRepositionHit,
  saveIconOrder,
  saveIconOrderAfterPlace,
  sortAppsByIconOrder,
} from './iconOrder.ts'
import { buildAppScreenCells } from './appScreenPager.ts'

const here = dirname(fileURLToPath(import.meta.url))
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

const previousLocalStorage = Object.getOwnPropertyDescriptor(
  globalThis,
  'localStorage',
)

afterEach(() => {
  store.clear()
  if (previousLocalStorage) {
    Object.defineProperty(globalThis, 'localStorage', previousLocalStorage)
  } else {
    Reflect.deleteProperty(globalThis, 'localStorage')
  }
  loadIconOrder()
})

describe('iconOrder', () => {
  it('sorts by saved ids then leftover oldest-first', () => {
    const apps = [
      { id: 'c', createdAt: 30 },
      { id: 'a', createdAt: 10 },
      { id: 'b', createdAt: 20 },
    ]
    assert.deepEqual(
      sortAppsByIconOrder(apps, []).map((app) => app.id),
      ['a', 'b', 'c'],
    )
    assert.deepEqual(
      sortAppsByIconOrder(apps, ['b', 'a']).map((app) => app.id),
      ['b', 'a', 'c'],
    )
    assert.deepEqual(
      sortAppsByIconOrder(apps, ['gone', 'c', 'a']).map((app) => app.id),
      ['c', 'a', 'b'],
    )
  })

  it('inserts parked among remaining after compact', () => {
    assert.deepEqual(insertParkedAt(['a', 'park', 'b', 'c'], 'park', 0), [
      'park',
      'a',
      'b',
      'c',
    ])
    assert.deepEqual(insertParkedAt(['a', 'park', 'b', 'c'], 'park', 2), [
      'a',
      'b',
      'park',
      'c',
    ])
    assert.deepEqual(insertParkedAt(['a', 'park', 'b'], 'park', 99), [
      'a',
      'b',
      'park',
    ])
    assert.deepEqual(insertParkedAt(['a', 'b'], 'park', 1), ['a', 'park', 'b'])
  })

  it('splits an occupied cell into insert-before or insert-after, never a replace', () => {
    assert.equal(
      resolveRepositionHit({
        kind: 'app',
        appIndex: 1,
        remainingCount: 3,
        fractionX: 0.2,
      }),
      1,
    )
    assert.equal(
      resolveRepositionHit({
        kind: 'app',
        appIndex: 1,
        remainingCount: 3,
        fractionX: 0.8,
      }),
      2,
    )
    assert.equal(
      resolveRepositionHit({
        kind: 'hole',
        appIndex: 1,
        remainingCount: 3,
        fractionX: 0.5,
      }),
      1,
    )
    assert.equal(
      resolveRepositionHit({
        kind: 'slot',
        appIndex: 9,
        remainingCount: 3,
        fractionX: 0.5,
      }),
      3,
    )
    assert.equal(
      resolveRepositionHit({
        paneSide: 'after',
        kind: 'app',
        appIndex: 0,
        remainingCount: 3,
        fractionX: 0.1,
      }),
      null,
    )
  })

  it('squeezes a hole without dropping the occupant at that index', () => {
    const packed = [
      { kind: 'app' as const, id: 'a' },
      { kind: 'app' as const, id: 'b' },
      { kind: 'app' as const, id: 'c' },
    ]
    const squeezed = cellsWithSqueezeHole(packed, 1, 4)
    assert.deepEqual(
      squeezed.slice(0, 4).map((cell) => cell.id),
      ['a', 'hole', 'b', 'c'],
    )
    assert.ok(squeezed.some((cell) => cell.id === 'b'))
    assert.equal(
      squeezed[1] && 'kind' in squeezed[1] ? squeezed[1].kind : '',
      'hole',
    )
  })

  it('pads a partial last page and a full last page with an extra empty page', () => {
    const partial = padIconOrderSlots([{ id: 'a' }, { id: 'b' }], 4)
    assert.equal(partial.length, 4)
    assert.equal(partial[0]?.id, 'a')
    assert.equal(partial[2] && 'kind' in partial[2] ? partial[2].kind : '', 'slot')
    assert.equal(partial[2] && 'index' in partial[2] ? partial[2].index : -1, 2)

    const full = padIconOrderSlots(
      [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
      4,
    )
    assert.equal(full.length, 8)
    assert.equal(full[4] && 'kind' in full[4] ? full[4].kind : '', 'slot')
    assert.equal(full[4] && 'index' in full[4] ? full[4].index : -1, 4)
  })

  it('persists a full id list and drops the key when empty', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStorageMock,
      configurable: true,
    })
    assert.deepEqual(loadIconOrder(), [])
    assert.equal(saveIconOrder(['b', 'a', 'b', '']), true)
    assert.equal(store.get(LAUNCHER_ICON_ORDER_KEY), '["b","a"]')
    assert.deepEqual(loadIconOrder(), ['b', 'a'])
    assert.equal(saveIconOrder([]), true)
    assert.equal(store.has(LAUNCHER_ICON_ORDER_KEY), false)
  })

  it('writes the full launcher list on first place, not createdAt order', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStorageMock,
      configurable: true,
    })
    const apps = [
      { id: 'new', createdAt: 30 },
      { id: 'old', createdAt: 10 },
      { id: 'mid', createdAt: 20 },
    ]
    assert.equal(saveIconOrderAfterPlace(apps, 'new', 0), true)
    assert.deepEqual(loadIconOrder(), ['new', 'old', 'mid'])
    assert.notDeepEqual(
      loadIconOrder(),
      apps
        .slice()
        .sort((a, b) => a.createdAt - b.createdAt)
        .map((app) => app.id),
    )
  })

  it('does not hydrate an empty durable list over a local order', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStorageMock,
      configurable: true,
    })
    saveIconOrder(['keep'])
    hydrateIconOrder([])
    assert.deepEqual(loadIconOrder(), ['keep'])
    hydrateIconOrder(['from-durable'])
    assert.deepEqual(loadIconOrder(), ['from-durable'])
  })

  it('parseIconOrder ignores junk', () => {
    assert.deepEqual(parseIconOrder([' a ', 1, '', 'a', null]), ['a'])
  })

  it('buildAppScreenCells follows icon order', () => {
    const cells = buildAppScreenCells({
      includeDraft: false,
      sort: (apps) => sortAppsByIconOrder(apps, ['b', 'a']),
      apps: [
        { id: 'a', createdAt: 10 },
        { id: 'b', createdAt: 20 },
      ],
    })
    assert.deepEqual(
      cells.map((cell) => cell.id),
      ['b', 'a'],
    )
  })

  it('overlay is not under library-store and uses home grid gap', () => {
    const overlay = readFileSync(
      join(here, '../../views/library/IconRepositionOverlay.tsx'),
      'utf8',
    )
    const css = readLibraryCss()
    assert.match(overlay, /className="page host-page icon-reposition"/)
    assert.doesNotMatch(overlay, /library-store/)
    assert.match(overlay, /pushOverlayBack/)
    assert.match(overlay, /surface="reposition"/)
    assert.match(overlay, /size=\{APP_SCREEN_ICON_SIZE\}/)
    assert.match(overlay, /lockPageSize=\{pageSize\}/)
    assert.match(overlay, /if \(!saveIconOrderAfterPlace/)
    assert.match(overlay, /icon-reposition-parked/)
    assert.match(overlay, /icon-reposition-ghost/)
    assert.match(overlay, /cellsWithSqueezeHole/)
    assert.match(overlay, /setPointerCapture/)
    assert.match(overlay, /data-reposition-kind/)
    assert.ok(
      overlay.indexOf('className="icon-reposition-head"') <
        overlay.indexOf('surface="reposition"'),
    )
    assert.ok(
      overlay.indexOf('surface="reposition"') <
        overlay.indexOf('className="icon-reposition-tray"'),
    )
    assert.doesNotMatch(overlay, /icon-reposition-tray-name/)
    assert.doesNotMatch(
      overlay,
      /onSelect=\{\(\) => placeAt\(index < 0 \? remainingCount : index\)\}/,
    )
    assert.match(css, /(?:^|\n)\.apps-icon-grid\s*\{[^}]*gap:\s*12px 8px/)
    assert.doesNotMatch(css, /\.icon-reposition \.apps-icon-grid\s*\{[^}]*gap:/)
    assert.match(css, /\.icon-reposition-parked \.apps-icon-badge-wrap/)
    assert.doesNotMatch(css, /\.icon-reposition-tray-name/)
    assert.doesNotMatch(css, /\.library-store \.icon-reposition/)
  })
})
