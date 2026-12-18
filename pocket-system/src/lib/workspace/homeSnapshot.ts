import { joinRel } from '../durableStore/paths.ts'
import { readJson, writeJsonAtomic } from '../durableStore/vfs.ts'
import type { Vfs } from '../durableStore/vfs.ts'
import {
  applyLiveHomeSnapshotRaw,
  blankHomeSnapshotLive,
  HOME_SNAPSHOT_KEY,
  snapshotLiveHomeSnapshotRaw,
} from '../homeSnapshot.ts'
import { workspaceDir } from './id.ts'

export type WorkspaceHomeSnapshot = {
  [HOME_SNAPSHOT_KEY]?: string
}

export function homeSnapshotPath(workspaceId: string): string {
  return joinRel(workspaceDir(workspaceId), 'home-snapshot.json')
}

export function snapshotLiveHomeSnapshot(): WorkspaceHomeSnapshot {
  const raw = snapshotLiveHomeSnapshotRaw()
  return raw != null ? { [HOME_SNAPSHOT_KEY]: raw } : {}
}

export function applyLiveHomeSnapshot(stored: WorkspaceHomeSnapshot | null): void {
  const raw = stored?.[HOME_SNAPSHOT_KEY]
  applyLiveHomeSnapshotRaw(typeof raw === 'string' ? raw : null)
}

export async function parkHomeSnapshot(
  root: Vfs,
  workspaceId: string,
  snapshot: WorkspaceHomeSnapshot = snapshotLiveHomeSnapshot(),
): Promise<void> {
  await writeJsonAtomic(root, homeSnapshotPath(workspaceId), snapshot)
}

export async function restoreHomeSnapshot(
  root: Vfs,
  workspaceId: string,
): Promise<void> {
  const stored = await readJson<WorkspaceHomeSnapshot>(
    root,
    homeSnapshotPath(workspaceId),
  )
  applyLiveHomeSnapshot(stored)
}

export async function copyHomeSnapshot(
  root: Vfs,
  fromId: string,
  toId: string,
): Promise<void> {
  const stored = await readJson<WorkspaceHomeSnapshot>(
    root,
    homeSnapshotPath(fromId),
  )
  await writeJsonAtomic(root, homeSnapshotPath(toId), stored || {})
}

export { blankHomeSnapshotLive }
