import { isLegacyGamePackage } from './legacyGameKey.ts'
import { isDrawDocApp } from '../draw/identity.ts'
import { isVoxelWorldApp } from '../voxel/identity.ts'
import { isPlayerBuild } from './mode.ts'
import { needsOfficialCloudPlayer } from './capabilityFit.ts'
import type { PocketApp } from '../../types.ts'

type PackCandidate = Pick<
  PocketApp,
  'role' | 'presetId' | 'packageKey' | 'files'
> &
  Partial<Pick<PocketApp, 'requestedCapabilities'>>

function isHomeLike(
  app: Pick<PocketApp, 'role' | 'presetId'>,
): boolean {
  return app.role === 'home' || Boolean(app.presetId?.startsWith('home-'))
}

export function canPackLightAppApk(
  app: PackCandidate | null | undefined,
): boolean {
  if (!app) return false
  if (isHomeLike(app)) return false
  if (isLegacyGamePackage(app)) return false
  if (isDrawDocApp(app)) return false
  if (isVoxelWorldApp(app)) return false
  if (!app.files || typeof app.files !== 'object') return false
  if (Object.keys(app.files).length === 0) return false
  if (needsOfficialCloudPlayer(app)) return false
  return true
}

export function packLightAppApkBlockedReason(
  app: PackCandidate | null | undefined,
): string | null {
  if (!app) return 'not_found'
  if (isHomeLike(app)) return 'home'
  if (isLegacyGamePackage(app)) return 'play'
  if (isDrawDocApp(app)) return 'draw'
  if (isVoxelWorldApp(app)) return 'voxel'
  if (!app.files || Object.keys(app.files).length === 0) return 'empty'
  if (needsOfficialCloudPlayer(app)) return 'account'
  return null
}

export function shouldOfferPackLightAppApk(
  app: Pick<PocketApp, 'role' | 'presetId' | 'packageKey' | 'files'> | null | undefined,
  env: ImportMetaEnv = import.meta.env,
): boolean {
  if (isPlayerBuild(env)) return false
  if (!app) return false
  if (isHomeLike(app)) return false
  if (isLegacyGamePackage(app)) return false
  if (isDrawDocApp(app)) return false
  if (isVoxelWorldApp(app)) return false
  return true
}
