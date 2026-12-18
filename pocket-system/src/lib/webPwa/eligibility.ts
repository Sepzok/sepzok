import { isDrawDocApp } from '../draw/identity.ts'
import { isVoxelWorldApp } from '../voxel/identity.ts'
import type { PocketApp } from '../../types.ts'
import { isLegacyGamePackage } from '../player/legacyGameKey.ts'
import { isWebPwaOk } from './webPwaFit.ts'

function isHomeLike(
  app: Pick<PocketApp, 'role' | 'presetId'>,
): boolean {
  return app.role === 'home' || Boolean(app.presetId?.startsWith('home-'))
}

export function canExportStaticPwa(
  app: Pick<
    PocketApp,
    'role' | 'presetId' | 'packageKey' | 'files' | 'requestedCapabilities'
  > | null | undefined,
): boolean {
  return exportStaticPwaBlockedReason(app) === null
}

export function exportStaticPwaBlockedReason(
  app: Pick<
    PocketApp,
    'role' | 'presetId' | 'packageKey' | 'files' | 'requestedCapabilities'
  > | null | undefined,
): string | null {
  if (!app) return 'not_found'
  if (isHomeLike(app)) return 'home'
  if (isLegacyGamePackage(app)) return 'play'
  if (isDrawDocApp(app)) return 'draw'
  if (isVoxelWorldApp(app)) return 'voxel'
  if (!app.files || Object.keys(app.files).length === 0) return 'empty'
  const hasHtml = Object.keys(app.files).some((p) => /\.html?$/i.test(p))
  if (!hasHtml) return 'empty'
  if (!isWebPwaOk(app)) return 'web_tier'
  return null
}

export function shouldOfferExportStaticPwa(
  app: Pick<
    PocketApp,
    'role' | 'presetId' | 'packageKey' | 'files' | 'requestedCapabilities'
  > | null | undefined,
): boolean {
  if (!app) return false
  if (isHomeLike(app)) return false
  if (isLegacyGamePackage(app)) return false
  if (isDrawDocApp(app)) return false
  if (isVoxelWorldApp(app)) return false
  return true
}
