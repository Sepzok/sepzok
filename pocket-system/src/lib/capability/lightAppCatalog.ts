/**
 * Static catalog rows for library light apps (no runtime register).
 */
import type { PocketApp } from '../../types.ts'
import type { HostRuntimeInput } from './context.ts'
import { isHostPluginApplied } from './context.ts'
import { computeDesiredHostPlugins } from './reconcile.ts'
import { HOST_SPACES } from './hostPlugins.ts'
import type { HostPluginManageRow, HostPluginRuntimeStatus } from './hostPluginCatalog.ts'
import {
  hostSpacesForLightAppRuntime,
  lightAppInstancePluginId,
  lightAppPortSpace,
} from './lightAppCapabilityMap.ts'
import {
  computeLightAppBlockingReason,
  type GatewayGrantConfig,
} from './lightAppBlocking.ts'

function runtimeStatusForApp(
  appId: string,
  _input: HostRuntimeInput,
  desired: Set<string>,
): HostPluginRuntimeStatus {
  const id = lightAppInstancePluginId(appId)
  if (isHostPluginApplied(id)) return 'applied'
  if (desired.has(id)) return 'ready'
  if (!isHostPluginApplied('light-app-runtime')) return 'pending'
  return 'pending'
}

export function buildLightAppCatalogRows(
  apps: PocketApp[],
  input: HostRuntimeInput,
  gateway?: GatewayGrantConfig | null,
): HostPluginManageRow[] {
  const desired = computeDesiredHostPlugins(input)
  const runtimeActiveId = [...desired].find((id) => id.startsWith('app:'))
  return apps
    .filter((app) => !app.archivedAt && app.role !== 'home')
    .map((app, index) => {
      const id = lightAppInstancePluginId(app.id)
      const provides =
        app.ports
          ?.filter((p) => p.direction === 'output')
          .map((p) => lightAppPortSpace(app.id, p.id)) ?? []
      const injectRequired = hostSpacesForLightAppRuntime(
        app.requestedCapabilities,
      )
      const runtimeStatus =
        runtimeActiveId === id
          ? runtimeStatusForApp(app.id, input, desired)
          : 'pending'
      const blockingReason =
        runtimeStatus === 'pending' || runtimeActiveId === id
          ? computeLightAppBlockingReason(app, input, desired, gateway) ??
            undefined
          : undefined
      return {
        id,
        kind: 'light-app-instance',
        layer: 'L1',
        groupId: 'light-apps',
        groupTitleKey: 'settings.hostPlugins.group.lightApps',
        groupOrder: 15,
        order: 100 + index,
        parentId: 'light-app-runtime',
        dependsOn: ['light-app-runtime'],
        tier: 'variant',
        displayTitle: app.name,
        titleKey: 'settings.hostPlugin.lightAppInstance.title',
        summaryKey: app.packageKey
          ? 'settings.hostPlugin.lightAppInstance.summaryWithKey'
          : 'settings.hostPlugin.lightAppInstance.summary',
        summaryParams: app.packageKey
          ? { name: app.name, packageKey: app.packageKey }
          : { name: app.name },
        manageMode: 'core',
        runtimeStatus,
        blockingReason,
        provides,
        injectRequired,
        injectOptional: [],
        contributions: [],
        source: 'runtime',
        hostImpact: [
          ...provides.map((space) => ({ kind: 'provides' as const, space })),
          ...injectRequired.map((space) => ({
            kind: 'consumes' as const,
            space,
            optional: space === HOST_SPACES.lightApp,
          })),
        ],
      } satisfies HostPluginManageRow
    })
}
