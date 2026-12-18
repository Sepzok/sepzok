/**
 * UI completion of a pick route. Transport stays inside capabilityKernel.
 */
import { ensureLocalMineDevice } from '../../../src/lib/mineBridge.ts'
import {
  CAPABILITY_REGISTRY,
  invokeCapability,
  type CapabilityInvokeResult,
  type CapabilityRow,
  type LocalCapabilityExec,
} from './capabilityKernel/index.ts'
import type { HostCapabilitySlot } from './hostCapabilitySlotIds.ts'
import { minePickFailureText } from './capabilityVerdictText.ts'
import { noteMineSlotActive, requestMineDevicePick } from './mineDevicePick.ts'
import { SESSION_DATA_LOCAL_ORIGIN } from '../../../src/lib/meshBridge.ts'

/** Module phone_host rows are not in the device registry. Call sites pass the id. */
export function moduleCapabilityRow(id: string): CapabilityRow {
  return {
    id,
    shareClass: 'module',
    consent: 'none',
    sessionFreeMethods: [],
    delivery: 'runtime',
    transport: 'rpc',
    route: 'explicit',
    blobFields: [],
  }
}

export async function callModuleCapability(opts: {
  peerOrigin: string
  slot: string
  method: string
  body?: Record<string, unknown>
}): Promise<CapabilityInvokeResult & { ok: boolean; deviceName?: string }> {
  const row = moduleCapabilityRow(opts.slot)
  return callHostCapability({
    id: opts.slot,
    method: opts.method,
    body: opts.body,
    target: opts.peerOrigin,
    rows: [row],
  })
}

export async function callHostCapability(opts: {
  id: string
  method: string
  body?: Record<string, unknown>
  target?: string
  rows?: readonly CapabilityRow[]
  localExec?: LocalCapabilityExec
}): Promise<CapabilityInvokeResult & { ok: boolean; deviceName?: string }> {
  const rows = opts.rows ?? CAPABILITY_REGISTRY
  const run = (target?: string) =>
    invokeCapability({
      rows,
      id: opts.id,
      method: opts.method,
      body: opts.body,
      target,
      localExec: opts.localExec,
    })
  let result = await run(opts.target)
  if (!opts.target && result.code === 'need_pick' && result.route.kind === 'pick') {
    const pick = await requestMineDevicePick(
      opts.id as HostCapabilitySlot,
      result.route.candidates,
    )
    if (pick.status !== 'picked') {
      return {
        ...result,
        ok: false,
        status: 409,
        body: {
          error: minePickFailureText(pick.status),
          code: pick.status === 'empty' ? 'no_candidate' : 'pick_cancelled',
        },
        deviceName: undefined,
      }
    }
    result = await run(pick.origin)
  }
  const deviceName = publishActive(opts.id, rows, result)
  const ok = result.state === 'delivered' || result.state === 'awaiting_presence'
  return { ...result, ok, deviceName }
}

function publishActive(
  id: string,
  rows: readonly CapabilityRow[],
  result: CapabilityInvokeResult,
): string | undefined {
  const row = rows.find((item) => item.id === id)
  if (!row || row.shareClass === 'module' || row.shareClass === 'app') {
    return result.route.kind === 'peer' ? result.route.deviceName : undefined
  }
  if (result.route.kind === 'peer') {
    noteMineSlotActive({
      slot: id as HostCapabilitySlot,
      deviceName: result.route.deviceName,
      origin: result.route.origin,
      showSwitch: true,
    })
    return result.route.deviceName
  }
  if (result.route.kind !== 'local') {
    noteMineSlotActive(null)
    return undefined
  }
  const local = ensureLocalMineDevice()
  if (row.route === 'includeLocalInPick' || row.route === 'localDefaultSwitchable') {
    noteMineSlotActive({
      slot: id as HostCapabilitySlot,
      deviceName: local.name,
      origin: SESSION_DATA_LOCAL_ORIGIN,
      showSwitch: true,
    })
    return local.name
  }
  noteMineSlotActive(null)
  return local.name
}
