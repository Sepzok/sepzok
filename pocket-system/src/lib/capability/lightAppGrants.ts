/**
 * Host-local grants for pkg:/light: invoke (web, including unpaired).
 * Gateway has no pkg:/light: connections; these grants stay on the host
 * and show up in the same permissions list as gateway grants.
 */
import type { GatewayGrant } from '../gateway/types.ts'
import { isLightAppConnectionId } from './lightAppInvoke.ts'

export type LightAppGrantAudit = {
  at: number
  action: 'grant' | 'invoke' | 'deny'
  principal: string
  connectionId: string
  capabilities: string[]
}

const GRANT_KEY = 'sepzok.light-app-grants.v1'
const AUDIT_KEY = 'sepzok.light-app-grant-audit.v1'
const AUDIT_CAP = 200

let memoryGrants: GatewayGrant[] = []
let memoryAudit: LightAppGrantAudit[] = []
let hydrated = false

function storage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null
    return localStorage
  } catch {
    return null
  }
}

function hydrate(): void {
  if (hydrated) return
  hydrated = true
  const store = storage()
  if (!store) return
  try {
    const raw = store.getItem(GRANT_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as unknown
      if (Array.isArray(parsed)) {
        memoryGrants = parsed.filter(isGrantRow)
      }
    }
  } catch {
    memoryGrants = []
  }
  try {
    const raw = store.getItem(AUDIT_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as unknown
      if (Array.isArray(parsed)) {
        memoryAudit = parsed.filter(isAuditRow).slice(-AUDIT_CAP)
      }
    }
  } catch {
    memoryAudit = []
  }
}

function persist(): void {
  const store = storage()
  if (!store) return
  try {
    store.setItem(GRANT_KEY, JSON.stringify(memoryGrants))
    store.setItem(AUDIT_KEY, JSON.stringify(memoryAudit.slice(-AUDIT_CAP)))
  } catch {
    /* quota / private mode */
  }
}

function isGrantRow(row: unknown): row is GatewayGrant {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return false
  const rec = row as Record<string, unknown>
  return (
    typeof rec.principal === 'string' &&
    rec.principal.trim().startsWith('app:') &&
    typeof rec.connectionId === 'string' &&
    isLightAppConnectionId(rec.connectionId.trim()) &&
    Array.isArray(rec.capabilities)
  )
}

function isAuditRow(row: unknown): row is LightAppGrantAudit {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return false
  const rec = row as Record<string, unknown>
  return (
    typeof rec.at === 'number' &&
    (rec.action === 'grant' || rec.action === 'invoke' || rec.action === 'deny') &&
    typeof rec.principal === 'string' &&
    typeof rec.connectionId === 'string' &&
    Array.isArray(rec.capabilities)
  )
}

export function lightAppGrantId(principal: string, connectionId: string): string {
  return `${principal.trim()}\0${connectionId.trim()}`
}

export function listLightAppGrants(): GatewayGrant[] {
  hydrate()
  return memoryGrants.map((row) => ({
    principal: row.principal,
    connectionId: row.connectionId,
    capabilities: [...row.capabilities],
    enabled: row.enabled !== false,
  }))
}

export function listLightAppGrantAudit(): LightAppGrantAudit[] {
  hydrate()
  return memoryAudit.map((row) => ({ ...row, capabilities: [...row.capabilities] }))
}

export function upsertLightAppGrant(grant: GatewayGrant): GatewayGrant {
  hydrate()
  const principal = grant.principal.trim()
  const connectionId = grant.connectionId.trim()
  if (!principal.startsWith('app:')) {
    throw new Error('light-app grant principal must be app:{id}')
  }
  if (!isLightAppConnectionId(connectionId)) {
    throw new Error('light-app grant connectionId must be pkg: or light:')
  }
  const capabilities = [
    ...new Set(
      (grant.capabilities || []).map((cap) => String(cap).trim()).filter(Boolean),
    ),
  ]
  const next: GatewayGrant = {
    principal,
    connectionId,
    capabilities,
    enabled: grant.enabled !== false,
  }
  const at = memoryGrants.findIndex(
    (row) =>
      row.principal === principal && row.connectionId === connectionId,
  )
  if (at >= 0) {
    const merged = [
      ...new Set([
        ...(next.enabled === false ? [] : memoryGrants[at].capabilities),
        ...capabilities,
      ]),
    ]
    memoryGrants[at] = {
      ...next,
      capabilities: next.enabled === false ? capabilities : merged,
    }
  } else {
    memoryGrants.push(next)
  }
  appendLightAppGrantAudit({
    at: Date.now(),
    action: 'grant',
    principal,
    connectionId,
    capabilities: memoryGrants[at >= 0 ? at : memoryGrants.length - 1].capabilities,
  })
  persist()
  return memoryGrants[at >= 0 ? at : memoryGrants.length - 1]
}

