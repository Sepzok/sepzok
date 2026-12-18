import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const grid = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../web/components/MinePeerMenuGrid.tsx'),
  'utf8',
)

describe('mine peer menu grid', () => {
  it('drops in-grid back and keeps the layout prop', () => {
    assert.doesNotMatch(grid, /mine-peer-menu-back/)
    assert.doesNotMatch(grid, /onBack/)
    assert.doesNotMatch(grid, /backLabel/)
    assert.doesNotMatch(grid, /mine-peer-menu-layout/)
    assert.match(grid, /layout:\s*MinePeerMenuLayout/)
  })

  it('slides folder drill with dual-pane stage and host motion short-circuit', () => {
    assert.match(grid, /mine-peer-menu-stage/)
    assert.match(grid, /is-entering/)
    assert.match(grid, /is-leaving/)
    assert.match(grid, /inert/)
    assert.match(grid, /minePeerMenuDrillDir/)
    assert.match(grid, /resolveHostLauncherTransitionMs/)
    assert.match(grid, /prefersReducedMotion|prefers-reduced-motion/)
    assert.match(grid, /ms <= 0/)
    assert.doesNotMatch(grid, /ViewTransition/)
  })
})
