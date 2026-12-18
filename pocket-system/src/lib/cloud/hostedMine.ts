/**
 * Replica peers use the official pairing flow. Only legacy hosted servers
 * need a separate cloud-selfhost:hosted session.
 */
import {
  clearBackendSession,
  getBackendSessionToken,
  setBackendSession,
} from './backendSessions.ts'
import { getCloudSessionToken } from './prefs.ts'
import {
  getServiceProfile,
  HOSTED_MINE_SERVER_ID,
  listSelfhostServers,
  removeSelfhostServer,
  resolveServiceApiBase,
  selfhostBackendId,
  upsertHostedMineServer,
  type HostedMineStatus,
} from './serviceProfile.ts'

export { HOSTED_MINE_SERVER_ID }

function isHostedStatus(value: unknown): value is HostedMineStatus {
  return value === 'running' || value === 'sleeping' || value === 'suspended'
}

function isInternationalReplica(apiBase: string): boolean {
  return /^https:\/\/[a-z0-9-]+\.peer\.en\.sepzok\.com(?::443)?\/?$/i.test(apiBase)
}

function clearReplicaServerRecord(): void {
  const stale = listSelfhostServers().find((row) => row.id === HOSTED_MINE_SERVER_ID)
  if (!stale || !isInternationalReplica(stale.apiBase)) return
  clearBackendSession(selfhostBackendId(HOSTED_MINE_SERVER_ID))
  removeSelfhostServer(HOSTED_MINE_SERVER_ID)
}

function dropLocalHostedMine(): void {
  const existing = listSelfhostServers().find((row) => row.id === HOSTED_MINE_SERVER_ID)
  if (existing) {
    upsertHostedMineServer({ apiBase: existing.apiBase, status: 'suspended' })
    clearBackendSession(selfhostBackendId(HOSTED_MINE_SERVER_ID))
  }
}

/**
 * Read the hosted origin from the official account and exchange a one-time
 * owner ticket. Does not change the active online profile.
 */
export async function attachHostedMineFromOfficial(input: {
  plan: string
  fetchImpl?: typeof fetch
  officialBase?: string
  officialToken?: string
}): Promise<'skipped' | 'attached' | 'suspended'> {
  if (getServiceProfile() !== 'official') return 'skipped'
  // Also clean up when the account changes or the next lookup fails.
  clearReplicaServerRecord()
  if (input.plan !== 'pro' && input.plan !== 'free') return 'skipped'
  const officialBase = (input.officialBase || resolveServiceApiBase() || '').replace(
    /\/$/,
    '',
  )
  const officialToken =
    input.officialToken ||
    getBackendSessionToken('cloud-official') ||
    getCloudSessionToken() ||
    ''
  if (!officialBase || !officialToken) return 'skipped'
  const fetchImpl = input.fetchImpl || fetch
  const res = await fetchImpl(`${officialBase}/v1/mine-host`, {
    headers: { Authorization: `Bearer ${officialToken}` },
  })
  if (res.status === 404) {
    dropLocalHostedMine()
    return 'skipped'
  }
  if (!res.ok) throw new Error('托管服务暂时不可用')
  const body = (await res.json()) as { enabled?: boolean; apiBase?: string; status?: string }
  if (body.enabled === false) {
    // Official side has hosted nodes switched off: no node to attach, drop any local record.
    dropLocalHostedMine()
    return 'skipped'
  }
  if (!isHostedStatus(body.status) || !body.apiBase) {
    throw new Error('托管服务状态无效')
  }
  if (isInternationalReplica(body.apiBase)) {
    // This origin serves replica requests, never an owner-session endpoint.
    clearBackendSession(selfhostBackendId(HOSTED_MINE_SERVER_ID))
    if (listSelfhostServers().some(row => row.id === HOSTED_MINE_SERVER_ID)) {
      removeSelfhostServer(HOSTED_MINE_SERVER_ID)
    }
    return 'skipped'
  }
  upsertHostedMineServer({ apiBase: body.apiBase, status: body.status })
  const backendId = selfhostBackendId(HOSTED_MINE_SERVER_ID)
  if (body.status === 'suspended' || input.plan !== 'pro') {
    clearBackendSession(backendId)
    return 'suspended'
  }
  const ticketRes = await fetchImpl(`${officialBase}/v1/mine-host/ticket`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${officialToken}`,
      'Content-Type': 'application/json',
    },
  })
  if (!ticketRes.ok) throw new Error('店主票申请失败')
  const ticketBody = (await ticketRes.json()) as { ticket?: string }
  if (!ticketBody.ticket) throw new Error('店主票申请失败')
  const mineRes = await fetchImpl(`${body.apiBase.replace(/\/$/, '')}/v1/mine/owner-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticket: ticketBody.ticket }),
  })
  if (!mineRes.ok) throw new Error('店主登录失败')
  const mineBody = (await mineRes.json()) as { token?: string; refreshToken?: string }
  if (!mineBody.token || mineBody.token === officialToken) {
    throw new Error('店主登录失败')
  }
  setBackendSession(backendId, {
    token: mineBody.token,
    refreshToken: mineBody.refreshToken || mineBody.token,
  })
  return 'attached'
}