export function hasLightAppGrant(
  principal: string,
  connectionId: string,
  name: string,
): boolean {
  hydrate()
  const cap = name.trim()
  if (!cap) return false
  return memoryGrants.some(
    (row) =>
      row.principal === principal.trim() &&
      row.connectionId === connectionId.trim() &&
      row.enabled !== false &&
      row.capabilities.includes(cap),
  )
}

/** True when the caller already granted this pkg:/light: connection (any route). */
export function hasAnyEnabledLightAppGrant(
  principal: string,
  connectionId: string,
): boolean {
  hydrate()
  const p = principal.trim()
  const id = connectionId.trim()
  if (!p || !id) return false
  return memoryGrants.some(
    (row) =>
      row.principal === p &&
      row.connectionId === id &&
      row.enabled !== false,
  )
}

export function appendLightAppGrantAudit(row: LightAppGrantAudit): void {
  hydrate()
  memoryAudit.push({
    ...row,
    capabilities: [...row.capabilities],
  })
  if (memoryAudit.length > AUDIT_CAP) {
    memoryAudit = memoryAudit.slice(-AUDIT_CAP)
  }
  persist()
}

export function revokeLightAppGrantsForPrincipal(principal: string): void {
  hydrate()
  const key = principal.trim()
  const removed = memoryGrants.filter((row) => row.principal === key)
  if (!removed.length) return
  memoryGrants = memoryGrants.filter((row) => row.principal !== key)
  const at = Date.now()
  for (const row of removed) {
    memoryAudit.push({
      at,
      action: 'deny',
      principal: row.principal,
      connectionId: row.connectionId,
      capabilities: [...row.capabilities],
    })
  }
  if (memoryAudit.length > AUDIT_CAP) {
    memoryAudit = memoryAudit.slice(-AUDIT_CAP)
  }
  persist()
}

/** Grants and audit as parked per workspace (same shape as the live rows). */
export type LightAppGrantsSnapshot = {
  grants: GatewayGrant[]
  audit: LightAppGrantAudit[]
}

export function snapshotLightAppGrantsLive(): LightAppGrantsSnapshot {
  hydrate()
  return {
    grants: memoryGrants.map((row) => ({
      ...row,
      capabilities: [...row.capabilities],
    })),
    audit: memoryAudit.map((row) => ({
      ...row,
      capabilities: [...row.capabilities],
    })),
  }
}

/** Replace live grants and audit; `null` leaves the device with none. */
export function applyLightAppGrantsLive(
  snapshot: Partial<LightAppGrantsSnapshot> | null,
): void {
  const grants = Array.isArray(snapshot?.grants) ? snapshot.grants : []
  const audit = Array.isArray(snapshot?.audit) ? snapshot.audit : []
  memoryGrants = grants.filter(isGrantRow).map((row) => ({
    ...row,
    capabilities: [...row.capabilities],
  }))
  memoryAudit = audit
    .filter(isAuditRow)
    .slice(-AUDIT_CAP)
    .map((row) => ({ ...row, capabilities: [...row.capabilities] }))
  hydrated = true
  persist()
}

export function blankLightAppGrantsLive(): void {
  applyLightAppGrantsLive(null)
}

export function resetLightAppGrantsForTests(): void {
  memoryGrants = []
  memoryAudit = []
  hydrated = true
  const store = storage()
  try {
    store?.removeItem(GRANT_KEY)
    store?.removeItem(AUDIT_KEY)
  } catch {
    /* ignore */
  }
}
