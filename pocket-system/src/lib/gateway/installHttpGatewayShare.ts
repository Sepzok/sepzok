/**
 * Install an HTTP JSON connection from a share draft and grant Agent routes.
 */
import { installCapabilityTemplate } from '../capability/packages/install.ts'
import { fetchGatewayConfig, upsertGatewayGrant } from './client.ts'
import type { HttpGatewayShareDraft } from './httpGatewayShare.ts'
import { isHttpGatewayShareId } from './httpGatewayShare.ts'

export async function installHttpGatewayShare(
  draft: HttpGatewayShareDraft,
): Promise<{ connectionId: string }> {
  const baseUrl = draft.baseUrl.trim().replace(/\/$/, '')
  if (!baseUrl) throw new Error('baseUrl 必填')

  const cfg = await fetchGatewayConfig()
  const existingIds = (cfg.connections || []).map((c) => c.id)

  let connectionId = draft.id?.trim() || ''
  if (connectionId && !isHttpGatewayShareId(connectionId)) {
    throw new Error('connectionId 非法')
  }

  const credential =
    draft.auth?.type === 'bearer'
      ? { type: 'bearer' as const, token: draft.auth.token }
      : draft.auth?.type === 'headers'
        ? { type: 'headers' as const, headers: draft.auth.headers }
        : undefined

  const result = await installCapabilityTemplate(
    {
      packageId: 'template-http-json',
      connectionId: connectionId || undefined,
      label: draft.label?.trim() || undefined,
      baseUrl,
      credential,
      ...(draft.routes?.length ? { routes: draft.routes } : {}),
      ...(draft.agentIndexUrl
        ? {
            agentIndexUrl: draft.agentIndexUrl,
            agentIndexPinned: draft.agentIndexPinned === true,
          }
        : {}),
    },
    existingIds,
  )

  const installedId = result.connectionId
  const refreshed = await fetchGatewayConfig()
  const conn = (refreshed.connections || []).find((c) => c.id === installedId)
  const capabilities = (conn?.routes || [])
    .map((r) => r.name)
    .filter((n): n is string => Boolean(n?.trim()))

  if (capabilities.length) {
    await upsertGatewayGrant({
      principal: 'agent',
      connectionId: installedId,
      capabilities,
      enabled: true,
    })
  }

  return { connectionId: installedId }
}
