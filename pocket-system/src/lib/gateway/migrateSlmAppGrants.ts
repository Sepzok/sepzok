/**
 * One-time: grant sepzok-reply to apps that already asked for it before
 * host:settings / grant-sync worked. Not a runtime fallback.
 */
import type { CapabilityRequest, PocketApp } from '../../types.ts'
import { getApp, listApps, putApp } from '../db.ts'
import { reportProcessError } from '../diagnostics/reportProcessError.ts'
import { declareDetectedHostCapabilityUse } from '../hostCapabilityDeclaration.ts'
import { ZAOGET_SLM_CONNECTION } from './slmConnection.ts'
import {
  fetchGatewayConfig,
  isGatewayPaired,
  upsertGatewayGrant,
} from './client.ts'
import { areRequestedCapabilitiesGranted } from './grantsCovered.ts'
import { syncHostSlmToGatewayIfReady } from './syncSlm.ts'
import type { GatewayConnectionInfo, GatewayGrant } from './types.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import { readAppliedWorkspaceId, workspaceScopedFlagKey } from '../workspace/id.ts'

export const SLM_APP_GRANT_MIGRATION_KEY = 'sepzok.gateway.migratedSlmAppGrants.v1'

const SLM_CHAT: CapabilityRequest = {
  connectionId: ZAOGET_SLM_CONNECTION,
  capabilities: ['chat_completions'],
}

/** Once per workspace: each workspace has its own apps and gateway pairing. */
export function slmAppGrantMigrationKey(
  workspaceId: string = readAppliedWorkspaceId(),
): string {
  return workspaceScopedFlagKey(SLM_APP_GRANT_MIGRATION_KEY, workspaceId)
}

export function slmAppGrantMigrationDone(
  workspaceId: string = readAppliedWorkspaceId(),
): boolean {
  try {
    return hostStorageGet(slmAppGrantMigrationKey(workspaceId)) === '1'
  } catch {
    return true
  }
}

export function markSlmAppGrantMigrationDone(
  workspaceId: string = readAppliedWorkspaceId(),
): void {
  hostStorageSet(slmAppGrantMigrationKey(workspaceId), '1')
}

export function appRequestsSlmChat(
  requests?: CapabilityRequest[] | undefined,
): boolean {
  return Boolean(
    requests?.some(
      (req) =>
        req.connectionId === ZAOGET_SLM_CONNECTION &&
        (req.capabilities || []).includes('chat_completions'),
    ),
  )
}

export function shouldUpsertSlmGrant(
  appId: string,
  requests: CapabilityRequest[] | undefined,
  config: { connections: GatewayConnectionInfo[]; grants: GatewayGrant[] },
): boolean {
  if (!appRequestsSlmChat(requests)) return false
  const conn = config.connections.find(
    (c) => c.id === ZAOGET_SLM_CONNECTION && c.enabled !== false,
  )
  if (!conn) return false
  return !areRequestedCapabilitiesGranted(appId, [SLM_CHAT], config)
}

/**
 * One-time legacy migration: saved apps from before declarations were
 * explicit are read by detection here, never at run time.
 */
function legacyRequests(app: PocketApp): CapabilityRequest[] | undefined {
  return declareDetectedHostCapabilityUse(app.files, app.requestedCapabilities)
}

export function appsWantingSlm(apps: PocketApp[]): PocketApp[] {
  return apps.filter((app) => appRequestsSlmChat(legacyRequests(app)))
}

/** Persist sepzok-reply on the app record if source asked but metadata did not. */
export function withPersistedSlmRequest<T extends PocketApp>(app: T): T {
  if (appRequestsSlmChat(app.requestedCapabilities)) return app
  if (!appRequestsSlmChat(legacyRequests(app))) return app
  return {
    ...app,
    requestedCapabilities: [
      ...(app.requestedCapabilities || []),
      { ...SLM_CHAT },
    ],
    updatedAt: Date.now(),
  }
}

export async function migrateSlmAppGrantsOnce(): Promise<{
  ran: boolean
  granted: number
}> {
  // Pin the workspace: the flag must land on the one whose apps were scanned.
  const workspaceId = readAppliedWorkspaceId()
  if (slmAppGrantMigrationDone(workspaceId)) return { ran: false, granted: 0 }
  if (!isGatewayPaired()) return { ran: false, granted: 0 }

  try {
    const listed = await listApps()
    // Load one full record at a time and keep only those that want SLM, so the
    // whole catalog is never resident at once.
    const wanting: PocketApp[] = []
    for (const row of listed) {
      const full = await getApp(row.id)
      if (full && appsWantingSlm([full]).length) wanting.push(full)
    }
    if (!wanting.length) {
      markSlmAppGrantMigrationDone(workspaceId)
      return { ran: true, granted: 0 }
    }

    const sync = await syncHostSlmToGatewayIfReady()
    if (sync.status !== 'ok') return { ran: false, granted: 0 }

    const cfg = await fetchGatewayConfig()
    const conn = cfg.connections.find(
      (c) => c.id === ZAOGET_SLM_CONNECTION && c.enabled !== false,
    )
    if (!conn) return { ran: false, granted: 0 }

    let granted = 0
    for (const app of wanting) {
      const next = withPersistedSlmRequest(app)
      if (next !== app) await putApp(next)
      const requests = next.requestedCapabilities
      if (!shouldUpsertSlmGrant(next.id, requests, cfg)) continue
      await upsertGatewayGrant({
        principal: `app:${next.id}`,
        connectionId: ZAOGET_SLM_CONNECTION,
        capabilities: ['chat_completions'],
        enabled: true,
      })
      cfg.grants = [
        ...cfg.grants.filter(
          (g) =>
            !(
              g.principal === `app:${next.id}` &&
              g.connectionId === ZAOGET_SLM_CONNECTION
            ),
        ),
        {
          principal: `app:${next.id}`,
          connectionId: ZAOGET_SLM_CONNECTION,
          capabilities: ['chat_completions'],
          enabled: true,
        },
      ]
      granted += 1
    }
    markSlmAppGrantMigrationDone(workspaceId)
    return { ran: true, granted }
  } catch (error) {
    reportProcessError(error, {
      kind: 'gateway',
      tags: ['slm-grant-migration'],
    })
    return { ran: false, granted: 0 }
  }
}
