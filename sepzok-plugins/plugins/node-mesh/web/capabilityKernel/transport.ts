/**
 * The only module that may call nativeHostCapabilityRpc.
 * Callers go through the pipeline in hostCapabilityMesh / moduleHostRpc.
 */
import {
  isOpenAppReplicaAvailable,
  replicaHostCapability,
  nativeReplicaAction,
} from '../../../../src/lib/replicaBridge.ts'
import {
  getHostCapabilityMeshTestHooks,
  type MeshAdvert,
  type MeshEnvelope,
} from './meshState.ts'
import { rewriteHostCapabilitySlot } from '../hostCapabilitySlotIds.ts'

function unwrap(res: {
  ok?: boolean
  status?: number
  body?: Record<string, unknown>
}): MeshEnvelope {
  const wrapped = res.body || {}
  const innerOk = wrapped.ok
  const innerStatus = wrapped.status
  const innerBody = wrapped.body
  if (typeof innerOk === 'boolean') {
    return {
      ok: innerOk,
      status: Number(innerStatus || 200),
      body: (innerBody && typeof innerBody === 'object'
        ? (innerBody as Record<string, unknown>)
        : wrapped) as Record<string, unknown>,
    }
  }
  return {
    ok: res.ok === true,
    status: Number(res.status || 200),
    body: wrapped as Record<string, unknown>,
  }
}

export async function transportFetchPeerSlots(
  origin: string,
): Promise<MeshAdvert[]> {
  const hooks = getHostCapabilityMeshTestHooks()
  if (!isOpenAppReplicaAvailable() && !hooks.forceReplica) {
    throw new Error('replica unavailable')
  }
  const res = await replicaHostCapability('hostCapabilities', {
    peer_origin: origin,
  })
  const slots = res.body.slots
  if (!Array.isArray(slots)) return []
  const out: MeshAdvert[] = []
  for (const row of slots) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    const slot = rewriteHostCapabilitySlot(String(r.slot || ''))
    if (!slot) continue
    out.push({
      slot,
      ready: r.ready === true,
      ...(typeof r.busy === 'boolean' ? { busy: r.busy } : {}),
      ...(typeof r.detail === 'string' ? { detail: r.detail } : {}),
    })
  }
  return out
}

export async function transportHostRpc(opts: {
  peerOrigin: string
  slot: string
  method: string
  body?: Record<string, unknown>
  deviceName?: string
  forceReplica?: boolean
}): Promise<MeshEnvelope> {
  const hooks = getHostCapabilityMeshTestHooks()
  let env: MeshEnvelope
  if (hooks.hostRpc) {
    env = hooks.hostRpc({
      peerOrigin: opts.peerOrigin,
      slot: opts.slot,
      method: opts.method,
      body: opts.body ?? {},
    })
  } else if (
    !isOpenAppReplicaAvailable() &&
    !hooks.forceReplica &&
    !opts.forceReplica
  ) {
    env = {
      ok: false,
      status: 503,
      body: { error: 'replica unavailable', code: 'peer_unreachable' },
    }
  } else {
    try {
      const res = await replicaHostCapability('hostRpc', {
        peer_origin: opts.peerOrigin,
        slot: opts.slot,
        method: opts.method,
        body: opts.body ?? {},
      })
      env = unwrap(res)
    } catch (err) {
      env = {
        ok: false,
        status: 502,
        body: {
          error: err instanceof Error ? err.message : String(err),
          code: 'host_rpc_failed',
        },
      }
    }
  }
  return env
}

export async function transportHostSession(opts: {
  peerOrigin: string
  op: 'open' | 'close' | 'status'
  slot?: string
  sessionId?: string
  body?: Record<string, unknown>
  deviceName?: string
}): Promise<MeshEnvelope> {
  const hooks = getHostCapabilityMeshTestHooks()
  const slot = opts.slot || ''
  if (!slot) {
    return {
      ok: false,
      status: 400,
      body: { error: 'missing slot', code: 'unknown_slot' },
    }
  }
  if (hooks.hostRpc && opts.op === 'open') {
    return hooks.hostRpc({
      peerOrigin: opts.peerOrigin,
      slot,
      method: `hostSession.${opts.op}`,
      body: opts.body ?? {},
    })
  }
  if (!isOpenAppReplicaAvailable() && !hooks.forceReplica) {
    return {
      ok: false,
      status: 503,
      body: { error: 'replica unavailable', code: 'peer_unreachable' },
    }
  }
  let env: MeshEnvelope
  try {
    const res = await replicaHostCapability('hostSession', {
      peer_origin: opts.peerOrigin,
      op: opts.op,
      slot: opts.slot,
      sessionId: opts.sessionId,
      ...(opts.body || {}),
    })
    env = unwrap(res)
  } catch (err) {
    env = {
      ok: false,
      status: 502,
      body: {
        error: err instanceof Error ? err.message : String(err),
        code: 'host_session_failed',
      },
    }
  }
  return env
}

/** Declared app action on a mine peer. The only caller of nativeReplicaAction. */
export async function transportPeerAction(opts: {
  peerOrigin: string
  packageKey: string
  actionOrPortId: string
  payload?: unknown
}): Promise<MeshEnvelope> {
  const hooks = getHostCapabilityMeshTestHooks()
  if (!isOpenAppReplicaAvailable() && !hooks.forceReplica) {
    return {
      ok: false,
      status: 503,
      body: { error: 'replica unavailable', code: 'peer_unreachable' },
    }
  }
  try {
    const res = await nativeReplicaAction(opts)
    return unwrap(res)
  } catch (err) {
    return {
      ok: false,
      status: 502,
      body: {
        error: err instanceof Error ? err.message : String(err),
        code: 'host_rpc_failed',
      },
    }
  }
}
