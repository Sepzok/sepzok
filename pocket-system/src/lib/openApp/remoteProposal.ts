/**
 * Guest edits on another person's device → proposal; authority accepts/rejects.
 * Only for circle: other (linked). Never for mine-circle self-confirm.
 */

import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import { isMinePeerOrigin } from '../mineBridge.ts'

export const REMOTE_PROPOSALS_KEY = 'sepzok.remoteProposals.v1'

export type RemoteProposalStatus = 'pending' | 'accepted' | 'rejected'

export type RemoteProposal = {
  id: string
  packageKey: string
  packageName: string
  /** Authority peer origin (other device). */
  toAuthorityOrigin: string
  fromDeviceId: string
  /** One-line human summary of what changed. */
  summary: string
  /** Optional storage bag patch (key → value). */
  storagePatch?: Record<string, string>
  status: RemoteProposalStatus
  createdAt: number
  updatedAt: number
}

function loadAll(): RemoteProposal[] {
  try {
    const raw = hostStorageGet(REMOTE_PROPOSALS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isProposal)
  } catch {
    return []
  }
}

function isProposal(row: unknown): row is RemoteProposal {
  if (!row || typeof row !== 'object') return false
  const r = row as Record<string, unknown>
  return (
    typeof r.id === 'string' &&
    typeof r.packageKey === 'string' &&
    typeof r.toAuthorityOrigin === 'string' &&
    typeof r.fromDeviceId === 'string' &&
    typeof r.summary === 'string' &&
    (r.status === 'pending' ||
      r.status === 'accepted' ||
      r.status === 'rejected')
  )
}

function saveAll(rows: RemoteProposal[]): void {
  try {
    hostStorageSet(REMOTE_PROPOSALS_KEY, JSON.stringify(rows))
  } catch {
    /* ignore */
  }
}

function newId(): string {
  return `rp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

/**
 * Guest submits edits for the other device to confirm.
 * Rejects if authority origin is a mine-circle device (no self-confirm).
 */
export function submitRemoteProposal(input: {
  packageKey: string
  packageName: string
  toAuthorityOrigin: string
  fromDeviceId: string
  summary: string
  storagePatch?: Record<string, string>
}): RemoteProposal {
  const origin = input.toAuthorityOrigin.trim().replace(/\/+$/, '')
  const packageKey = input.packageKey.trim()
  if (!origin || !packageKey) {
    throw new Error('proposal_missing_target')
  }
  // Mine circle must not receive "confirm with yourself" proposals.
  if (isMinePeerOrigin(origin) || origin.startsWith('cloud:')) {
    throw new Error('proposal_mine_forbidden')
  }
  const now = Date.now()
  const row: RemoteProposal = {
    id: newId(),
    packageKey,
    packageName: (input.packageName || packageKey).slice(0, 64),
    toAuthorityOrigin: origin,
    fromDeviceId: input.fromDeviceId.trim() || 'guest',
    summary: (input.summary || '有改动').slice(0, 200),
    ...(input.storagePatch ? { storagePatch: { ...input.storagePatch } } : {}),
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  }
  const all = loadAll()
  all.unshift(row)
  saveAll(all)
  return row
}

export function listPendingRemoteProposals(): RemoteProposal[] {
  return loadAll().filter((r) => r.status === 'pending')
}

function normalizeOrigin(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\/+$/, '')
}

/**
 * Pending proposals whose authority is one of these origins (this device).
 * Guest outbound rows (to another peer) stay out of the local accept inbox.
 */
export function listPendingRemoteProposalsForAuthority(
  authorityOrigins: string[],
): RemoteProposal[] {
  const want = new Set(
    authorityOrigins.map(normalizeOrigin).filter(Boolean),
  )
  if (want.size === 0) return []
  return listPendingRemoteProposals().filter((r) =>
    want.has(normalizeOrigin(r.toAuthorityOrigin)),
  )
}

export function listRemoteProposals(): RemoteProposal[] {
  return loadAll()
}

export function getRemoteProposal(id: string): RemoteProposal | null {
  return loadAll().find((r) => r.id === id) ?? null
}

/**
 * Authority accepts — only then may tip merge run (caller applies patch).
 * Returns null if missing or not pending.
 */
export function acceptRemoteProposal(id: string): RemoteProposal | null {
  const all = loadAll()
  const i = all.findIndex((r) => r.id === id)
  if (i < 0) return null
  const row = all[i]!
  if (row.status !== 'pending') return null
  const next: RemoteProposal = {
    ...row,
    status: 'accepted',
    updatedAt: Date.now(),
  }
  all[i] = next
  saveAll(all)
  return next
}

export function rejectRemoteProposal(id: string): RemoteProposal | null {
  const all = loadAll()
  const i = all.findIndex((r) => r.id === id)
  if (i < 0) return null
  const row = all[i]!
  if (row.status !== 'pending') return null
  const next: RemoteProposal = {
    ...row,
    status: 'rejected',
    updatedAt: Date.now(),
  }
  all[i] = next
  saveAll(all)
  return next
}

/** Engine gate: guest patch must not write authority tip without accepted proposal. */
export function mayWriteAuthorityTipFromProposal(
  proposalId: string,
): boolean {
  const row = getRemoteProposal(proposalId)
  return row?.status === 'accepted'
}

/**
 * After accept: merge storagePatch into the local tip for packageKey.
 * No-op patch is success; missing app / not accepted fails visibly.
 */
export async function applyAcceptedProposalToLocalTip(
  proposalId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!mayWriteAuthorityTipFromProposal(proposalId)) {
    return { ok: false, error: 'proposal_not_accepted' }
  }
  const row = getRemoteProposal(proposalId)
  if (!row) return { ok: false, error: 'proposal_missing' }
  if (!row.storagePatch || Object.keys(row.storagePatch).length === 0) {
    return { ok: true }
  }
  const { listApps, replaceAppStorage } = await import('../db.ts')
  const apps = await listApps()
  const app = apps.find(
    (a) =>
      (a.packageKey && a.packageKey.trim() === row.packageKey) ||
      a.id === row.packageKey,
  )
  if (!app) return { ok: false, error: 'app_not_found' }
  await replaceAppStorage(app.id, { ...row.storagePatch })
  return { ok: true }
}
