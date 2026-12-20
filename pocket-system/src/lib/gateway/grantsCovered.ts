import { isNativeShell } from '../platformShell.ts'
import type { CapabilityRequest } from '../../types'
import {
  officialConnectionIdsEqual,
  rewriteOfficialConnectionId,
  rewriteOfficialProvider,
} from '../capability/officialConnectionIds.ts'
import { isLightAppConnectionId } from '../capability/lightAppInvoke.ts'
import { hasLightAppGrant } from '../capability/lightAppGrants.ts'
import { t } from '../i18n/runtime.ts'
import { isLocalWebSearchEngine } from '../webSearch/engineRegistry.ts'
import type { GatewayConnectionInfo, GatewayGrant } from './types'

export function resolveGrantTargets(
  req: CapabilityRequest,
  connections: GatewayConnectionInfo[],
): string[] {
  if (req.connectionId?.trim()) {
    return [rewriteOfficialConnectionId(req.connectionId.trim())]
  }
  if (req.provider?.trim()) {
    const provider = rewriteOfficialProvider(req.provider.trim())
    const ids = connections
      .filter(
        (c) =>
          c.enabled &&
          rewriteOfficialProvider(c.provider) === provider,
      )
      .map((c) => c.id)
    if (!ids.length) {
      throw new Error(
        t('errors.gateway.noEnabledConnection', { provider }),
      )
    }
    return ids
  }
  throw new Error(t('errors.gateway.capabilityRequestNeedsTarget'))
}

/**
 * Speech / web appear only after sync; missing must not block other grants.
 * LLM / SLM are optional only when the same app also asked for another
 * official host connection — otherwise a lone AI grant still waits.
 */
const ALWAYS_OPTIONAL_UNTIL_SYNCED = new Set(['sepzok-speech', 'sepzok-web'])
const OPTIONAL_WHEN_MIXED = new Set(['sepzok-llm', 'sepzok-reply'])

/** Host plugin slots — not gateway connections; never require a grant. */
export const HOST_LOCAL_CONNECTION_IDS = [
  'sepzok-media',
  'sepzok-files',
  'sepzok-store',
  'sepzok-activity',
  'sepzok-motion',
  'sepzok-gamepad',
  'sepzok-shake',
  'sepzok-translate',
  'sepzok-image',
  'sepzok-ocr',
  'sepzok-video',
  'sepzok-detect',
  'sepzok-decision',
  'sepzok-camera',
] as const

const HOST_LOCAL_CONNECTIONS = new Set<string>(HOST_LOCAL_CONNECTION_IDS)

export function isOptionalHostConnection(
  connectionId: string,
  requests?: CapabilityRequest[],
): boolean {
  const id = rewriteOfficialConnectionId(connectionId)
  if (ALWAYS_OPTIONAL_UNTIL_SYNCED.has(id)) return true
  if (!OPTIONAL_WHEN_MIXED.has(id) || !requests?.length) return false
  return requests.some((req) => {
    const other = rewriteOfficialConnectionId(req.connectionId?.trim())
    return Boolean(
      other &&
        other !== id &&
        (ALWAYS_OPTIONAL_UNTIL_SYNCED.has(other) ||
          OPTIONAL_WHEN_MIXED.has(other)),
    )
  })
}

export function isHostLocalConnection(connectionId: string): boolean {
  return HOST_LOCAL_CONNECTIONS.has(rewriteOfficialConnectionId(connectionId))
}

/**
 * RunnerFrame may accept this capability request without gateway pairing.
 * Host-local plugins (sepzok-decision / ocr / …) and pkg:/light: live on the host.
 */
export function capabilityInvokeAllowedUnpaired(input: {
  method: string
  connectionId: string
  name?: string
  /** Dialogue engine. DeepSeek web_search does not use the gateway. */
  webSearchEngine?: string
}): boolean {
  if (input.method === 'listCapabilities') return true
  const id = String(input.connectionId || '').trim()
  if (!id) return false
  // Admit the web request to ensureLightAppCapabilityReady, which must
  // pair and check the app grant before the host can dispatch any model call.
  if (
    (input.method === 'invoke' || input.method === 'invokeStream') &&
    input.name === 'chat_completions' &&
    rewriteOfficialConnectionId(id) === 'sepzok-llm' &&
    !isNativeShell()
  ) return true
  if (
    isLocalWebSearchEngine(input.webSearchEngine) &&
    input.name === 'web_search' &&
    rewriteOfficialConnectionId(id) === 'sepzok-web'
  ) {
    return true
  }
  return isLightAppConnectionId(id) || isHostLocalConnection(id)
}

export function isHostLocalCapabilityRequest(req: CapabilityRequest): boolean {
  const id = rewriteOfficialConnectionId(req.connectionId?.trim())
  return Boolean(id && isHostLocalConnection(id))
}

