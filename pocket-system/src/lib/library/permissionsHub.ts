import type { CapabilityRequest, PocketApp } from '../../types'
import {
  HOST_LOCAL_CONNECTION_IDS,
  isHostLocalCapabilityRequest,
  isHostLocalConnection,
} from '../gateway/grantsCovered.ts'
import type { GatewayConnectionInfo, GatewayGrant } from '../gateway/types.ts'
import { officialConnectionIdsEqual } from '../capability/officialConnectionIds.ts'
import { declaredRequestedCapabilities } from '../hostCapabilityDeclaration.ts'

export type AppGrantRow = {
  connectionId: string
  connectionLabel: string
  capability: string
  granted: boolean
  requested: boolean
}

export type AddableGrantRoute = {
  connectionId: string
  connectionLabel: string
  capability: string
}

export type AppPermissionSummary = {
  appId: string
  granted: number
  pending: number
}

export function appGrantPrincipal(appId: string): string {
  return `app:${appId}`
}

export function capabilitiesForAppConnection(
  grants: GatewayGrant[],
  appId: string,
  connectionId: string,
): string[] {
  const principal = appGrantPrincipal(appId)
  const found = grants.find(
    (g) =>
      g.principal === principal &&
      officialConnectionIdsEqual(g.connectionId, connectionId) &&
      g.enabled !== false,
  )
  return found?.capabilities ? [...found.capabilities] : []
}

export function collectRequestedCaps(
  requests: CapabilityRequest[] | undefined,
): Array<{ connectionId: string; capability: string }> {
  const out: Array<{ connectionId: string; capability: string }> = []
  for (const req of requests || []) {
    if (isHostLocalCapabilityRequest(req)) continue
    const connectionId = req.connectionId?.trim()
    if (!connectionId) continue
    for (const capability of req.capabilities || []) {
      const cap = capability.trim()
      if (!cap) continue
      out.push({ connectionId, capability: cap })
    }
  }
  return out
}

export function collectAppGrantRows(input: {
  appId: string
  requests?: CapabilityRequest[]
  connections: GatewayConnectionInfo[]
  grants: GatewayGrant[]
}): AppGrantRow[] {
  const rows = new Map<string, AppGrantRow>()
  const labelFor = (connectionId: string) =>
    input.connections.find((c) => officialConnectionIdsEqual(c.id, connectionId))
      ?.label || connectionId

  for (const req of collectRequestedCaps(input.requests)) {
    const key = `${req.connectionId}\0${req.capability}`
    rows.set(key, {
      connectionId: req.connectionId,
      connectionLabel: labelFor(req.connectionId),
      capability: req.capability,
      granted: capabilitiesForAppConnection(
        input.grants,
        input.appId,
        req.connectionId,
      ).includes(req.capability),
      requested: true,
    })
  }

  const principal = appGrantPrincipal(input.appId)
  for (const grant of input.grants) {
    if (grant.principal !== principal || grant.enabled === false) continue
    if (isHostLocalConnection(grant.connectionId)) continue
    for (const capability of grant.capabilities || []) {
      const cap = capability.trim()
      if (!cap) continue
      const key = `${grant.connectionId}\0${cap}`
      const prev = rows.get(key)
      if (prev) {
        prev.granted = true
        continue
      }
      rows.set(key, {
        connectionId: grant.connectionId,
        connectionLabel: labelFor(grant.connectionId),
        capability: cap,
        granted: true,
        requested: false,
      })
    }
  }

  return [...rows.values()].sort((a, b) => {
    const conn = a.connectionLabel.localeCompare(b.connectionLabel)
    if (conn !== 0) return conn
    return a.capability.localeCompare(b.capability)
  })
}

export function summarizeAppGrantRows(rows: AppGrantRow[]): {
  granted: number
  pending: number
} {
  let granted = 0
  let pending = 0
  for (const row of rows) {
    if (row.granted) granted += 1
    else pending += 1
  }
  return { granted, pending }
}

export function summarizeAppPermissions(
  app: Pick<PocketApp, 'id' | 'requestedCapabilities' | 'files'>,
  config: { connections: GatewayConnectionInfo[]; grants: GatewayGrant[] },
): AppPermissionSummary {
  const rows = collectAppGrantRows({
    appId: app.id,
    requests: declaredRequestedCapabilities(app),
    connections: config.connections,
    grants: config.grants,
  })
  return { appId: app.id, ...summarizeAppGrantRows(rows) }
}

export function nextGrantAfterToggle(input: {
  appId: string
  connectionId: string
  capability: string
  on: boolean
  currentCapabilities: string[]
}): GatewayGrant {
  const next = new Set(input.currentCapabilities)
  if (input.on) next.add(input.capability)
  else next.delete(input.capability)
  return {
    principal: appGrantPrincipal(input.appId),
    connectionId: input.connectionId,
    capabilities: [...next],
    enabled: next.size > 0,
  }
}

export function listAddableGrantRoutes(input: {
  appId: string
  connections: GatewayConnectionInfo[]
  grants: GatewayGrant[]
}): AddableGrantRoute[] {
  const out: AddableGrantRoute[] = []
  for (const conn of input.connections) {
    if (!conn.enabled || isHostLocalConnection(conn.id)) continue
    const have = new Set(
      capabilitiesForAppConnection(input.grants, input.appId, conn.id),
    )
    for (const route of conn.routes || []) {
      const name = route.name?.trim()
      if (!name || have.has(name)) continue
      out.push({
        connectionId: conn.id,
        connectionLabel: conn.label || conn.id,
        capability: name,
      })
    }
  }
  return out
}

export function requestedHostLocalIds(
  requests: CapabilityRequest[] | undefined,
): string[] {
  const ids = new Set<string>()
  for (const req of requests || []) {
    const id = req.connectionId?.trim()
    if (id && isHostLocalConnection(id)) ids.add(id)
  }
  return HOST_LOCAL_CONNECTION_IDS.filter((id) => ids.has(id))
}

export function hostLocalLabelKey(connectionId: string): string {
  const id = connectionId.trim()
  const short = id.startsWith('sepzap-') ? id.slice('sepzap-'.length) : id
  return `library.permissions.hostLocal.${short || id}`
}

export function hostLocalConnectionOn(
  connectionId: string,
  connections: Array<{ id?: string; enabled?: boolean }>,
): boolean {
  return connections.some(
    (c) =>
      typeof c.id === 'string' &&
      officialConnectionIdsEqual(c.id, connectionId) &&
      c.enabled !== false,
  )
}
