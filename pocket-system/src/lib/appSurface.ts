/** App surface: edit vs use, and workbench vs standalone presentation. */

export type AppSurfaceMode = 'use' | 'edit'
export type AppPresentation = 'workbench' | 'standalone'

export type AppSurface = {
  mode: AppSurfaceMode
  presentation: AppPresentation
}

export function showHostTopbar(surface: AppSurface): boolean {
  return surface.mode === 'edit'
}

export function showBottomNavForSurface(surface: AppSurface | null): boolean {
  if (!surface) return true
  if (surface.mode === 'edit') return true
  return surface.presentation === 'workbench'
}
