/**
 * Peer half of environment invoke. Local and retired cloud stay in the core entry.
 */
import { LightAppInvokeError } from '../../../src/lib/capability/lightAppInvokeError.ts'
import { isOpenAppReplicaAvailable } from '../../../src/lib/replicaBridge.ts'
import { parseEnvId, type EnvIdString } from '../../../src/lib/environment/ids.ts'
import { EnvironmentError } from '../../../src/lib/environment/types.ts'
import type {
  EnvCapabilityRow,
  EnvInvokeInput,
  PeerInvokeResult,
  PeerInvokeTestHooks,
} from '../../../src/lib/meshBridge.ts'
import {
  INLINE_DELIVERY_MAX_BYTES,
  readMineDeviceSnapshot,
  recordCapabilityUse,
  transportPeerAction,
  type DeliveryReceipt,
  type InvocationState,
} from './capabilityKernel/index.ts'
import { listEnvironmentCatalog } from './catalog.ts'
import { assertMinePeerOrigin } from './mineCapabilities.ts'

let peerInvokeTestHooks: PeerInvokeTestHooks = {}

export function setPeerInvokeTestHooks(hooks: PeerInvokeTestHooks | null): void {
  peerInvokeTestHooks = hooks ?? {}
}

export async function listPeerBoundCapabilities(opts: {
  envId: EnvIdString | string
}): Promise<EnvCapabilityRow[]> {
  const parsed = parseEnvId(opts.envId)
  if (parsed.kind !== 'peer') {
    throw new EnvironmentError('bad_env', 'peer catalog requires a peer env')
  }
  const envId = `peer:${parsed.bondId}` as EnvIdString
  const rows = await listEnvironmentCatalog(envId)
  const out: EnvCapabilityRow[] = []
  for (const row of rows) {
    const actions = row.actions ?? []
    const ports = row.ports ?? []
    for (const action of actions) {
      out.push({
        connectionId: `pkg:${row.packageKey}`,
        connectionLabel: row.name,
        name: action,
        type: 'light-app',
        readOnly: false,
        confirmRequired: false,
        description: action,
        inputSchema: { type: 'object', additionalProperties: true },
        envId,
      })
    }
    for (const port of ports) {
      out.push({
        connectionId: `pkg:${row.packageKey}`,
        connectionLabel: row.name,
        name: port,
        type: 'light-app',
        readOnly: false,
        confirmRequired: false,
        description: port,
        inputSchema: { type: 'object', additionalProperties: true },
        envId,
      })
    }
  }
  return out
}

export async function invokePeerEnvironment(input: EnvInvokeInput): Promise<PeerInvokeResult> {
  const parsed = parseEnvId(input.envId ?? '')
  if (parsed.kind !== 'peer') {
    throw new EnvironmentError('bad_env', 'peer invoke requires a peer env')
  }
  const packageKey = input.packageKey.trim()
  const actionId = input.actionOrPortId.trim()
  const bondId = assertMinePeerOrigin(parsed.bondId)
  const envId = `peer:${bondId}` as EnvIdString
  const snap = readMineDeviceSnapshot().find((row) => row.origin === bondId)
  if (!snap?.online) {
    throw new EnvironmentError('target_not_ready', '目标设备不在就绪名单')
  }
  const allowed = snap.actions.some(
    (pkg) =>
      (pkg.packageKey === packageKey || `pkg:${pkg.packageKey}` === packageKey) &&
      (pkg.actions.includes(actionId) || pkg.ports.includes(actionId)),
  )
  if (!allowed) {
    throw new LightAppInvokeError({
      code: 'not_found',
      connectionId: `pkg:${packageKey}`,
      name: actionId,
      message: `对端未暴露动作：${actionId}`,
    })
  }
  if (!isOpenAppReplicaAvailable() && !peerInvokeTestHooks.forceAvailable) {
    throw new EnvironmentError('peer_unreachable', `peer invoke requires paired replica: ${bondId}`)
  }
  const started = Date.now()
  const invocationId = `act_${started.toString(36)}`
  let resultBody: Record<string, unknown> | undefined
  if (peerInvokeTestHooks.invoke) {
    const hooked = await peerInvokeTestHooks.invoke({
      peerOrigin: bondId,
      packageKey,
      actionOrPortId: actionId,
      payload: input.payload ?? {},
    })
    if (hooked && typeof hooked === 'object') resultBody = hooked
  } else {
    const env = await transportPeerAction({
      peerOrigin: bondId,
      packageKey,
      actionOrPortId: actionId,
      payload: input.payload ?? {},
    })
    if (!env.ok) {
      recordCapabilityUse({
        slot: actionId,
        deviceName: snap.name,
        state: 'failed',
        ms: Date.now() - started,
      })
      throw new EnvironmentError(
        typeof env.body.code === 'string' ? env.body.code : 'host_rpc_failed',
        typeof env.body.error === 'string' ? env.body.error : '对端动作调用失败',
      )
    }
    resultBody = env.body
  }
  const result =
    resultBody && resultBody.result && typeof resultBody.result === 'object'
      ? (resultBody.result as Record<string, unknown>)
      : null
  const state: InvocationState = result ? 'delivered' : 'running'
  let receipt: DeliveryReceipt | undefined
  if (result) {
    const encoded = JSON.stringify(result)
    receipt = {
      homeEnv: envId,
      shape: encoded.length <= INLINE_DELIVERY_MAX_BYTES ? 'inline' : 'file',
      handle: '',
      contentType: 'application/json',
      bytes: encoded.length,
    }
  }
  recordCapabilityUse({
    slot: actionId,
    deviceName: snap.name,
    state,
    ms: Date.now() - started,
  })
  return {
    ok: true,
    kind: 'peer',
    packageKey,
    envId,
    invocationId,
    state,
    receipt,
  }
}
