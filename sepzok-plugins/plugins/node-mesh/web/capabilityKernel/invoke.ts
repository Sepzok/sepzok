/**
 * Single caller entry. Local results call the local executor and skip
 * the gate, transport, and journal. Peer results are the only journal writes.
 */
import type { CapabilityRow, DeliveryReceipt, GateVerdict, InvocationState } from './contract.ts'
import { receiptFromRow, recordCapabilityUse, spillOversizedBlobs } from './delivery.ts'
import { routeCapability, type HostMeshResolve, type RouteCandidate } from './route.ts'
import { transportHostRpc, transportHostSession } from './transport.ts'

const DENIED: ReadonlySet<string> = new Set([
  'unauthorized',
  'forbidden',
  'unknown_slot',
  'share_disabled',
  'consent_required',
  'bad_session',
  'peer_mismatch',
])

export type CapabilityInvokeResult = {
  state: InvocationState
  status: number
  receipt: DeliveryReceipt | null
  body: Record<string, unknown>
  code?: string
  route: HostMeshResolve
}

export type LocalCapabilityExec = () => Promise<{
  ok: boolean
  status: number
  body: Record<string, unknown>
}>

function findRow(rows: readonly CapabilityRow[], id: string): CapabilityRow | undefined {
  return rows.find((row) => row.id === id)
}

function homeEnvFor(
  row: CapabilityRow,
  peerOrigin: string | undefined,
  body: Record<string, unknown>,
): string {
  if (row.delivery === 'initiator') return 'local'
  if (row.delivery === 'chosen' && typeof body.homeEnv === 'string' && body.homeEnv) {
    return body.homeEnv
  }
  return peerOrigin ? `peer:${peerOrigin}` : 'local'
}

function deniedCode(body: Record<string, unknown>): GateVerdict | null {
  const code = typeof body.code === 'string' ? body.code : ''
  if (DENIED.has(code)) return code as GateVerdict
  return null
}

export async function invokeCapability(input: {
  rows: readonly CapabilityRow[]
  id: string
  method: string
  body?: Record<string, unknown>
  /** Already chosen device. Omitted means the row's route decides. */
  target?: string
  localExec?: LocalCapabilityExec
}): Promise<CapabilityInvokeResult> {
  const row = findRow(input.rows, input.id)
  if (!row) {
    return {
      state: 'denied',
      status: 404,
      receipt: null,
      body: { code: 'unknown_slot' },
      code: 'unknown_slot',
      route: { kind: 'unavailable', reason: 'unknown_slot' },
    }
  }
  const body = input.body ?? {}
  const routed = input.target
    ? routeCapability({ ...row, route: 'explicit' }, input.target)
    : routeCapability(row)
  if (routed.kind === 'unavailable' || routed.kind === 'pick') {
    const code = routed.kind === 'pick' ? 'need_pick' : routed.reason
    return {
      state: 'failed',
      status: routed.kind === 'pick' ? 409 : 501,
      receipt: null,
      body: { code },
      code,
      route: routed,
    }
  }
  if (routed.kind === 'local') {
    if (!input.localExec) {
      return {
        state: 'failed',
        status: 501,
        receipt: null,
        body: { code: 'local_executor_missing' },
        code: 'local_executor_missing',
        route: routed,
      }
    }
    const local = await input.localExec()
    return {
      state: local.ok ? 'delivered' : 'failed',
      status: local.status,
      receipt: receiptFromRow({
        row,
        body: local.body,
        homeEnv: homeEnvFor(row, undefined, local.body),
      }),
      body: local.body,
      route: routed,
    }
  }
  const started = Date.now()
  const sessionOp =
    row.consent !== 'none' &&
    (input.method === 'open' || input.method === 'close' || input.method === 'status')
      ? input.method
      : null
  const env = sessionOp
    ? await transportHostSession({
        peerOrigin: routed.origin,
        op: sessionOp,
        slot: row.id,
        sessionId: typeof body.sessionId === 'string' ? body.sessionId : undefined,
        body,
        deviceName: routed.deviceName,
      })
    : await transportHostRpc({
        peerOrigin: routed.origin,
        slot: row.id,
        method: input.method,
        body,
        deviceName: routed.deviceName,
      })
  const deliveredBody = await spillOversizedBlobs(row, env.body)
  const code = deniedCode(deliveredBody)
  let state: InvocationState
  if (code) state = 'denied'
  else if (sessionOp === 'open' && env.ok) state = 'awaiting_presence'
  else if (!env.ok) {
    const raw = typeof deliveredBody.code === 'string' ? deliveredBody.code : ''
    state = raw === 'expired' || raw === 'timeout' ? 'expired' : 'failed'
  } else state = 'delivered'
  recordCapabilityUse({
    slot: row.id,
    deviceName: routed.deviceName,
    state,
    ms: Date.now() - started,
  })
  return {
    state,
    status: env.status,
    receipt: receiptFromRow({
      row,
      body: deliveredBody,
      homeEnv: homeEnvFor(row, routed.origin, deliveredBody),
    }),
    body: deliveredBody,
    ...(code ? { code } : {}),
    route: routed,
  }
}

export async function openCapabilitySession(input: {
  rows: readonly CapabilityRow[]
  id: string
  target: string
  body?: Record<string, unknown>
}): Promise<CapabilityInvokeResult> {
  return invokeCapability({
    rows: input.rows,
    id: input.id,
    method: 'open',
    body: input.body,
    target: input.target,
  })
}

export type { RouteCandidate }