export type HostedPairOffer = {
  offer_id: string
  from_origin: string
  display_name: string
  pair_code: string
  short_code?: string
}

function officialCreds(overrides?: { apiBase?: string; token?: string }) {
  const apiBase = (overrides?.apiBase || resolveServiceApiBase() || '').replace(
    /\/$/,
    '',
  )
  const token =
    overrides?.token ||
    getBackendSessionToken('cloud-official') ||
    getCloudSessionToken() ||
    ''
  return { apiBase, token }
}

/**
 * Poll hosted SaaS node pair inbox for the signed-in official account.
 * Empty / skipped when not logged in or no hosted node.
 */
export async function fetchHostedPairInbox(input?: {
  fetchImpl?: typeof fetch
  officialBase?: string
  officialToken?: string
}): Promise<HostedPairOffer[]> {
  const { apiBase, token } = officialCreds({
    apiBase: input?.officialBase,
    token: input?.officialToken,
  })
  if (!apiBase || !token) return []
  const fetchImpl = input?.fetchImpl || fetch
  const res = await fetchImpl(`${apiBase}/v1/mine-host/pair-inbox`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (res.status === 404 || res.status === 403) return []
  if (!res.ok) throw new Error('托管节点配对收件箱暂时不可用')
  const body = (await res.json()) as { offers?: HostedPairOffer[] }
  return Array.isArray(body.offers) ? body.offers : []
}

export async function acceptHostedPairOffer(
  offerId: string,
  input?: {
    fetchImpl?: typeof fetch
    officialBase?: string
    officialToken?: string
  },
): Promise<void> {
  const { apiBase, token } = officialCreds({
    apiBase: input?.officialBase,
    token: input?.officialToken,
  })
  if (!apiBase || !token) throw new Error('请先登录随造账号')
  const id = String(offerId || '').trim()
  if (!id) throw new Error('缺少配对请求')
  const fetchImpl = input?.fetchImpl || fetch
  const res = await fetchImpl(`${apiBase}/v1/mine-host/accept-pair`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ offer_id: id }),
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string }
    throw new Error(body.message || '允许配对失败')
  }
}

export async function rejectHostedPairOffer(
  offerId: string,
  input?: {
    fetchImpl?: typeof fetch
    officialBase?: string
    officialToken?: string
  },
): Promise<void> {
  const { apiBase, token } = officialCreds({
    apiBase: input?.officialBase,
    token: input?.officialToken,
  })
  if (!apiBase || !token) throw new Error('请先登录随造账号')
  const id = String(offerId || '').trim()
  if (!id) throw new Error('缺少配对请求')
  const fetchImpl = input?.fetchImpl || fetch
  const res = await fetchImpl(`${apiBase}/v1/mine-host/reject-pair`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ offer_id: id }),
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string }
    throw new Error(body.message || '拒绝配对失败')
  }
}
