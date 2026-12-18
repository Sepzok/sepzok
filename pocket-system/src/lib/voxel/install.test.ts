import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { PocketApp } from '../../types.ts'
import { VOXEL_META_FILE, voxelAppFromWorld } from './install.ts'

describe('voxelAppFromWorld', () => {
  it('keeps overlay html/css/js when saving a world onto an existing app', () => {
    const existing = {
      id: 'app-palace',
      name: '宫殿小岛',
      files: {
        [VOXEL_META_FILE]: '{}',
        'world.pvox': 'legacy',
        'index.html': '<html><body><p id="island-hud">宫殿小岛</p></body></html>',
        'styles.css': '#island-hud{position:absolute}',
        'main.js': 'sepzok.voxel.current()',
        'notes.md': 'not overlay',
      },
      entry: 'index.html',
      messages: [],
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
    } as unknown as PocketApp
    const next = voxelAppFromWorld(new Uint8Array([1, 2, 3, 4]), '方块世界', existing)
    assert.equal(next.id, 'app-palace')
    assert.equal(next.entry, 'index.html')
    assert.equal(next.files['index.html'], existing.files['index.html'])
    assert.equal(next.files['styles.css'], existing.files['styles.css'])
    assert.equal(next.files['main.js'], existing.files['main.js'])
    assert.equal(next.files['notes.md'], undefined)
    assert.equal(next.files['world.pvox'], undefined)
    assert.match(next.files[VOXEL_META_FILE] || '', /"format":"pvox"/)
  })

  it('does not invent overlay files for a bare world import', () => {
    const next = voxelAppFromWorld(new Uint8Array([9, 8, 7]), '沙岛', {
      id: 'app-bare',
      name: '沙岛',
      files: { [VOXEL_META_FILE]: '{}' },
      entry: VOXEL_META_FILE,
      messages: [],
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
    } as unknown as PocketApp)
    assert.equal(next.entry, VOXEL_META_FILE)
    assert.deepEqual(Object.keys(next.files).sort(), [VOXEL_META_FILE])
  })
})
