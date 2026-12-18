import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createEmptyApp } from '../db.ts'
import {
  describeStudioSurface,
  getStudioSurfaceAllow,
  spreadSurfaceAllowOpt,
  surfaceAllowEnabled,
} from './surfaceAllowance.ts'

describe('surfaceAllowance', () => {
  it('reads the host module flag into an opaque allow object', () => {
    const allow = getStudioSurfaceAllow()
    assert.equal(typeof allow.allowVoxel, 'boolean')
    assert.equal(surfaceAllowEnabled(allow), allow.allowVoxel)
    assert.equal(surfaceAllowEnabled(undefined), false)
    assert.deepEqual(
      spreadSurfaceAllowOpt({ allowVoxel: true }),
      { allowVoxel: true },
    )
    assert.deepEqual(spreadSurfaceAllowOpt({ allowVoxel: false }), {})
  })

  it('marks empty starter voxel apps as finish-blocked when allowed', () => {
    const app = createEmptyApp('测试应用')
    const withMeta = {
      ...app,
      files: { ...app.files, 'voxel.json': '{}' },
    }
    const blocked = describeStudioSurface(withMeta, null, { allowVoxel: true })
    assert.equal(blocked.surface, 'voxel')
    assert.equal(blocked.hidesCreateGuide, true)
    assert.equal(blocked.finishBlocked, true)

    const built = describeStudioSurface(
      {
        ...withMeta,
        files: { ...withMeta.files, 'world.pvox': 'x' },
      },
      null,
      { allowVoxel: true },
    )
    assert.equal(built.surface, 'voxel')
    assert.equal(built.finishBlocked, false)
  })
})

