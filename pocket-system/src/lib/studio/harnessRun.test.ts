import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { getOfficialHarnessPack, OFFICIAL_HARNESS_IDS } from '../agent/harnessPacks/index.ts'
import { buildHarnessRunSnapshot } from './harnessRun.ts'

describe('buildHarnessRunSnapshot', () => {
  it('records every surface and keeps a switch trail', () => {
    const app = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.app)!
    const voxel = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.voxel)!
    const first = buildHarnessRunSnapshot({
      pack: app,
      surface: 'app',
      reason: 'app',
      studioMode: 'app',
      pinned: false,
      now: 10,
    })
    assert.equal(first.resolveOk, true)
    assert.equal(first.surface, 'app')
    assert.equal(first.harnessId, 'official.app')
    assert.equal(first.previewHost, 'run')
    assert.equal(first.trail.length, 1)
    const second = buildHarnessRunSnapshot({
      pack: voxel,
      surface: 'voxel',
      reason: 'voxel-intent',
      studioMode: 'app',
      pinned: false,
      prev: first,
      now: 20,
    })
    assert.equal(second.surface, 'voxel')
    assert.equal(second.harnessId, 'official.voxel')
    assert.equal(second.previewHost, 'voxel')
    assert.equal(second.trail.length, 2)
    assert.equal(second.trail[1]?.reason, 'voxel-intent')
  })

  it('covers skin and scene preview hosts', () => {
    const skin = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.skin)!
    const scene = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.scene)!
    assert.equal(
      buildHarnessRunSnapshot({
        pack: skin,
        surface: 'skin',
        reason: 'skin',
        studioMode: 'skin',
        pinned: false,
      }).previewHost,
      'run-host-bridge',
    )
    assert.equal(
      buildHarnessRunSnapshot({
        pack: scene,
        surface: 'scene',
        reason: 'scene-preset',
        studioMode: 'scene',
        pinned: false,
      }).previewHost,
      'scene',
    )
  })

  it('records retired play, p3d, and draw packs as missing', () => {
    for (const surface of ['play', 'p3d', 'draw'] as const) {
      assert.equal(getOfficialHarnessPack(OFFICIAL_HARNESS_IDS[surface]), undefined)
      const snap = buildHarnessRunSnapshot({
        surface,
        reason: 'entry',
        pinned: false,
      })
      assert.equal(snap.surface, surface)
      assert.equal(snap.harnessId, '')
      assert.equal(snap.previewHost, 'module')
      assert.equal(snap.resolveOk, false)
      assert.equal(snap.trail.length, 1)
    }
  })

  it('keeps a failed resolve on the session snapshot', () => {
    const snap = buildHarnessRunSnapshot({
      surface: 'voxel',
      reason: 'voxel-intent',
      pinned: true,
      resolveOk: false,
      resolveReason: 'missing_pinned',
    })
    assert.equal(snap.resolveOk, false)
    assert.equal(snap.resolveReason, 'missing_pinned')
    assert.equal(snap.surface, 'voxel')
    assert.equal(snap.previewHost, 'voxel')
    assert.equal(snap.harnessId, '')
  })
})
