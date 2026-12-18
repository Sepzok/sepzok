/**
 * RunView-scoped light-app instance plugins (runtime register only).
 */
import { resolveFiber } from './hostPluginState.ts'
import type { PocketApp } from '../../types.ts'
import {
  getRegisteredHostPlugin,
  registerHostPlugin,
  unregisterHostPlugin,
} from './context.ts'
import { collectHostRuntimeInput } from './input.ts'
import { isHostPluginApplied } from './context.ts'
import { reconcileHostPlugins } from './reconcile.ts'
import { HOST_SPACES } from './hostPlugins.ts'
import {
  hostSpacesForLightAppRuntime,
  lightAppInstancePluginId,
  lightAppPortSpace,
} from './lightAppCapabilityMap.ts'

let activeLightAppInstanceId: string | null = null

export function syncLightAppInstancePlugin(app: PocketApp): void {
  const id = lightAppInstancePluginId(app.id)
  if (activeLightAppInstanceId && activeLightAppInstanceId !== id) {
    clearLightAppInstancePlugin()
  }
  activeLightAppInstanceId = id
  if (getRegisteredHostPlugin(id)) {
    reconcileHostPlugins(collectHostRuntimeInput())
    return
  }
  const outputPorts =
    app.ports?.filter((p) => p.direction === 'output').map((p) => p.id) ?? []
  const provides = [
    ...outputPorts.map((portId) => lightAppPortSpace(app.id, portId)),
  ]
  const requires = hostSpacesForLightAppRuntime(app.requestedCapabilities)
  registerHostPlugin({
    resolveState: resolveFiber,
    id,
    kind: 'light-app-instance',
    space: HOST_SPACES.lightApp,
    provides,
    requires,
    layer: 'L1',
    titleKey: 'settings.hostPlugin.lightAppInstance.title',
    summaryKey: 'settings.hostPlugin.lightAppInstance.summary',
    catalog: {
      groupId: 'light-apps',
      parentId: 'light-app-runtime',
      tier: 'hidden',
      manageMode: 'core',
    },
    settingsVisible: false,
    source: 'runtime',
    ready: () => isHostPluginApplied('light-app-runtime'),
  })
  reconcileHostPlugins(collectHostRuntimeInput())
}

export function clearLightAppInstancePlugin(): void {
  if (!activeLightAppInstanceId) return
  unregisterHostPlugin(activeLightAppInstanceId)
  activeLightAppInstanceId = null
  reconcileHostPlugins(collectHostRuntimeInput())
}

export function resetLightAppInstanceForTests(): void {
  activeLightAppInstanceId = null
}
