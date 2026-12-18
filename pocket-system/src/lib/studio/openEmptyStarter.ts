import type { PocketApp } from '../../types.ts'
import { isDrawDocApp } from '../draw/identity.ts'
import { isVoxelWorldApp } from '../voxel/identity.ts'
import { isEmptyStarterApp } from './emptyStarter.ts'

function isHomeLikeApp(
  app: Pick<PocketApp, 'role' | 'presetId'>,
): boolean {
  return app.role === 'home' || Boolean(app.presetId?.startsWith('home-'))
}

/** Open-to-use should not run a blank starter page; send it to Studio. */
export function shouldOpenEmptyStarterInStudio(
  app: Pick<
    PocketApp,
    'role' | 'presetId' | 'packageKey' | 'files' | 'requestedCapabilities'
  > | null | undefined,
): boolean {
  if (!app) return false
  if (isHomeLikeApp(app)) return false
  if (isDrawDocApp(app)) return false
  if (isVoxelWorldApp(app)) return false
  return isEmptyStarterApp(app.files)
}
