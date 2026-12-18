import {
  CONNECTIONS_SECRET_KEY,
  hostSecretGet,
  hostSecretRemove,
  hostSecretSet,
  SETTINGS_SECRET_KEY,
} from '../durableStore/secureKv.ts'

export { CONNECTIONS_SECRET_KEY, SETTINGS_SECRET_KEY }

export function parkedSecretKey(base: string, workspaceId: string): string {
  return `${base}::${workspaceId}`
}

export function parkLiveSecrets(workspaceId: string): void {
  parkOne(SETTINGS_SECRET_KEY, workspaceId)
  parkOne(CONNECTIONS_SECRET_KEY, workspaceId)
}

export function restoreLiveSecrets(workspaceId: string): void {
  restoreOne(SETTINGS_SECRET_KEY, workspaceId)
  restoreOne(CONNECTIONS_SECRET_KEY, workspaceId)
}

export function clearWorkspaceSecrets(workspaceId: string): void {
  hostSecretRemove(SETTINGS_SECRET_KEY)
  hostSecretRemove(CONNECTIONS_SECRET_KEY)
  hostSecretRemove(parkedSecretKey(SETTINGS_SECRET_KEY, workspaceId))
  hostSecretRemove(parkedSecretKey(CONNECTIONS_SECRET_KEY, workspaceId))
}

export function copyParkedSecrets(fromId: string, toId: string): void {
  copyOne(SETTINGS_SECRET_KEY, fromId, toId)
  copyOne(CONNECTIONS_SECRET_KEY, fromId, toId)
}

function parkOne(base: string, workspaceId: string): void {
  const live = hostSecretGet(base)
  const parked = parkedSecretKey(base, workspaceId)
  if (live == null) hostSecretRemove(parked)
  else hostSecretSet(parked, live)
}

function restoreOne(base: string, workspaceId: string): void {
  const parked = hostSecretGet(parkedSecretKey(base, workspaceId))
  if (parked == null) hostSecretRemove(base)
  else hostSecretSet(base, parked)
}

function copyOne(base: string, fromId: string, toId: string): void {
  const src = hostSecretGet(parkedSecretKey(base, fromId))
  const dest = parkedSecretKey(base, toId)
  if (src == null) hostSecretRemove(dest)
  else hostSecretSet(dest, src)
}
