import { loadCachedCloudAccount } from '../cloud/prefs.ts'
import { getCloudSessionToken } from '../cloud/prefs.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'

export const ANONYMOUS_WORKSPACE_ID = 'anonymous'
export const APPLIED_WORKSPACE_KEY = 'sepzok.workspace.applied.v1'
export const BOUND_CLOUD_KEY = 'sepzok.workspace.boundCloud.v1'
export const WORKSPACE_META_FILE = 'workspace.json'

const ID_UNSAFE = /[^a-zA-Z0-9._-]/g
const ID_OK = /^[a-zA-Z0-9._-]+$/

export function sanitizeWorkspaceUserId(raw: string): string {
  const trimmed = String(raw || '').trim().slice(0, 80)
  const safe = trimmed.replace(ID_UNSAFE, '_')
  return safe || 'unknown'
}

export function cloudWorkspaceId(userId: string): string {
  return assertWorkspaceId(`cloud_${sanitizeWorkspaceUserId(userId)}`)
}

export function workspaceDir(id: string): string {
  return `workspaces/${assertWorkspaceId(id)}`
}

export function assertWorkspaceId(id: string): string {
  const n = String(id || '').trim()
  if (n === ANONYMOUS_WORKSPACE_ID) return n
  if (!n.startsWith('cloud_')) throw new Error('invalid workspace id')
  const rest = n.slice('cloud_'.length)
  if (!rest || !ID_OK.test(rest) || rest.includes('..')) {
    throw new Error('invalid workspace id')
  }
  return n
}

export function isCloudWorkspaceId(id: string): boolean {
  return id.startsWith('cloud_')
}

/**
 * Once-flag key for a migration that rewrites one workspace's data.
 * A device-wide flag would mark every later workspace as already migrated.
 */
export function workspaceScopedFlagKey(
  base: string,
  workspaceId: string = readAppliedWorkspaceId(),
): string {
  return `${base}.${assertWorkspaceId(workspaceId)}`
}

export type WorkspaceMeta = {
  applied: string
  boundCloud?: boolean
}

function lsGet(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null
    return hostStorageGet(key)
  } catch {
    return null
  }
}

function lsSet(key: string, value: string): void {
  try {
    if (typeof localStorage === 'undefined') return
    hostStorageSet(key, value)
  } catch {
    /* quota / private mode */
  }
}

export function readAppliedWorkspaceId(): string {
  const raw = lsGet(APPLIED_WORKSPACE_KEY)
  if (!raw) return ANONYMOUS_WORKSPACE_ID
  try {
    return assertWorkspaceId(raw)
  } catch {
    return ANONYMOUS_WORKSPACE_ID
  }
}

export function writeAppliedWorkspaceId(id: string): void {
  lsSet(APPLIED_WORKSPACE_KEY, assertWorkspaceId(id))
}

export function isBoundCloudWorkspace(): boolean {
  return lsGet(BOUND_CLOUD_KEY) === '1'
}

export function markBoundCloudWorkspace(): void {
  lsSet(BOUND_CLOUD_KEY, '1')
}

/**
 * DEV `pocket-e2e` mock account id (`src/lib/e2eAuth.ts`). Must not own a
 * cloud_* durable workspace — first-bind adopt would steal local apps, then a
 * real login switches to an empty cloud leaf and the DSH / desktop list goes
 * blank.
 */
export const E2E_MOCK_CLOUD_ACCOUNT_ID = 'e2e-user'

export function isE2eMockCloudAccountId(accountId: string): boolean {
  return String(accountId || '').trim() === E2E_MOCK_CLOUD_ACCOUNT_ID
}

/**
 * Target identity from the current session. Token without a user id keeps
 * the already-applied workspace so a half-finished login does not drop
 * into anonymous and re-adopt.
 * E2E mock sessions keep the already-applied workspace (no cloud_e2e-user leaf).
 */
export function desiredWorkspaceId(): string {
  const token = getCloudSessionToken()
  const account = loadCachedCloudAccount()
  const accountId = account?.id?.trim() || ''
  if (token && accountId) {
    if (isE2eMockCloudAccountId(accountId)) return readAppliedWorkspaceId()
    return cloudWorkspaceId(accountId)
  }
  if (token) return readAppliedWorkspaceId()
  return ANONYMOUS_WORKSPACE_ID
}
