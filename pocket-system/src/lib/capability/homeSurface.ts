/**
 * Active home surface — single routing truth from reconciled ui.home inject.
 * Persisted home plugin id is only used before the runtime has applied a provider.
 */
import { injectHostSpace } from './context.ts'
import { HOST_SPACES } from './hostPlugins.ts'
import { loadHomePluginId } from '../hostHome.ts'
import type { HomePresetId } from '../../types.ts'

export type ActiveHomeSurface =
  | { kind: 'react'; pluginId: 'home-in-use' }
  | { kind: 'iframe'; pluginId: string; presetId: HomePresetId }

function presetIdFromPluginId(id: string): HomePresetId | null {
  if (/^home-v[1-6]$/.test(id)) return id as HomePresetId
  return null
}

export function resolveActiveHomeSurface(): ActiveHomeSurface {
  const surface = injectHostSpace<{
    kind?: 'react' | 'iframe'
    presetId?: HomePresetId
    id?: string
  }>(HOST_SPACES.uiHome)

  if (surface?.kind === 'iframe') {
    const presetId = surface.presetId ?? presetIdFromPluginId(surface.id ?? '')
    if (presetId) {
      return {
        kind: 'iframe',
        pluginId: surface.id ?? presetId,
        presetId,
      }
    }
  }

  if (surface?.kind === 'react') {
    return { kind: 'react', pluginId: 'home-in-use' }
  }

  const persisted = loadHomePluginId()
  const presetId = presetIdFromPluginId(persisted)
  if (presetId) {
    return { kind: 'iframe', pluginId: persisted, presetId }
  }
  return { kind: 'react', pluginId: 'home-in-use' }
}

export function isHomeInUseEditorialHeaderActive(): boolean {
  return Boolean(
    injectHostSpace<{ style?: string }>(HOST_SPACES.uiHomeHeader)?.style ===
      'editorial',
  )
}
