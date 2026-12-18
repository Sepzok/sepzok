import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  clampSideRailMinPos,
  clampSideRailTogglePos,
  readHostSafeInsets,
  sideRailPads,
  loadSideRailLayout,
  loadSideRailMinimized,
  loadSideRailMinPos,
  saveSideRailLayout,
  saveSideRailMinimized,
  saveSideRailMinPos,
  SIDE_RAIL_LAYOUT_KEY,
  SIDE_RAIL_MIN_POS_KEY,
  SIDE_RAIL_MIN_STORAGE_KEY,
  sideRailGroupOrigin,
  sideRailToggleMark,
} from './sideRail.ts'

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
})

describe('studio sideRail persist', () => {
  it('defaults to expanded', () => {
    installLocalStorageMock()
    assert.equal(loadSideRailMinimized(), false)
  })

  it('saves and reloads minimized', () => {
    installLocalStorageMock()
    assert.equal(saveSideRailMinimized(true), true)
    assert.equal(localStorage.getItem(SIDE_RAIL_MIN_STORAGE_KEY), '1')
    assert.equal(loadSideRailMinimized(), true)
    assert.equal(saveSideRailMinimized(false), true)
    assert.equal(localStorage.getItem(SIDE_RAIL_MIN_STORAGE_KEY), null)
    assert.equal(loadSideRailMinimized(), false)
  })

  it('saves and reloads minimized FAB position', () => {
    installLocalStorageMock()
    assert.equal(loadSideRailMinPos(), null)
    assert.equal(saveSideRailMinPos({ left: 24, top: 80 }), true)
    assert.equal(localStorage.getItem(SIDE_RAIL_MIN_POS_KEY), '{"left":24,"top":80}')
    assert.deepEqual(loadSideRailMinPos(), { left: 24, top: 80 })
  })

  it('rejects invalid stored FAB position', () => {
    installLocalStorageMock()
    localStorage.setItem(SIDE_RAIL_MIN_POS_KEY, '{"left":"x","top":1}')
    assert.equal(loadSideRailMinPos(), null)
  })

  it('clamps FAB position inside the viewport', () => {
    assert.deepEqual(
      clampSideRailMinPos(
        { left: -40, top: 900 },
        { width: 48, height: 48 },
        { width: 320, height: 480 },
      ),
      { left: 8, top: 424 },
    )
  })

  it('defaults layout to vertical and persists horizontal', () => {
    installLocalStorageMock()
    assert.equal(loadSideRailLayout(), 'vertical')
    assert.equal(saveSideRailLayout('horizontal'), true)
    assert.equal(localStorage.getItem(SIDE_RAIL_LAYOUT_KEY), 'horizontal')
    assert.equal(loadSideRailLayout(), 'horizontal')
    assert.equal(saveSideRailLayout('vertical'), true)
    assert.equal(localStorage.getItem(SIDE_RAIL_LAYOUT_KEY), null)
    assert.equal(loadSideRailLayout(), 'vertical')
  })

  it('keeps the toggle at the grow-origin of a vertical group', () => {
    assert.deepEqual(
      sideRailGroupOrigin(
        { left: 200, top: 300 },
        { width: 56, height: 220 },
        { width: 56, height: 52 },
        'vertical',
        false,
      ),
      { left: 200, top: 132 },
    )
  })

  it('clamps an expanded vertical group without moving the toggle when already on-screen', () => {
    const pos = { left: 250, top: 360 }
    assert.deepEqual(
      clampSideRailTogglePos(
        pos,
        { width: 56, height: 220 },
        { width: 56, height: 52 },
        { width: 320, height: 480 },
        { layout: 'vertical', minimized: false },
      ),
      pos,
    )
  })

  it('points the toggle toward expand or collapse', () => {
    assert.equal(sideRailToggleMark('vertical', true), 'chevron-up')
    assert.equal(sideRailToggleMark('vertical', false), 'chevron-down')
    assert.equal(sideRailToggleMark('horizontal', true), 'chevron-left')
    assert.equal(sideRailToggleMark('horizontal', false), 'chevron-right')
  })

  it('clamps an expanded horizontal group that would overflow left', () => {
    assert.deepEqual(
      clampSideRailTogglePos(
        { left: 40, top: 80 },
        { width: 220, height: 56 },
        { width: 56, height: 56 },
        { width: 320, height: 480 },
        { layout: 'horizontal', minimized: false },
      ),
      { left: 172, top: 80 },
    )
  })

  it('pinToggle keeps the arrow when the expanded group would overflow', () => {
    const pos = { left: 250, top: 80 }
    assert.deepEqual(
      clampSideRailTogglePos(
        pos,
        { width: 56, height: 220 },
        { width: 56, height: 52 },
        { width: 320, height: 480 },
        { layout: 'vertical', minimized: false, pinToggle: true },
      ),
      pos,
    )
  })

  it('applies safe-area insets when placing the toggle', () => {
    assert.deepEqual(
      sideRailPads({
        insets: { top: 47, right: 12, bottom: 34, left: 0 },
        bottomReserve: 10,
      }),
      { top: 47, right: 12, bottom: 44, left: 8 },
    )
    assert.deepEqual(
      clampSideRailTogglePos(
        { left: 4, top: 4 },
        { width: 56, height: 52 },
        { width: 56, height: 52 },
        { width: 320, height: 480 },
        {
          layout: 'vertical',
          minimized: true,
          insets: { top: 47, right: 12, bottom: 34, left: 8 },
        },
      ),
      { left: 8, top: 47 },
    )
  })

  it('readHostSafeInsets falls back to the minimum when CSS vars are empty', () => {
    const insets = readHostSafeInsets(8)
    assert.equal(insets.top >= 8, true)
    assert.equal(insets.right >= 8, true)
    assert.equal(insets.bottom >= 8, true)
    assert.equal(insets.left >= 8, true)
  })
})

describe('studio sideRail chrome contract', () => {
  it('retired StudioSideRail component is gone', () => {
    assert.equal(
      existsSync(
        join(
          dirname(fileURLToPath(import.meta.url)),
          '../../components/StudioSideRail.tsx',
        ),
      ),
      false,
    )
  })

  it('sends capability settings to the app-grant page', () => {
    const src = readStudioViewSource()
    assert.match(src, /onGoSettings\('gateway-appGrant'\)/)
    assert.match(src, /settingsPageForCapabilityRequests/)
  })
})
