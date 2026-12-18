import { getCloudSessionToken } from '../../../../src/lib/cloud/prefs.ts'
import { getBackendSessionToken } from '../../../../src/lib/cloud/backendSessions.ts'
import {
  isSepzokOfficialUrl,
  officialNetworkAllowed,
} from '../../../../src/lib/cloud/officialNetwork.ts'
import { resolveServiceApiBase } from '../../../../src/lib/cloud/serviceProfile.ts'
import { notePeerOwnerBind } from './store.ts'
import type { HostedClaimPrep } from '../../../../src/lib/mineBridge.ts'
export type { HostedClaimPrep } from '../../../../src/lib/mineBridge.ts'

function normalizeOrigin(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\/+$/, '')
    .toLowerCase()
}

function officialToken(): string {
  return (
    getBackendSessionToken('cloud-official') || getCloudSessionToken() || ''
  )
}

function officialBase(): string {
  return (resolveServiceApiBase() || '').replace(/\/$/, '')
}



/**
 * Owner binding is a capability of an already-paired node.
 * The node advertises `capabilities.owner_bind`. This client does not
 * classify hosts by a fixed name. When the capability is on, the account
 * API (only if this build baked one) issues a permit for that node's origin.
 */
export async function prepareOfficialHostedClaim(
  origin: string,
  fetchImpl: typeof fetch = fetch,
  overrides?: { apiBase?: string; token?: string; networkAllowed?: boolean },
): Promise<HostedClaimPrep> {
  const normalized = String(origin || '')
    .trim()
    .replace(/\/+$/, '')
  if (!normalized) {
    throw new Error('mine_claim_need_pair')
  }
  const networkAllowed = overrides?.networkAllowed ?? officialNetworkAllowed()
  if (!networkAllowed && isSepzokOfficialUrl(normalized)) {
    throw new Error('mine_claim_official_host_refused')
  }
  const capRes = await fetchImpl(`${normalized}/v1`)
  if (!capRes.ok) {
    throw new Error('mine_claim_capability_unavailable')
  }
  const capBody = (await capRes.json()) as {
    capabilities?: { owner_bind?: unknown }
  }
  const ownerBind = capBody.capabilities?.owner_bind === true
  notePeerOwnerBind(normalized, ownerBind)
  if (!ownerBind) return { ownerBind: false }
  if (!networkAllowed) {
    throw new Error('mine_claim_owner_bind_unavailable')
  }
  const base = String(overrides?.apiBase || officialBase() || '').replace(
    /\/$/,
    '',
  )
  if (!base) {
    throw new Error('mine_claim_owner_bind_unavailable')
  }
  const policyRes = await fetchImpl(`${base}/v1/mine-host/policy`)
  if (!policyRes.ok) {
    throw new Error('mine_claim_policy_unavailable')
  }
  const policy = (await policyRes.json()) as { ownerBind?: boolean }
  if (!policy.ownerBind) return { ownerBind: true }

  const token = String(overrides?.token || officialToken() || '')
  if (!token) {
    throw new Error('mine_claim_need_login')
  }
  const hostRes = await fetchImpl(`${base}/v1/mine-host`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (hostRes.status === 404) {
    throw new Error('mine_claim_not_owner')
  }
  if (!hostRes.ok) {
    throw new Error('mine_claim_host_unavailable')
  }
  const host = (await hostRes.json()) as { apiBase?: string }
  if (normalizeOrigin(host.apiBase || '') !== normalizeOrigin(normalized)) {
    throw new Error('mine_claim_not_owner')
  }
  const permitRes = await fetchImpl(`${base}/v1/mine-host/claim-permit`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!permitRes.ok) {
    throw new Error('mine_claim_permit_failed')
  }
  const issued = (await permitRes.json()) as { permit?: string }
  if (!issued.permit) {
    throw new Error('mine_claim_permit_failed')
  }
  return { ownerBind: true, claimPermit: issued.permit }
}
