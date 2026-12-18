import { addStudioPlugin } from '../lib/studio/studioPluginHost.ts'
import { attachVoxelPreview } from './activate.tsx'

export function registerStudioPlugin(): void {
  addStudioPlugin({
    id: 'voxel-preview',
    attach(host) {
      return attachVoxelPreview(host)
    },
    activate() {},
    deactivate() {},
  })
}
