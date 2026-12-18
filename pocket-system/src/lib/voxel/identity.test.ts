import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  isVoxelWorldApp,
  requestsVoxelWorldCapability,
  voxelAppHasOverlay,
} from './identity.ts'

describe('isVoxelWorldApp', () => {
  it('is true for package, voxel.json, world.pvox, or sepzok-voxel+world', () => {
    assert.equal(isVoxelWorldApp({ packageKey: 'sepzok.voxel.world:isle:abc', files: {} }), true)
    assert.equal(isVoxelWorldApp({ files: { 'voxel.json': '{}' } }), true)
    assert.equal(isVoxelWorldApp({ files: { 'world.pvox': 'abc' } }), true)
    assert.equal(
      isVoxelWorldApp({
        files: { 'index.html': '<html></html>' },
        requestedCapabilities: [{ connectionId: 'sepzok-voxel', capabilities: ['world'] }],
      }),
      true,
    )
  })

  it('rejects empty, missing, unrelated, and case-mismatched capability requests', () => {
    assert.equal(isVoxelWorldApp({ files: { 'index.html': '<html></html>' } }), false)
    assert.equal(isVoxelWorldApp({ files: {}, requestedCapabilities: [] }), false)
    assert.equal(
      isVoxelWorldApp({
        files: {},
        requestedCapabilities: [{ connectionId: 'sepzok-voxel', capabilities: [] }],
      }),
      false,
    )
    assert.equal(
      isVoxelWorldApp({
        files: {},
        requestedCapabilities: [{ capabilities: ['world'] }],
      }),
      false,
    )
    assert.equal(
      isVoxelWorldApp({
        files: {},
        requestedCapabilities: [{ connectionId: 'sepzok-voxel', capabilities: ['WORLD'] }],
      }),
      false,
    )
    assert.equal(
      isVoxelWorldApp({
        files: {},
        requestedCapabilities: [{ connectionId: 'sepzap-play', capabilities: ['world'] }],
      }),
      false,
    )
    assert.equal(
      requestsVoxelWorldCapability({
        requestedCapabilities: [
          { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
          { connectionId: 'sepzok-voxel', capabilities: ['world'] },
        ],
      }),
      true,
    )
  })

  it('detects overlay files besides the world payload', () => {
    assert.equal(voxelAppHasOverlay({ files: { 'voxel.json': '{}' } }), false)
    assert.equal(
      voxelAppHasOverlay({ files: { 'voxel.json': '{}', 'index.html': '<html></html>' } }),
      true,
    )
  })
})
