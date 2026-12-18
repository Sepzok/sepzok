/**
 * Same grant path as CapabilityGrantPrompt: upsert pkg:/light: on the host,
 * then sync gateway connections when paired. Unpaired web skips gateway
 * (speech / llm) so a mixed light request can still confirm.
 */
import type { PocketApp } from '../../types.ts'
import { t } from '../i18n/runtime.ts'
import { capabilityOn } from '../capability/query.ts'
import { playerAutoGrantRequests } from '../player/capabilityFit.ts'
import { declaredRequestedCapabilities } from '../hostCapabilityDeclaration.ts'
import {
  fetchGatewayConfig,
  isGatewayPaired,
  upsertGatewayGrant,
} from './client.ts'
import {
  abortMessageForHostGrantSync,
  capabilityLane,
  isHostLocalCapabilityRequest,
  isOptionalHostConnection,
  resolveGrantTargets,
} from './grantsCovered.ts'
import { upsertHostGrant } from '../capability/hostGrants.ts'
import { llmSyncSkipMessage } from './syncLlm.ts'
import { slmSyncSkipMessage } from './syncSlm.ts'
import { syncRequestedHostConnections } from './syncRequestedHost.ts'

export type GrantAppRequestedIo = {
  syncRequestedHostConnections: typeof syncRequestedHostConnections
  fetchGatewayConfig: typeof fetchGatewayConfig
  upsertGatewayGrant: typeof upsertGatewayGrant
  isPaired?: () => boolean
}

const defaultIo: GrantAppRequestedIo = {
  syncRequestedHostConnections,
  fetchGatewayConfig,
  upsertGatewayGrant,
}

export async function grantAppRequestedCapabilities(
  app: PocketApp,
  io: GrantAppRequestedIo = defaultIo,
  _env?: ImportMetaEnv,
): Promise<void> {
  const requested = declaredRequestedCapabilities(app).filter(
    (req) => !isHostLocalCapabilityRequest(req),
  )
  const requests = capabilityOn('player.boot')
    ? playerAutoGrantRequests(requested)
    : requested
  if (!requests.length) return

  const lightRequests = requests.filter(
    (req) => capabilityLane(req.connectionId) === 'light-app',
  )
  const gatewayRequests = requests.filter(
    (req) => capabilityLane(req.connectionId) === 'outbound',
  )
  const grantIo = {
    isPaired: io.isPaired,
    upsertGateway: io.upsertGatewayGrant,
  }
  for (const req of lightRequests) {
    const connectionId = req.connectionId?.trim()
    if (!connectionId) continue
    await upsertHostGrant(
      {
        principal: `app:${app.id}`,
        connectionId,
        capabilities: req.capabilities || [],
        enabled: true,
      },
      grantIo,
    )
  }
  if (!gatewayRequests.length) return
  let paired = false
  try {
    paired = io.isPaired ? io.isPaired() : isGatewayPaired()
  } catch {
    paired = false
  }
  if (!paired) return

  const sync = await io.syncRequestedHostConnections(gatewayRequests)
  const cfg = await io.fetchGatewayConfig()
  const abort = abortMessageForHostGrantSync({
    requests: gatewayRequests,
    connections: cfg.connections,
    llm: sync.llm
      ? {
          status: sync.llm.status,
          message:
            sync.llm.status === 'error'
              ? sync.llm.message
              : sync.llm.status === 'skipped'
                ? llmSyncSkipMessage(sync.llm.reason)
                : undefined,
        }
      : undefined,
    slm: sync.slm
      ? {
          status: sync.slm.status,
          message:
            sync.slm.status === 'error'
              ? sync.slm.message
              : sync.slm.status === 'skipped'
                ? slmSyncSkipMessage(sync.slm.reason)
                : undefined,
        }
      : undefined,
  })
  if (abort) throw new Error(abort)
  for (const req of gatewayRequests) {
    const targets = resolveGrantTargets(req, cfg.connections)
    for (const connectionId of targets) {
      const conn = cfg.connections.find((c) => c.id === connectionId)
      if (!conn || conn.enabled === false) {
        if (isOptionalHostConnection(connectionId, gatewayRequests)) continue
        throw new Error(
          t('errors.gateway.noEnabledConnection', {
            provider: connectionId,
          }),
        )
      }
      await upsertHostGrant(
        {
          principal: `app:${app.id}`,
          connectionId,
          capabilities: req.capabilities,
          enabled: true,
        },
        grantIo,
      )
    }
  }
}