export type CapabilityLane = 'light-app' | 'outbound' | 'host-device'

/** Keyed outbound vs light-app invoke vs device plugins. Not a fifth store. */
export function capabilityLane(
  connectionId: string | undefined | null,
): CapabilityLane {
  const id = connectionId?.trim() || ''
  if (!id) return 'outbound'
  if (isLightAppConnectionId(id)) return 'light-app'
  if (isHostLocalConnection(id)) return 'host-device'
  return 'outbound'
}

/**
 * What the grant prompt can authorize right now.
 * Unpaired web has no gateway; speech / llm stay off the list so a mixed
 * pkg:/light: request is not auto-cancelled.
 */
export function grantableCapabilityRequests(
  requests: CapabilityRequest[] | undefined,
  paired: boolean,
): CapabilityRequest[] {
  const rows = (requests ?? []).filter(
    (req) => capabilityLane(req.connectionId) !== 'host-device',
  )
  if (paired) return rows
  return rows.filter((req) => capabilityLane(req.connectionId) === 'light-app')
}

/**
 * pkg:/light: grants live on the host. Opening Run/Studio must not wait on
 * gateway config for these alone — a dead or hanging gateway would leave the
 * run shell stuck on aria-busy forever.
 */
export function isLightAppOnlyCapabilityRequests(
  requests: CapabilityRequest[] | undefined,
): boolean {
  const rows = requests ?? []
  if (!rows.length) return false
  return rows.every((req) => capabilityLane(req.connectionId) === 'light-app')
}

function grantCovers(
  grants: GatewayGrant[],
  principal: string,
  connectionId: string,
  capabilities: string[],
): boolean {
  if (!capabilities.length) return true
  return capabilities.every((cap) =>
    grants.some(
      (g) =>
        g.principal === principal &&
        officialConnectionIdsEqual(g.connectionId, connectionId) &&
        g.enabled !== false &&
        Array.isArray(g.capabilities) &&
        g.capabilities.includes(cap),
    ),
  )
}

/**
 * True when every requested capability is already granted for app:{appId}
 * on all target connections that would be authorized today.
 */
export function areRequestedCapabilitiesGranted(
  appId: string,
  requests: CapabilityRequest[] | undefined,
  config: { connections: GatewayConnectionInfo[]; grants: GatewayGrant[] },
): boolean {
  if (!requests?.length) return true
  const principal = `app:${appId}`
  for (const req of requests) {
    if (isHostLocalCapabilityRequest(req)) continue
    if (capabilityLane(req.connectionId) === 'light-app') {
      const connectionId = req.connectionId?.trim()
      if (!connectionId) return false
      const caps = req.capabilities || []
      if (!caps.length) continue
      if (
        grantCovers(config.grants, principal, connectionId, caps) ||
        caps.every((cap) => hasLightAppGrant(principal, connectionId, cap))
      ) {
        continue
      }
      return false
    }
    let targets: string[]
    try {
      targets = resolveGrantTargets(req, config.connections)
    } catch {
      return false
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
      if (
        !grantCovers(
          config.grants,
          principal,
          connectionId,
          req.capabilities || [],
        )
      ) {
        return false
      }
    }
  }
  return true
}

function connectionEnabled(
  connections: GatewayConnectionInfo[],
  connectionId: string,
): boolean {
  return connections.some(
    (c) =>
      officialConnectionIdsEqual(c.id, connectionId) && c.enabled !== false,
  )
}

export type HostGrantSyncStatus = {
  status: 'ok' | 'skipped' | 'error'
  message?: string
}

/**
 * LLM / SLM sync miss must not block granting speech (or the other local
 * host connection). Abort only when nothing on the request list can be granted.
 */
export function abortMessageForHostGrantSync(input: {
  requests: CapabilityRequest[]
  connections: GatewayConnectionInfo[]
  llm?: HostGrantSyncStatus
  slm?: HostGrantSyncStatus
}): string | null {
  const wanted = input.requests
    .map((req) => rewriteOfficialConnectionId(req.connectionId?.trim()))
    .filter((id): id is string => Boolean(id))
  const grantable = wanted.filter((id) => connectionEnabled(input.connections, id))
  if (grantable.length) return null

  const llmDown =
    input.llm &&
    input.llm.status !== 'ok' &&
    !connectionEnabled(input.connections, 'sepzok-llm')
  if (llmDown && input.llm?.message) return input.llm.message

  const slmDown =
    input.slm &&
    input.slm.status !== 'ok' &&
    !connectionEnabled(input.connections, 'sepzok-reply')
  if (slmDown && input.slm?.message) return input.slm.message

  return null
}
