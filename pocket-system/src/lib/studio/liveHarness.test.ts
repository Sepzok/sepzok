import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveLiveStudioHarness } from './liveHarness.ts'
import type { PocketApp } from '../../types.ts'

function app(over: Partial<PocketApp> = {}): PocketApp {
  return {
    id: 'a1',
    name: 'demo',
    description: '',
    icon: { kind: 'catalog', id: 'spark' },
    entry: 'index.html',
    files: {},
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    ...over,
  }
}

describe('resolveLiveStudioHarness', () => {
  it('snapshots every host surface for session details', () => {
    for (const surface of ['app', 'skin', 'scene', 'play', 'p3d', 'draw'] as const) {
      const resolved = resolveLiveStudioHarness({
        hostSurface: surface,
        app: app(),
      })
      assert.equal(resolved.decision.surface, surface)
      assert.equal(resolved.snapshot?.surface, surface)
      assert.equal(resolved.snapshot?.resolveOk, surface === 'app')
      if (surface !== 'app') {
        assert.equal(resolved.snapshot?.resolveReason, 'disabled')
      }
    }
  })

  it('snapshots voxel intent from an app host', () => {
    const resolved = resolveLiveStudioHarness({
      hostSurface: 'app',
      app: app(),
      ideaText: '做一个宫殿小岛的方块世界',
    })
    assert.equal(resolved.decision.surface, 'voxel')
    assert.equal(resolved.snapshot?.harnessId, 'official.voxel')
    assert.equal(resolved.snapshot?.previewHost, 'voxel')
    assert.equal(resolved.snapshot?.resolveOk, true)
  })

  it('snapshots voxel from the selected 方块世界 topic when the module is on', () => {
    const resolved = resolveLiveStudioHarness({
      hostSurface: 'app',
      app: app(),
      topicIds: ['voxel-world'],
      allowVoxel: true,
    })
    assert.equal(resolved.decision.reason, 'voxel-topic')
    assert.equal(resolved.snapshot?.harnessId, 'official.voxel')
    const off = resolveLiveStudioHarness({
      hostSurface: 'app',
      app: app(),
      topicIds: ['voxel-world'],
    })
    assert.equal(off.decision.surface, 'app')
  })
})
