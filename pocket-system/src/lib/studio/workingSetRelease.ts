import { writeAppFiles } from '../db.ts'
import { isEmptyStarterApp } from './emptyStarter.ts'
import {
  crossingBody,
  isDataUrlBody,
  workspaceIndex,
  type WorkspaceIndexEntry,
} from './workspaceCrossing.ts'

/** Keep meta + the currently open file. Other bodies stay on disk. */
export function slimWorkingSet(
  files: Record<string, string>,
  openPath: string,
): Record<string, string> {
  const keep = openPath.trim() || 'index.html'
  const out: Record<string, string> = {}
  if (keep in files) {
    out[keep] = crossingBody(keep, files[keep] ?? '')
  }
  return out
}

export function workingSetIndex(files: Record<string, string>): WorkspaceIndexEntry[] {
  return workspaceIndex(files).files
}

export async function persistWorkspaceFiles(
  appId: string,
  files: Record<string, string>,
): Promise<void> {
  if (!appId) return
  await writeAppFiles(appId, files)
}

/** Seed native disk only when there is no real app tree yet. */
export function shouldSeedNativeWorkspace(
  disk: Record<string, string> | null | undefined,
): boolean {
  if (!disk || !Object.keys(disk).length) return true
  return isEmptyStarterApp(disk)
}

/**
 * Files to write before a native run.
 * A failed disk read must not look like an empty tree.
 */
export function filesToSeedNativeWorkspace(
  read:
    | { ok: true; disk: Record<string, string> | null | undefined }
    | { ok: false },
  memory: Record<string, string>,
): Record<string, string> | null {
  if (!read.ok) return null
  if (!shouldSeedNativeWorkspace(read.disk)) return null
  return memory
}

export function externalizeOpenFiles(
  files: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [path, body] of Object.entries(files)) {
    out[path] = isDataUrlBody(body) ? crossingBody(path, body) : body
  }
  return out
}
