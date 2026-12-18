/**
 * Project-root sandbox helpers + pluggable backend.
 * Path rules are shared; disk I/O is provided by the host (browser handle,
 * Android bridge, or Node test backend). Do not mirror the whole tree into
 * WorkspaceState.files.
 */

export class ProjectFsError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ProjectFsError'
  }
}

export type ProjectCommandResult = {
  exitCode: number
  stdout: string
  stderr: string
}

export type ProjectFsBackend = {
  list(relDir: string): Promise<string[]>
  read(rel: string, offset?: number, limit?: number): Promise<string>
  write(rel: string, contents: string): Promise<void>
  edit(rel: string, oldString: string, newString: string): Promise<void>
  delete(rel: string): Promise<void>
  rename(fromRel: string, toRel: string): Promise<void>
  runCommand(command: string, timeoutMs?: number): Promise<ProjectCommandResult>
}

/** Normalize and reject absolute / .. escape. Returns POSIX-ish relative path. */
export function normalizeProjectRel(rel: string): string {
  const trimmed = String(rel || '').trim().replace(/\\/g, '/')
  if (!trimmed || trimmed === '.') return '.'
  if (trimmed.startsWith('/') || /^[a-zA-Z]:/.test(trimmed)) {
    throw new ProjectFsError('路径必须相对于项目根，不能用绝对路径')
  }
  const parts = trimmed.split('/').filter((p) => p && p !== '.')
  if (parts.some((p) => p === '..')) {
    throw new ProjectFsError('路径越出项目根')
  }
  return parts.join('/') || '.'
}

let activeBackend: ProjectFsBackend | null = null
let activeRootLabel = ''

export function setProjectFsBackend(
  backend: ProjectFsBackend | null,
  rootLabel = '',
): void {
  activeBackend = backend
  activeRootLabel = rootLabel
}

export function getProjectFsBackend(): ProjectFsBackend | null {
  return activeBackend
}

export function getProjectRootLabel(): string {
  return activeRootLabel
}

function requireBackend(): ProjectFsBackend {
  if (!activeBackend) {
    throw new ProjectFsError('还没有选择项目文件夹')
  }
  return activeBackend
}

export async function projectList(relDir = '.'): Promise<string[]> {
  return requireBackend().list(normalizeProjectRel(relDir))
}

export async function projectRead(
  rel: string,
  offset?: number,
  limit?: number,
): Promise<string> {
  return requireBackend().read(normalizeProjectRel(rel), offset, limit)
}

export async function projectWrite(
  rel: string,
  contents: string,
): Promise<void> {
  await requireBackend().write(normalizeProjectRel(rel), contents)
}

export async function projectEdit(
  rel: string,
  oldString: string,
  newString: string,
): Promise<void> {
  await requireBackend().edit(
    normalizeProjectRel(rel),
    oldString,
    newString,
  )
}

export async function projectDelete(rel: string): Promise<void> {
  await requireBackend().delete(normalizeProjectRel(rel))
}

export async function projectRename(
  fromRel: string,
  toRel: string,
): Promise<void> {
  await requireBackend().rename(
    normalizeProjectRel(fromRel),
    normalizeProjectRel(toRel),
  )
}

export async function projectRunCommand(
  command: string,
  timeoutMs = 60_000,
): Promise<ProjectCommandResult> {
  const cmd = String(command || '').trim()
  if (!cmd) throw new ProjectFsError('命令不能为空')
  return requireBackend().runCommand(cmd, timeoutMs)
}

/** Recursive list of file paths under the project root (no trailing /). */
export async function projectListAllFiles(
  relDir = '.',
  out: string[] = [],
  depth = 0,
): Promise<string[]> {
  if (depth > 24) return out
  const names = await projectList(relDir)
  for (const name of names) {
    const isDir = name.endsWith('/')
    const base = isDir ? name.slice(0, -1) : name
    const rel =
      relDir === '.' ? base : `${relDir.replace(/\/$/, '')}/${base}`
    if (isDir) {
      if (base === '.git' || base === 'node_modules') continue
      await projectListAllFiles(rel, out, depth + 1)
    } else {
      out.push(rel)
    }
  }
  return out
}

/** Grep project files; returns `path:line:text` hits (capped). */
export async function projectGrep(
  pattern: string,
  maxHits = 80,
): Promise<string[]> {
  const re = new RegExp(pattern)
  const hits: string[] = []
  const files = await projectListAllFiles()
  for (const path of files) {
    let text: string
    try {
      text = await projectRead(path)
    } catch {
      continue
    }
    const lines = text.split('\n')
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!
      if (!re.test(line)) continue
      hits.push(`${path}:${i + 1}:${line}`)
      if (hits.length >= maxHits) return hits
    }
  }
  return hits
}

/** In-memory backend for unit tests (no Node fs). */
export function createMemoryProjectBackend(
  initial: Record<string, string> = {},
): ProjectFsBackend & { files: Map<string, string> } {
  const files = new Map(
    Object.entries(initial).map(([k, v]) => [normalizeProjectRel(k), v]),
  )
  return {
    files,
    async list(relDir) {
      const prefix = relDir === '.' ? '' : relDir.endsWith('/') ? relDir : `${relDir}/`
      const names = new Set<string>()
      for (const key of files.keys()) {
        if (prefix && !key.startsWith(prefix)) continue
        const rest = prefix ? key.slice(prefix.length) : key
        if (!rest) continue
        const slash = rest.indexOf('/')
        names.add(slash < 0 ? rest : `${rest.slice(0, slash)}/`)
      }
      return [...names].sort()
    },
    async read(rel, offset, limit) {
      const text = files.get(rel)
      if (text == null) throw new ProjectFsError(`文件不存在：${rel}`)
      if (offset == null && limit == null) return text
      const lines = text.split('\n')
      const start = Math.max(0, offset ?? 0)
      const end = limit == null ? lines.length : start + Math.max(0, limit)
      return lines.slice(start, end).join('\n')
    },
    async write(rel, contents) {
      files.set(rel, contents)
    },
    async edit(rel, oldString, newString) {
      const text = files.get(rel)
      if (text == null) throw new ProjectFsError(`文件不存在：${rel}`)
      const idx = text.indexOf(oldString)
      if (idx < 0) throw new ProjectFsError('找不到要替换的原文')
      if (text.indexOf(oldString, idx + 1) >= 0) {
        throw new ProjectFsError('原文在文件中出现多次，请写更长的唯一片段')
      }
      files.set(
        rel,
        text.slice(0, idx) + newString + text.slice(idx + oldString.length),
      )
    },
    async delete(rel) {
      if (!files.has(rel)) throw new ProjectFsError(`文件不存在：${rel}`)
      files.delete(rel)
    },
    async rename(fromRel, toRel) {
      const text = files.get(fromRel)
      if (text == null) throw new ProjectFsError(`文件不存在：${fromRel}`)
      files.delete(fromRel)
      files.set(toRel, text)
    },
    async runCommand(command) {
      if (command.startsWith('echo ')) {
        return {
          exitCode: 0,
          stdout: `${command.slice(5)}\n`,
          stderr: '',
        }
      }
      return {
        exitCode: 127,
        stdout: '',
        stderr: `memory backend 不执行：${command}`,
      }
    },
  }
}
