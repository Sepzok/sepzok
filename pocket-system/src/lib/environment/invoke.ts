/**
 * Light-app action invoke.
 * Local creation, use, and management stay here and do not require node-mesh.
 * Peer calls go through the mesh bridge. Cloud catalog stays retired.
 */
import {
  invokeLightAppCapability,
  listLightAppCapabilities,
  type LightAppInvokeOk,
} from '../capability/lightAppInvoke.ts'
import { EnvironmentError } from './types.ts'
import { LOCAL_ENV_ID, parseEnvId, type EnvIdString } from './ids.ts'
import {
  invokePeerEnvironment,
  listMinePeerOrigins,
  listPeerBoundCapabilities,
  readMineDeviceSnapshot,
  setPeerInvokeTestHooks as setMeshPeerInvokeTestHooks,
  type EnvCapabilityRow,
  type EnvInvokeInput,
  type PeerInvokeResult,
  type PeerInvokeTestHooks,
} from '../meshBridge.ts'

export type { EnvCapabilityRow, EnvInvokeInput, PeerInvokeResult, PeerInvokeTestHooks }

export async function listBoundEnvironmentCapabilities(opts: {
  envId: EnvIdString | string
  localApps?: readonly import('../../types.ts').PocketApp[]
}): Promise<EnvCapabilityRow[]> {
  const parsed = parseEnvId(opts.envId)
  if (parsed.kind === 'local') {
    const caps = listLightAppCapabilities(opts.localApps ?? [])
    return caps.map((cap) => ({ ...cap, envId: LOCAL_ENV_ID }))
  }
  if (parsed.kind === 'peer') {
    return listPeerBoundCapabilities({ envId: opts.envId })
  }
  throw new EnvironmentError(
    'cloud_library_retired',
    '云端活目录已停用；请用本机或已认领的随造 peer',
  )
}

/**
 * Local catalog plus mine-peer rows already in the device snapshot.
 * Does not contact peers. Without node-mesh, only the local rows are returned.
 */
export async function listMergedMineEnvironmentCapabilities(opts: {
  localApps: readonly import('../../types.ts').PocketApp[]
}): Promise<EnvCapabilityRow[]> {
  const local = await listBoundEnvironmentCapabilities({
    envId: LOCAL_ENV_ID,
    localApps: opts.localApps,
  })
  const merged: EnvCapabilityRow[] = [...local]
  const seen = new Set(local.map((cap) => `${cap.envId}\0${cap.connectionId}\0${cap.name}`))
  const envByOrigin = new Map(listMinePeerOrigins().map((peer) => [peer.origin, peer.envId]))
  for (const device of readMineDeviceSnapshot()) {
    if (!device.online) continue
    const envId = envByOrigin.get(device.origin)
    if (!envId) continue
    for (const pkg of device.actions) {
      const names = [...pkg.actions, ...pkg.ports]
      for (const name of names) {
        const row: EnvCapabilityRow = {
          connectionId: `pkg:${pkg.packageKey}`,
          connectionLabel: pkg.name,
          name,
          type: 'light-app',
          readOnly: false,
          confirmRequired: false,
          description: name,
          inputSchema: { type: 'object', additionalProperties: true },
          envId,
        }
        const key = `${row.envId}\0${row.connectionId}\0${row.name}`
        if (seen.has(key)) continue
        seen.add(key)
        merged.push(row)
      }
    }
  }
  return merged
}

export async function invokeInEnvironment(
  input: EnvInvokeInput,
): Promise<LightAppInvokeOk | PeerInvokeResult | { ok: true; kind: 'cloud'; packageKey: string }> {
  const envRaw = input.envId?.trim() || LOCAL_ENV_ID
  const parsed = parseEnvId(envRaw)
  const packageKey = input.packageKey.trim()
  const actionId = input.actionOrPortId.trim()
  if (!packageKey || !actionId) {
    throw new EnvironmentError('bad_invoke', 'packageKey and actionOrPortId required')
  }
  if (parsed.kind === 'local') {
    return invokeLightAppCapability({
      apps: input.apps,
      connectionId:
        packageKey.startsWith('pkg:') || packageKey.startsWith('light:')
          ? packageKey
          : `pkg:${packageKey}`,
      name: actionId,
      arguments: input.payload,
    })
  }
  if (parsed.kind === 'peer') return invokePeerEnvironment(input)
  throw new EnvironmentError('cloud_library_retired', '官方活目录已停用')
}

export function setPeerInvokeTestHooks(hooks: PeerInvokeTestHooks | null): void {
  setMeshPeerInvokeTestHooks(hooks)
}
