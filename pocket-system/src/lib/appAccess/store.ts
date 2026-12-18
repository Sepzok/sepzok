import { getPocketDb } from '../db'
import {
  appAccessGrantId,
  type AppAccessGrant,
  type AppAccessScope,
} from './types'

export function grantCovers(
  grants: AppAccessGrant[],
  targetAppId: string,
  scope: AppAccessScope,
  now = Date.now(),
): boolean {
  return grants.some(
    (g) =>
      g.principal === 'agent' &&
      g.targetAppId === targetAppId &&
      g.scopes.includes(scope) &&
      (g.expiresAt == null || g.expiresAt > now),
  )
}

async function extrasTree() {
  const { durableTreeIfReady } = await import('../durableStore/runtime.ts')
  return durableTreeIfReady(true)
}

export async function listAppAccessGrants(): Promise<AppAccessGrant[]> {
  const tree = await extrasTree()
  if (tree) return tree.listGrants()
  const db = await getPocketDb()
  if (!db.objectStoreNames.contains('appAccessGrants')) return []
  return db.getAll('appAccessGrants')
}

export async function getAppAccessGrant(
  targetAppId: string,
): Promise<AppAccessGrant | undefined> {
  const tree = await extrasTree()
  if (tree) return tree.getGrant(appAccessGrantId(targetAppId))
  const db = await getPocketDb()
  if (!db.objectStoreNames.contains('appAccessGrants')) return undefined
  return db.get('appAccessGrants', appAccessGrantId(targetAppId))
}

const ALLOWED_SCOPES: readonly AppAccessScope[] = ['summarize_code', 'invoke']

function normalizeScopes(scopes: readonly AppAccessScope[]): AppAccessScope[] {
  const next = [
    ...new Set(scopes.filter((scope) => ALLOWED_SCOPES.includes(scope))),
  ]
  if (!next.length) {
    throw new Error('scopes must include invoke or summarize_code')
  }
  return next
}

async function putGrantRow(row: AppAccessGrant): Promise<AppAccessGrant> {
  const tree = await extrasTree()
  if (tree) {
    await tree.putGrant(row)
    return row
  }
  const db = await getPocketDb()
  await db.put('appAccessGrants', row)
  return row
}

export async function upsertAppAccessGrant(
  grant: Omit<AppAccessGrant, 'id'> & { id?: string },
): Promise<AppAccessGrant> {
  if (grant.principal !== 'agent') {
    throw new Error('AppAccessGrant principal must be agent')
  }
  if (!grant.targetAppId.trim()) {
    throw new Error('targetAppId required')
  }
  const existing = await getAppAccessGrant(grant.targetAppId)
  const scopes = normalizeScopes([
    ...(existing?.scopes ?? []),
    ...grant.scopes,
  ])
  const row: AppAccessGrant = {
    id: appAccessGrantId(grant.targetAppId),
    principal: 'agent',
    targetAppId: grant.targetAppId,
    scopes,
    createdAt: existing?.createdAt || grant.createdAt || Date.now(),
    expiresAt: grant.expiresAt ?? existing?.expiresAt,
  }
  return putGrantRow(row)
}

export async function revokeAppAccessGrant(targetAppId: string): Promise<void> {
  const tree = await extrasTree()
  if (tree) {
    await tree.deleteGrant(appAccessGrantId(targetAppId))
    return
  }
  const db = await getPocketDb()
  if (!db.objectStoreNames.contains('appAccessGrants')) return
  await db.delete('appAccessGrants', appAccessGrantId(targetAppId))
}

/** Drop grants pointing at a deleted app. */
export async function revokeAppAccessGrantsForTarget(
  targetAppId: string,
): Promise<void> {
  await revokeAppAccessGrant(targetAppId)
}

export async function revokeAppAccessScope(
  targetAppId: string,
  scope: AppAccessScope,
): Promise<void> {
  const existing = await getAppAccessGrant(targetAppId)
  if (!existing) return
  const next = existing.scopes.filter((row) => row !== scope)
  if (!next.length) {
    await revokeAppAccessGrant(targetAppId)
    return
  }
  await putGrantRow({ ...existing, scopes: next })
}

export async function hasInvokeGrant(targetAppId: string): Promise<boolean> {
  const grants = await listAppAccessGrants()
  return grantCovers(grants, targetAppId, 'invoke')
}

export async function hasSummarizeCodeGrant(
  targetAppId: string,
): Promise<boolean> {
  const grants = await listAppAccessGrants()
  return grantCovers(grants, targetAppId, 'summarize_code')
}
