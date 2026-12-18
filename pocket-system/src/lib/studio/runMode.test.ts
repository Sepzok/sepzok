import { readStudioAgentRunSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { studioRunMode, studioSurface, studioSurfaceDecision } from './runMode.ts'
import { looksLikeVoxelWorldIntent } from './voxelIntent.ts'

describe('studioRunMode', () => {
  it('prefers skin over scene preset', () => {
    assert.equal(
      studioRunMode({ skinMode: true, presetId: 'sepzap-scene-studio' }),
      'skin',
    )
  })

  it('uses scene when the preset is the scene studio', () => {
    assert.equal(
      studioRunMode({ skinMode: false, presetId: 'sepzap-scene-studio' }),
      'scene',
    )
  })

  it('defaults to app', () => {
    assert.equal(studioRunMode({ skinMode: false }), 'app')
    assert.equal(studioRunMode({ skinMode: false, presetId: 'home-v1' }), 'app')
  })

  it('treats a retired page-studio preset as an ordinary app', () => {
    assert.equal(
      studioRunMode({ skinMode: false, presetId: 'pocket-page-studio' }),
      'app',
    )
  })

  it('maps Play and 3D entries to their surfaces', () => {
    assert.equal(studioSurface({ entry: 'play' }), 'play')
    assert.equal(studioSurface({ entry: 'p3d' }), 'p3d')
  })
})

describe('studioSurface voxel', () => {
  it('uses voxel when the app is already a world', () => {
    const decision = studioSurfaceDecision({
      files: { 'voxel.json': '{}' },
    })
    assert.equal(decision.surface, 'voxel')
    assert.equal(decision.reason, 'voxel-app')
  })

  it('uses voxel for palace-on-an-island intent', () => {
    const decision = studioSurfaceDecision({
      ideaText: '做一个宫殿小岛的方块世界',
    })
    assert.equal(decision.surface, 'voxel')
    assert.equal(decision.reason, 'voxel-intent')
  })

  it('does not treat tetris or Three.js as voxel', () => {
    assert.equal(looksLikeVoxelWorldIntent('方块下落'), false)
    assert.equal(looksLikeVoxelWorldIntent('七种方块'), false)
    assert.equal(
      studioSurfaceDecision({ ideaText: '用 three.js 做个方块下落' }).surface,
      'app',
    )
    assert.equal(
      studioSurfaceDecision({ ideaText: 'webgl-game-loop 做一个对抗' }).surface,
      'app',
    )
  })

  it('pins voxel when 方块世界 is selected and the host module is on', () => {
    const decision = studioSurfaceDecision({
      topicIds: ['voxel-world'],
      allowVoxel: true,
    })
    assert.equal(decision.surface, 'voxel')
    assert.equal(decision.reason, 'voxel-topic')
    assert.equal(
      studioSurfaceDecision({ topicIds: ['voxel-world'] }).surface,
      'app',
    )
    assert.equal(looksLikeVoxelWorldIntent('Voxel'), false)
    assert.equal(
      studioSurfaceDecision({
        ideaText: 'Voxel',
        topicIds: ['voxel-world'],
        allowVoxel: true,
      }).reason,
      'voxel-topic',
    )
  })

  it('live-resolves voxel from selected topic without pinning studioHarnessId', () => {
    const run = readStudioAgentRunSource()
    const live = readFileSync(new URL('./liveHarness.ts', import.meta.url), 'utf8')
    assert.match(run, /function liveHarnessTopicOpts/)
    assert.match(run, /\.\.\.liveHarnessTopicOpts\(hostRef\.current\)/)
    assert.match(run, /\.\.\.\(h\.surfaceAllow \?\? \{\}\)/)
    assert.match(run, /spreadSurfaceAllowOpt\(hostRef\.current\.surfaceAllow\)/)
    assert.match(live, /allowVoxel: input.allowVoxel/)
    assert.doesNotMatch(run, /studioHarnessId:\s*'official\.voxel'/)
  })
})
