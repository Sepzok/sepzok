import { joinRel } from '../durableStore/paths.ts'
import { readJson, writeJsonAtomic } from '../durableStore/vfs.ts'
import type { Vfs } from '../durableStore/vfs.ts'
import {
  ANONYMOUS_WORKSPACE_ID,
  WORKSPACE_META_FILE,
  assertWorkspaceId,
  isBoundCloudWorkspace,
  markBoundCloudWorkspace,
  readAppliedWorkspaceId,
  workspaceDir,
  writeAppliedWorkspaceId,
  type WorkspaceMeta,
} from './id.ts'

const WORK_DIRS = [
  'apps',
  'scenes',
  'skins',
  'mascots',
  'harness',
  'grants',
  'reminders',
  'alerts',
] as const

const LEGACY_ROOT_MARKERS = [
  'apps',
  'index.json',
  'manifest.json',
  'scenes',
  'skins',
  'mascots',
  'harness',
  'grants',
  'reminders',
  'alerts',
  'library.json',
] as const

async function dirHasEntries(root: Vfs, dir: string): Promise<boolean> {
  const names = await root.list(dir).catch(() => [])
  return names.length > 0
}

export async function workspaceHasWorks(
  root: Vfs,
  workspaceId: string,
): Promise<boolean> {
  const base = workspaceDir(workspaceId)
  const index = await readJson<{ apps?: unknown[] }>(root, joinRel(base, 'index.json'))
  if (Array.isArray(index?.apps) && index.apps.length > 0) return true
  for (const file of ['chrome.json', 'library.json'] as const) {
    if (await root.exists(joinRel(base, file))) return true
  }
  for (const dir of WORK_DIRS) {
    if (await dirHasEntries(root, joinRel(base, dir))) return true
  }
  return false
}

export async function readWorkspaceMeta(root: Vfs): Promise<WorkspaceMeta | null> {
  return readJson<WorkspaceMeta>(root, WORKSPACE_META_FILE)
}

export async function writeWorkspaceMeta(
  root: Vfs,
  meta: WorkspaceMeta,
): Promise<void> {
  writeAppliedWorkspaceId(meta.applied)
  if (meta.boundCloud) markBoundCloudWorkspace()
  await writeJsonAtomic(root, WORKSPACE_META_FILE, {
    applied: assertWorkspaceId(meta.applied),
    boundCloud: meta.boundCloud === true,
  })
}

async function hasWorkspacesDir(root: Vfs): Promise<boolean> {
  return root.exists('workspaces')
}

async function hasLegacyRoot(root: Vfs): Promise<boolean> {
  for (const name of LEGACY_ROOT_MARKERS) {
    if (await root.exists(name)) return true
  }
  return false
}

/** Move unpartitioned sepzok-data root into workspaces/{id}/. */
export async function migrateLegacyRoot(
  root: Vfs,
  intoId: string,
): Promise<boolean> {
  const id = assertWorkspaceId(intoId)
  if (await hasWorkspacesDir(root)) return false
  if (!(await hasLegacyRoot(root))) return false
  const dest = workspaceDir(id)
  await root.mkdir('workspaces').catch(() => {})
  await root.mkdir(dest).catch(() => {})
  for (const name of LEGACY_ROOT_MARKERS) {
    if (!(await root.exists(name))) continue
    await root.rename(name, joinRel(dest, name))
  }
  return true
}

/**
 * First cloud bind: the anonymous directory becomes that account's workspace.
 * Later accounts never take anonymous. Does not overwrite a workspace that
 * already has works.
 */
export async function adoptAnonymousIfNeeded(
  root: Vfs,
  targetId: string,
): Promise<boolean> {
  const to = assertWorkspaceId(targetId)
  if (!to.startsWith('cloud_')) return false
  if (isBoundCloudWorkspace()) return false
  if (await workspaceHasWorks(root, to)) return false
  const src = workspaceDir(ANONYMOUS_WORKSPACE_ID)
  const dest = workspaceDir(to)
  if (!(await root.exists(src)) && !(await workspaceHasWorks(root, ANONYMOUS_WORKSPACE_ID))) {
    return false
  }
  await root.mkdir('workspaces').catch(() => {})
  if (await root.exists(dest)) await root.rmrf(dest)
  if (await root.exists(src)) await root.rename(src, dest)
  await root.mkdir(src).catch(() => {})
  return true
}

export async function persistApplied(
  root: Vfs,
  id: string,
  boundCloud = isBoundCloudWorkspace(),
): Promise<void> {
  await writeWorkspaceMeta(root, {
    applied: id,
    boundCloud,
  })
}

export async function syncAppliedFromMeta(root: Vfs): Promise<string> {
  const meta = await readWorkspaceMeta(root)
  if (meta?.applied) {
    try {
      const id = assertWorkspaceId(meta.applied)
      writeAppliedWorkspaceId(id)
      if (meta.boundCloud) markBoundCloudWorkspace()
      return id
    } catch {
      /* fall through */
    }
  }
  const applied = readAppliedWorkspaceId()
  return applied
}
