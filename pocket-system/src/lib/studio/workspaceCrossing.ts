/**
 * Unique exits that turn a workspace into bytes that may cross a process /
 * JS↔Native / JSON / second-WebView boundary. Callers must not stringify
 * `workspace.files` / `app.files` themselves.
 *
 * Index and dirty patch carry paths (and char counts) only — never file bodies.
 * Bodies stay on disk or in the single hot map; a crossing loads one path.
 */
export const EXTERNAL_BIN_STUB_HEAD = '/* sepzap-external-bin:'

export type WorkspaceIndexEntry = {
  path: string
  chars: number
}

export type WorkspaceIndex = {
  files: WorkspaceIndexEntry[]
}

export type WorkspaceDirtyPatch = {
  dirtyPaths: string[]
  deletedPaths: string[]
  chars: Record<string, number>
}

export function isExternalBinStub(body: string): boolean {
  return body.startsWith(EXTERNAL_BIN_STUB_HEAD)
}

export function isDataUrlBody(body: string): boolean {
  return body.startsWith('data:')
}

export function externalBinStub(path: string, chars: number): string {
  return `${EXTERNAL_BIN_STUB_HEAD} ${path} chars=${chars} */`
}

/** Bodies that must not ride a crossing: data URLs and already-stubbed bins. */
export function crossingBody(path: string, body: string): string {
  if (isExternalBinStub(body)) return body
  if (isDataUrlBody(body)) return externalBinStub(path, body.length)
  return body
}

export function workspaceIndex(files: Record<string, string>): WorkspaceIndex {
  const paths = Object.keys(files).sort()
  return {
    files: paths.map((path) => ({
      path,
      chars: (files[path] ?? '').length,
    })),
  }
}

export function workspaceDirtyPatch(
  files: Record<string, string>,
  dirtyPaths: Iterable<string>,
  deletedPaths: Iterable<string> = [],
): WorkspaceDirtyPatch {
  const dirty = [...new Set(dirtyPaths)].filter((path) => path in files).sort()
  const chars: Record<string, number> = {}
  for (const path of dirty) {
    chars[path] = (files[path] ?? '').length
  }
  return {
    dirtyPaths: dirty,
    deletedPaths: [...new Set(deletedPaths)].sort(),
    chars,
  }
}

export function encodeWorkspaceIndex(index: WorkspaceIndex): string {
  return JSON.stringify(index)
}

export function encodeWorkspaceDirtyPatch(patch: WorkspaceDirtyPatch): string {
  return JSON.stringify(patch)
}

export function parseWorkspaceIndex(raw: unknown): WorkspaceIndex {
  const files: WorkspaceIndexEntry[] = []
  const list =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as { files?: unknown }).files
      : raw
  if (!Array.isArray(list)) return { files }
  for (const row of list) {
    if (!row || typeof row !== 'object') continue
    const path =
      typeof (row as { path?: unknown }).path === 'string'
        ? (row as { path: string }).path.trim()
        : ''
    if (!path) continue
    const n = Number((row as { chars?: unknown }).chars)
    files.push({
      path,
      chars: Number.isFinite(n) && n >= 0 ? n : 0,
    })
  }
  return { files }
}
