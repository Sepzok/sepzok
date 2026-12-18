import type { PocketApp } from '../../../types.ts'
import { studioSurface } from '../../studio/runMode.ts'
import { assertSurfaceMapAllowed } from './resolve.ts'
import type { StudioHarnessPack, StudioHarnessSurface } from './types.ts'

export function canAssignHarness(app: {
  role?: string
  presetId?: string
}): boolean {
  if (app.role === 'home') return false
  if (app.presetId?.startsWith('home-')) return false
  return true
}

export function surfaceForApp(
  app: Pick<PocketApp, 'presetId'> &
    Partial<Pick<PocketApp, 'files' | 'requestedCapabilities' | 'packageKey'>>,
): StudioHarnessSurface {
  return studioSurface({
    presetId: app.presetId,
    files: app.files,
    requestedCapabilities: app.requestedCapabilities,
    packageKey: app.packageKey,
  })
}

export function packsForSurface(
  surface: StudioHarnessSurface,
  packs: StudioHarnessPack[],
  disabledIds: readonly string[],
): StudioHarnessPack[] {
  return packs.filter((pack) => {
    if (disabledIds.includes(pack.id)) return false
    return assertSurfaceMapAllowed(surface, pack)
  })
}

export function pinFitsApp(
  pack: StudioHarnessPack,
  app: { role?: string; presetId?: string },
): boolean {
  if (!canAssignHarness(app)) return false
  return assertSurfaceMapAllowed(surfaceForApp(app), pack)
}

export function appsPinnedTo<T extends { studioHarnessId?: string }>(
  apps: readonly T[],
  packId: string,
): T[] {
  return apps.filter((app) => app.studioHarnessId === packId)
}

export function withStudioHarnessPin<T extends { studioHarnessId?: string }>(
  app: T,
  packId: string | undefined,
): T {
  const next = packId?.trim() || undefined
  if ((app.studioHarnessId || undefined) === next) return app
  if (!next) {
    const { studioHarnessId: _drop, ...rest } = app
    return rest as T
  }
  return { ...app, studioHarnessId: next }
}
