import {
  getCloudApiBase,
  getCloudSessionToken,
  isCloudEnabled,
} from '../cloud/index.ts'
import { t } from '../i18n/runtime.ts'
import {
  GatewayError,
  isGatewayPaired,
  upsertGatewayConnection,
  upsertGatewayCredential,
} from './client'
import { WEB_SEARCH_NOT_SHIPPED, webSearchCapabilityOn } from '../webSearch/shipped.ts'

export const POCKET_WEB_ROUTES = [
  {
    name: 'web_search',
    method: 'POST' as const,
    path: '/web-search',
    readOnly: true,
    confirmRequired: false,
    invokeStyle: 'json_body' as const,
  },
  {
    name: 'news_headlines',
    method: 'POST' as const,
    path: '/web-search/news',
    readOnly: true,
    confirmRequired: false,
    invokeStyle: 'json_body' as const,
  },
]

export type SyncWebSearchSkipReason =
  | 'not_paired'
  | 'cloud_disabled'
  | 'not_logged_in'
  | 'missing_api_base'
  | 'not_shipped'

export type SyncWebSearchOutcome =
  | { status: 'ok'; message: string }
  | { status: 'skipped'; reason: SyncWebSearchSkipReason }
  | { status: 'error'; message: string }

/** Pure prereq check — exported for unit tests. */
export function resolveWebSearchSyncPrereq(flags: {
  paired: boolean
  cloudEnabled: boolean
  apiBase: string | null | undefined
  session: string | null | undefined
}): { ready: true } | { ready: false; reason: SyncWebSearchSkipReason } {
  if (!flags.paired) return { ready: false, reason: 'not_paired' }
  if (!flags.cloudEnabled) return { ready: false, reason: 'cloud_disabled' }
  if (!flags.apiBase) return { ready: false, reason: 'missing_api_base' }
  if (!flags.session) return { ready: false, reason: 'not_logged_in' }
  return { ready: true }
}

/**
 * Sync Sepzok cloud web-search proxy into gateway `sepzok-web`.
 * Credential is the cloud session (WSA key stays on Sepzok cloud). Explicit; no silent skip.
 */
export async function syncHostWebSearchToGateway(): Promise<{
  ok: true
  message: string
}> {
  if (!webSearchCapabilityOn()) {
    throw new GatewayError(WEB_SEARCH_NOT_SHIPPED)
  }
  if (!isGatewayPaired()) {
    throw new GatewayError(t('errors.gateway.syncNotPaired'))
  }
  if (!isCloudEnabled()) {
    throw new GatewayError(t('errors.gateway.syncWebSearchCloudDisabled'))
  }
  const apiBase = getCloudApiBase()
  const session = getCloudSessionToken()
  if (!apiBase) {
    throw new GatewayError(t('errors.gateway.syncMissingCloudApiBase'))
  }
  if (!session) {
    throw new GatewayError(t('errors.gateway.syncNotLoggedIn'))
  }

  const baseUrl = `${apiBase.replace(/\/$/, '')}/v1`
  await upsertGatewayCredential('sepzok-web', {
    type: 'bearer',
    token: session,
  })
  await upsertGatewayConnection({
    id: 'sepzok-web',
    type: 'http',
    provider: 'zaoget_web_search',
    enabled: true,
    label: '联网搜索（随造云 / 腾讯 WSA）',
    baseUrl,
    credentialRef: 'sepzok-web',
    routes: POCKET_WEB_ROUTES.map((r) => ({ ...r })),
  })

  return {
    ok: true,
    message: t('errors.gateway.syncWebSearchOk', { baseUrl }),
  }
}

/**
 * Sync when prerequisites are met. Never swallows failures:
 * - skipped: cloud/gateway/session not ready (caller may ignore)
 * - error: ready but sync failed (caller must surface message)
 * - ok: synced
 */
export async function syncHostWebSearchToGatewayIfReady(): Promise<SyncWebSearchOutcome> {
  if (!webSearchCapabilityOn()) {
    const { noteSyncSkip } = await import('../capability/kernel.ts')
    noteSyncSkip('sepzok-web', 'not_shipped', 'not_shipped')
    return { status: 'skipped', reason: 'not_shipped' }
  }
  const prereq = resolveWebSearchSyncPrereq({
    paired: isGatewayPaired(),
    cloudEnabled: isCloudEnabled(),
    apiBase: getCloudApiBase(),
    session: getCloudSessionToken(),
  })
  if (prereq.ready === false) {
    const { noteSyncSkip } = await import('../capability/kernel.ts')
    noteSyncSkip('sepzok-web', prereq.reason, prereq.reason)
    return { status: 'skipped', reason: prereq.reason }
  }
  try {
    const sync = await syncHostWebSearchToGateway()
    const { noteSyncOk } = await import('../capability/kernel.ts')
    noteSyncOk('sepzok-web')
    return { status: 'ok', message: sync.message }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : t('errors.gateway.syncWebSearchFailed')
    const { noteSyncError } = await import('../capability/kernel.ts')
    noteSyncError('sepzok-web', message)
    return { status: 'error', message }
  }
}
