import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { findStudioCapabilityIdLeaks } from './lib/studio-capability-id-leaks.mjs'

describe('findStudioCapabilityIdLeaks', () => {
  it('flags voxel in a studio view and ignores tests and AppRouter', () => {
    const leaks = findStudioCapabilityIdLeaks([
      { rel: 'src/views/studio/view/useStudioHud.tsx', text: 'const voxelFoo = 1' },
      { rel: 'src/views/studio/view/useStudioHud.test.ts', text: 'voxelFoo' },
      { rel: 'src/app/AppRouter.tsx', text: 'isHostModuleEnabled("voxel")' },
      { rel: 'src/views/StudioView.tsx', text: 'export function StudioView() {}' },
    ])
    assert.deepEqual(leaks, ['src/views/studio/view/useStudioHud.tsx'])
  })

  it('flags BaseChatPage when the id appears', () => {
    const leaks = findStudioCapabilityIdLeaks([
      {
        rel: 'src/components/BaseChatPage.tsx',
        text: 'if (surface === "voxel") {}',
      },
    ])
    assert.deepEqual(leaks, ['src/components/BaseChatPage.tsx'])
  })
})
