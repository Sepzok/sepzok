/**
 * Host grant dispatcher: one list/upsert/revoke API, two stores.
 * Light-app pkg:/light: stays on the host. Keyed outbound stays on the
 * gateway when paired. Device slots and Studio AppAccessGrant are not here.
 */
import type { CapabilityRequest } from '../../types.ts'
import {
  fetchGatewayConfig,
  isGatewayPaired,
  listGatewayCapabilities,
  revokeGatewayGrants,
  upsertGatewayGrant,
} from '../gateway/client.ts'
import {
  capabilityLane,
  grantableCapabilityRequests,
} from '../gateway/grantsCovered.ts'
import type { GatewayConnectionInfo, GatewayGrant } from '../gateway/types.ts'
import {
  hasLightAppGrant,
  listLightAppGrants,
  revokeLightAppGrantsForPrincipal,
  upsertLightAppGrant,
} from './lightAppGrants.ts'

export { capabilityLane } from '../gateway/grantsCovered.ts'
export type { CapabilityLane } from '../gateway/grantsCovered.ts'

export type HostGrantedRow = {
  connectionId: string
  name: string
}

export type HostGrantWrite = 'light' | 'outbound' | 'skipped'

export type HostGrantSnapshot = {
  connections: GatewayConnectionInfo[]
  grants: GatewayGrant[]
}

export type HostGrantsIo = {
  isPaired?: () => boolean
  listGateway?: (principal: string) => Promise<HostGrantedRow[]>
  upsertGateway?: (grant: GatewayGrant) => Promise<unknown>
  revokeGateway?: (principal: string) => Promise<unknown>
  fetchGatewayConfig?: () => Promise<{
    connections?: GatewayConnectionInfo[]
    grants?: GatewayGrant[]
  }>
}

function pairedNow(io: HostGrantsIo = {}): boolean {
  try {
    return io.isPaired ? io.isPaired() : isGatewayPaired()
  } catch {
    return false
  }
}

function lightRows(principal: string): HostGrantedRow[] {
  return listLightAppGrants()
    .filter((row) => row.principal === principal && row.enabled !== false)
    .flatMap((row) =>
      row.capabilities.map((name) => ({
        connectionId: row.connectionId,
        name,
      })),
    )
}

export function grantActionNeedsGateway(connectionId: string): boolean {
  return capabilityLane(connectionId) === 'outbound'
}

export function hasHostGrant(
  principal: string,
  connectionId: string,
  name: string,
): boolean {
  if (capabilityLane(connectionId) !== 'light-app') return false
  return hasLightAppGrant(principal, connectionId, name)
}

/** UI list: light grants plus (when paired) gateway grant records. */
export async function loadHostGrantSnapshot(
  io: HostGrantsIo = {},
): Promise<HostGrantSnapshot> {
  const light = listLightAppGrants()
  if (!pairedNow(io)) return { connections: [], grants: light }
  const fetch = io.fetchGatewayConfig ?? fetchGatewayConfig
  try {
    const next = await fetch()
    return {
      connections: next.connections || [],
      grants: [...(next.grants || []), ...light],
    }
  } catch {
    return { connections: [], grants: light }
  }
}

export async function listHostGrantedRows(
  principal: string,
  io: HostGrantsIo = {},
): Promise<HostGrantedRow[]> {
  const light = lightRows(principal)
  if (!pairedNow(io)) return light
  const listGw =
    io.listGateway ??
    (async (id: string) => {
      const rows = await listGatewayCapabilities(id)
      return rows.map((row) => ({
        connectionId: row.connectionId,
        name: row.name,
      }))
    })
  let gw: HostGrantedRow[] = []
  try {
    gw = await listGw(principal)
  } catch {
    gw = []
  }
  return [...light, ...gw]
}

export async function upsertHostGrant(
  grant: GatewayGrant,
  io: HostGrantsIo = {},
): Promise<HostGrantWrite> {
  const lane = capabilityLane(grant.connectionId)
  if (lane === 'host-device') return 'skipped'
  if (lane === 'light-app') {
    upsertLightAppGrant(grant)
    return 'light'
  }
  if (!pairedNow(io)) return 'skipped'
  const upsert = io.upsertGateway ?? upsertGatewayGrant
  await upsert(grant)
  return 'outbound'
}

export async function revokeHostGrantsForPrincipal(
  principal: string,
  io: HostGrantsIo = {},
): Promise<void> {
  revokeLightAppGrantsForPrincipal(principal)
  if (!pairedNow(io)) return
  const revoke = io.revokeGateway ?? revokeGatewayGrants
  await revoke(principal)
}

export function grantableNow(
  requests: CapabilityRequest[] | undefined,
  paired: boolean,
): CapabilityRequest[] {
  return grantableCapabilityRequests(requests, paired)
}
