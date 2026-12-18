import { registerStudioPlugin as registerLightApp } from '../light-app/index.ts'
import { registerStudioPlugin as registerVoxelPreview } from '../voxel-preview/index.ts'

/** Composition root. A new package is one import and one call. */
export function installStudioPlugins(): void {
  registerLightApp()
  registerVoxelPreview()
}
