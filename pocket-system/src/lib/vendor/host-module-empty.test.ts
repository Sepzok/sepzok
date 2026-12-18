import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import * as empty from './host-module-empty.ts'

/**
 * Commercial / VITE_HOST_MODULES=0 aliases sepzok-voxel/* and sepzok-draw/*
 * to this file. Static imports (bridgeHost → chunkKey) must resolve.
 */
describe('host-module-empty named exports', () => {
  it('exports voxel symbols used by bridgeHost', () => {
    assert.equal(typeof empty.chunkKey, 'function')
    assert.equal(typeof empty.meshChunk, 'function')
    assert.equal(typeof empty.raycast, 'function')
    assert.equal(typeof empty.VoxelWorld, 'function')
    assert.equal(empty.chunkKey(1, 2, 3), '0,0,0')
  })

  it('exports draw / agent / shell stubs used at boot edges', () => {
    assert.equal(typeof empty.VoxelAgent, 'function')
    assert.equal(typeof empty.generateIsland, 'function')
    assert.equal(typeof empty.inspectPvox, 'function')
    assert.equal(typeof empty.parseDrawDoc, 'function')
    assert.equal(typeof empty.DrawShell, 'function')
    assert.equal(typeof empty.VoxelShell, 'function')
  })
})
