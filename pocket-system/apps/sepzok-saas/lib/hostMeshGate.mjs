/**
 * Callee gate for host mesh and module slots.
 * Product slot names stay in registry-v2.json. This file only reads rows.
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const registry = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '../../../plugins/node-mesh/web/capabilityKernel/registry-v2.json'),
    'utf8',
  ),
)

export function normalizeOrigin(origin) {
  return String(origin || '').trim().replace(/\/+$/, '')
}

export function deviceRow(id) {
  return registry.rows.find((row) => row.id === id) || null
}

/**
 * @param {object | null} row
 * @param {object} call
 */
export function capabilityVerdict(row, call) {
  if (call.role === 'none') return 'unauthorized'
  if (call.role !== 'peer' || !call.inMineCircle) return 'forbidden'
  if (!row) return 'unknown_slot'
  const shareOk = shareAllows(row.shareClass, call)
  if (!shareOk) return 'share_disabled'
  if (call.method === 'open') {
    return row.transport === 'session' ? 'allow' : 'bad_session'
  }
  const free = Array.isArray(row.sessionFreeMethods) && row.sessionFreeMethods.includes(call.method)
  if (row.consent === 'none' || free) return 'allow'
  const session = call.session
  if (!session || session.closed || session.slot !== row.id) return 'bad_session'
  if (normalizeOrigin(session.peerOrigin) !== normalizeOrigin(call.callerPeerOrigin)) {
    return 'peer_mismatch'
  }
  if (!session.consented) return 'consent_required'
  return 'allow'
}

function shareAllows(shareClass, call) {
  if (shareClass === 'compute') return call.share?.allowCompute === true
  if (shareClass === 'sensor') return call.share?.allowSensors === true
  if (shareClass === 'session') return call.share?.allowSession === true
  if (shareClass === 'module') return call.moduleInstalled === true
  if (shareClass === 'app') return call.appDeclared === true
  return false
}

/** Circle layer kept for callers that only know role and circle membership. */
export function hostMeshCircleVerdict(ctx) {
  return capabilityVerdict(
    {
      id: 'circle',
      shareClass: 'compute',
      consent: 'none',
      sessionFreeMethods: [],
      delivery: 'initiator',
      transport: 'rpc',
      route: 'localFirst',
      blobFields: [],
    },
    {
      role: ctx.role,
      inMineCircle: ctx.inMineCircle,
      method: 'run',
      share: { allowCompute: true, allowSensors: true, allowSession: true },
      session: null,
      callerPeerOrigin: '',
      moduleInstalled: false,
      appDeclared: false,
    },
  )
}
