import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { createEmptyApp } from '../db.ts'
import {
  isVoxelPreviewWorkspace,
  runVoxelPreviewCheck,
} from './voxelPreviewCheck.ts'
import { formatPreviewCheckContent } from './previewCheck.ts'

describe('voxel preview check', () => {
  it('treats official.voxel and world files as the voxel host', () => {
    assert.equal(
      isVoxelPreviewWorkspace({ harnessPackId: 'official.voxel' }),
      true,
    )
    assert.equal(
      isVoxelPreviewWorkspace({ files: { 'voxel.json': '{}' } }),
      true,
    )
    assert.equal(isVoxelPreviewWorkspace({ files: { 'index.html': '<p>' } }), false)
  })

  it('rejects a declared world with no overlay unless world.pvox exists', async () => {
    const result = await runVoxelPreviewCheck({
      files: { 'voxel.json': '{}' },
      entry: 'voxel.json',
      appId: 'test-voxel',
    })
    assert.equal(result.ok, false)
    assert.equal(result.previewHost, 'voxel')
    assert.match(result.bootError || '', /空白起始世界/)
    const baked = await runVoxelPreviewCheck({
      files: { 'world.pvox': 'x' },
      entry: 'world.pvox',
      appId: 'test-voxel-pvox',
    })
    assert.equal(baked.ok, true)
    assert.equal(baked.previewHost, 'voxel')
    assert.equal(baked.unsupported, undefined)
    const content = formatPreviewCheckContent(baked, 1, 3)
    assert.match(content, /previewHost=voxel/)
  })

  it('rejects empty starter overlay and HUD-only overlay on the voxel host', async () => {
    const starter = createEmptyApp('岛')
    const result = await runVoxelPreviewCheck({
      files: { ...starter.files, 'voxel.json': '{}' },
      entry: starter.entry,
      appId: 'test-voxel-starter',
      harnessPackId: 'official.voxel',
    })
    assert.equal(result.ok, false)
    assert.match(result.bootError || '', /空白起始世界/)
    const hud = await runVoxelPreviewCheck({
      files: {
        'voxel.json': '{}',
        'index.html': '<p class="wz-panel">落叶</p>',
        'main.js': 'document.querySelector(".wz-panel").textContent = "扫"',
      },
      entry: 'index.html',
      appId: 'test-voxel-hud',
    })
    assert.equal(hud.ok, false)
    assert.match(hud.bootError || '', /current\(\)/)
  })

  it('fails before a world is declared', async () => {
    const result = await runVoxelPreviewCheck({
      files: { 'index.html': '<p>x</p>' },
      entry: 'index.html',
      appId: 'test-app',
    })
    assert.equal(result.ok, false)
    assert.equal(result.previewHost, 'voxel')
    assert.match(result.bootError || '', /尚未声明/)
  })

  it('routes check_preview through the in-memory voxel stage, not a bare HTML run', () => {
    const gate = readFileSync(new URL('./tools/execute/gateTools.ts', import.meta.url), 'utf8')
    assert.match(gate, /isVoxelPreviewWorkspace/)
    assert.match(gate, /runVoxelPreviewCheck/)
    const voxel = readFileSync(new URL('./voxelPreviewCheck.ts', import.meta.url), 'utf8')
    assert.match(voxel, /voxelBridge: true/)
    assert.match(voxel, /bindVoxelStage/)
    assert.match(voxel, /files: overlayFiles/)
    assert.doesNotMatch(
      voxel,
      /runPreviewCheck\(\{[\s\S]*?files: options\.files/,
    )
  })
})
