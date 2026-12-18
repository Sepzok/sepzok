/**
 * Light-app instance blocking diagnostics (F3).
 */
import type { CapabilityRequest, PocketApp } from '../../types.ts'
import { officialConnectionIdsEqual } from './officialConnectionIds.ts'
import { declaredRequestedCapabilities } from '../hostCapabilityDeclaration.ts'
import type { GatewayConnectionInfo, GatewayGrant } from '../gateway/types.ts'
import {
  areRequestedCapabilitiesGranted,
  isHostLocalCapabilityRequest,
  isOptionalHostConnection,
  resolveGrantTargets,
} from '../gateway/grantsCovered.ts'
import {
  isHostPluginApplied,
  isHostSpaceActive,
  listRegisteredHostPlugins,
  type HostRuntimeInput,
} from './context.ts'
import { hostSpacesForLightAppRuntime } from './lightAppCapabilityMap.ts'
import { HOST_SPACES } from './hostPlugins.ts'
import type { HostPluginBlockingReason } from './reconcile.ts'

export type GatewayGrantConfig = {
  connections: GatewayConnectionInfo[]
  grants: GatewayGrant[]
}

function desiredProvidesSpace(
  space: string,
  desired: Set<string>,
): boolean {
  return listRegisteredHostPlugins().some(
    (p) => desired.has(p.id) && p.provides.includes(space),
  )
}

function hostPluginForSpace(space: string): string | undefined {
  return listRegisteredHostPlugins().find((p) => p.provides.includes(space))?.id
}

function firstMissingGrant(
  appId: string,
  requests: CapabilityRequest[],
  config: GatewayGrantConfig,
): HostPluginBlockingReason | null {
  const principal = `app:${appId}`
  for (const req of requests) {
    if (isHostLocalCapabilityRequest(req)) continue
    let targets: string[]
    try {
      targets = resolveGrantTargets(req, config.connections)
    } catch {
      return { kind: 'missing_grant', connectionId: req.connectionId ?? req.provider ?? '?' }
    }
    for (const connectionId of targets) {
      const conn = config.connections.find((c) =>
        officialConnectionIdsEqual(c.id, connectionId),
      )
      if (
        isOptionalHostConnection(connectionId, requests) &&
        (!conn || conn.enabled === false)
      ) {
        continue
      }
      const caps = req.capabilities ?? []
      const covered = config.grants.some(
        (g) =>
          g.principal === principal &&
          officialConnectionIdsEqual(g.connectionId, connectionId) &&
          g.enabled !== false &&
          (!caps.length ||
            caps.every((c) => g.capabilities?.includes(c))),
      )
      if (!covered) return { kind: 'missing_grant', connectionId }
    }
  }
  return null
}

export function computeLightAppBlockingReason(
  app: Pick<PocketApp, 'id' | 'requestedCapabilities'> &
    Partial<Pick<PocketApp, 'files'>>,
  _input: HostRuntimeInput,
  desired: Set<string>,
  gateway?: GatewayGrantConfig | null,
): HostPluginBlockingReason | null {
  if (!isHostPluginApplied('light-app-runtime')) {
    return {
      kind: 'missing_host_plugin',
      pluginId: 'light-app-runtime',
      space: HOST_SPACES.lightApp,
    }
  }

  const requests = declaredRequestedCapabilities(app)
  const spaces = hostSpacesForLightAppRuntime(requests)
  for (const space of spaces) {
    if (space === HOST_SPACES.lightApp) continue
    if (isHostSpaceActive(space)) continue
    if (desiredProvidesSpace(space, desired)) continue
    const pluginId = hostPluginForSpace(space) ?? space
    return { kind: 'missing_host_plugin', pluginId, space }
  }

  // `optional` rows are asked on first use, so they never gate opening the app.
  const grantRequests = requests.filter(
    (req) => !isHostLocalCapabilityRequest(req) && !req.optional,
  )
  if (grantRequests.length) {
    if (!gateway) {
      return { kind: 'missing_grant', connectionId: 'gateway' }
    }
    if (
      !areRequestedCapabilitiesGranted(
        app.id,
        grantRequests,
        gateway,
      )
    ) {
      return (
        firstMissingGrant(app.id, grantRequests, gateway) ?? {
          kind: 'missing_grant',
          connectionId: grantRequests[0]?.connectionId ?? '?',
        }
      )
    }
  }

  const instanceId = `app:${app.id}`
  if (!desired.has(instanceId) && !isHostPluginApplied(instanceId)) {
    return { kind: 'runtime_inactive' }
  }

  return null
}
