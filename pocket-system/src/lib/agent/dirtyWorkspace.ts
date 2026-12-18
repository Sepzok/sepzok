import { isPlanDocPath } from '../studio/planFiles.ts'
import {
  cleanPath,
  parseFileToolArgs,
  workspacePathFromArgs,
} from './tools/paths.ts'

export type DirtyFilePatch = {
  files?: Record<string, string>
  deletedPaths?: string[]
}

const FILE_MUTATING = new Set(['write_file', 'edit_file', 'delete_file'])

/** Paths whose body changed or disappeared — never the rest of the tree. */
export function workspaceFileDiff(
  before: Record<string, string>,
  after: Record<string, string>,
): DirtyFilePatch {
  const files: Record<string, string> = {}
  const deletedPaths: string[] = []
  for (const [path, body] of Object.entries(after)) {
    if (before[path] !== body) files[path] = body
  }
  for (const path of Object.keys(before)) {
    if (!(path in after)) deletedPaths.push(path)
  }
  return {
    ...(Object.keys(files).length ? { files } : {}),
    ...(deletedPaths.length ? { deletedPaths } : {}),
  }
}

/** Only the paths this tool changed — never the rest of the workspace. */
export function toolDirtyPatch(
  toolName: string | undefined,
  toolArgs: string | undefined,
  workspaceFiles: Record<string, string>,
  isError?: boolean,
): DirtyFilePatch {
  if (isError || !toolName || !FILE_MUTATING.has(toolName)) return {}
  let path = ''
  try {
    path = cleanPath(workspacePathFromArgs(parseFileToolArgs(toolArgs || '')))
  } catch {
    return {}
  }
  if (!path) return {}
  if (toolName === 'delete_file') return { deletedPaths: [path] }
  const body = workspaceFiles[path]
  if (typeof body !== 'string') return {}
  return { files: { [path]: body } }
}

/** Merge a dirty tool_end patch. Does not replace the whole tree. */
export function mergeDirtyFileMap(
  current: Record<string, string>,
  patch: DirtyFilePatch,
): Record<string, string> {
  const next = { ...current }
  if (patch.files) {
    for (const [key, body] of Object.entries(patch.files)) {
      next[key] = body
    }
  }
  for (const path of patch.deletedPaths || []) {
    delete next[path]
  }
  return next
}

export function resolveRunFiles(
  current: Record<string, string>,
  live: Record<string, string> | null | undefined,
  resultFiles?: Record<string, string>,
): Record<string, string> {
  if (resultFiles && Object.keys(resultFiles).length > 0) {
    return { ...resultFiles }
  }
  return { ...(live ?? current) }
}

/**
 * Native meta-only persist: never overwrite or resurrect code files when disk
 * already holds code (the native agent owns durable bodies on disk). Only seed
 * non-plan code bodies onto an unseeded disk that has no code files yet.
 */
export function codeBodiesToFlushOntoDisk(
  disk: Record<string, string>,
  live: Record<string, string>,
): Record<string, string> {
  const hasDiskCode = Object.keys(disk).some((path) => !isPlanDocPath(path))
  if (hasDiskCode) return {}
  const out: Record<string, string> = {}
  for (const [path, body] of Object.entries(live)) {
    if (isPlanDocPath(path)) continue
    out[path] = body
  }
  return out
}

export function mergeDiskAndLiveWorkingSet(
  disk: Record<string, string>,
  live: Record<string, string> | null | undefined,
): Record<string, string> {
  // Native runs write directly to disk (including edits and deletes).
  // Disk is the single source of truth; stale in-memory live files must not
  // overwrite newly written pages or resurrect deleted files.
  if (Object.keys(disk).length > 0) {
    return { ...disk }
  }
  return { ...(live || {}) }
}
