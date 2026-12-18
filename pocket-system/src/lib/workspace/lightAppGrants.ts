import { joinRel } from '../durableStore/paths.ts'
import { readJson, writeJsonAtomic } from '../durableStore/vfs.ts'
import type { Vfs } from '../durableStore/vfs.ts'
import {
  applyLightAppGrantsLive,
  snapshotLightAppGrantsLive,
  type LightAppGrantsSnapshot,
} from '../capability/lightAppGrants.ts'
import { workspaceDir } from './id.ts'

/**
 * Light-app grants are consent given to apps in one workspace's catalog,
 * so they park with that workspace like its connections do.
 */
export function lightAppGrantsPath(workspaceId: string): string {
  return joinRel(workspaceDir(workspaceId), 'light-app-grants.json')
}

export async function parkLightAppGrants(
  root: Vfs,
  workspaceId: string,
  snapshot: LightAppGrantsSnapshot = snapshotLightAppGrantsLive(),
): Promise<void> {
  await writeJsonAtomic(root, lightAppGrantsPath(workspaceId), snapshot)
}

export async function restoreLightAppGrants(
  root: Vfs,
  workspaceId: string,
): Promise<void> {
  const stored = await readJson<Partial<LightAppGrantsSnapshot>>(
    root,
    lightAppGrantsPath(workspaceId),
  )
  applyLightAppGrantsLive(stored)
}

export async function copyLightAppGrants(
  root: Vfs,
  fromId: string,
  toId: string,
): Promise<void> {
  const stored = await readJson<Partial<LightAppGrantsSnapshot>>(
    root,
    lightAppGrantsPath(fromId),
  )
  await writeJsonAtomic(root, lightAppGrantsPath(toId), stored || {})
}
