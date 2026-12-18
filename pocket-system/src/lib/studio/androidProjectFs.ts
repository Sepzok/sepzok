/**
 * Android SAF project folder via projectFsRpc.
 */
import {
  hasNativeHostRpc,
  invokeNativeHostRpc,
} from '../nativeHostBridge.ts'
import {
  ProjectFsError,
  type ProjectCommandResult,
  type ProjectFsBackend,
} from '../agent/projectFs.ts'

type RpcBody = Record<string, unknown>

function callProjectFsRpc(method: string, body: RpcBody = {}): RpcBody {
  const raw = invokeNativeHostRpc(
    'projectFsRpc',
    method,
    JSON.stringify(body),
  )
  if (raw == null) {
    throw new ProjectFsError('当前环境不能选择项目文件夹')
  }
  let parsed: RpcBody
  try {
    parsed = JSON.parse(raw || '{}') as RpcBody
  } catch {
    throw new ProjectFsError('项目文件夹返回无效 JSON')
  }
  if (parsed.ok === false) {
    const body =
      parsed.body && typeof parsed.body === 'object'
        ? (parsed.body as { error?: unknown })
        : null
    const message =
      (typeof parsed.error === 'string' && parsed.error) ||
      (typeof body?.error === 'string' && body.error) ||
      '项目文件夹操作失败'
    throw new ProjectFsError(message)
  }
  return parsed
}

export function hasAndroidProjectFs(): boolean {
  return hasNativeHostRpc('projectFsRpc')
}

export function androidProjectFsStatus(): {
  label: string
  hasRoot: boolean
  filesystemRoot: string | null
} {
  const res = callProjectFsRpc('status')
  return {
    label: typeof res.label === 'string' ? res.label : '',
    hasRoot: res.hasRoot === true,
    filesystemRoot:
      typeof res.filesystemRoot === 'string' ? res.filesystemRoot : null,
  }
}

export async function androidPickProjectDirectory(): Promise<string> {
  const res = callProjectFsRpc('pick')
  const label =
    typeof res.label === 'string' && res.label.trim()
      ? res.label.trim()
      : '项目'
  return label
}

export function androidClearProjectDirectory(): void {
  callProjectFsRpc('clear')
}

export function createAndroidProjectBackend(): ProjectFsBackend {
  return {
    async list(relDir) {
      const res = callProjectFsRpc('list', { path: relDir })
      const entries = res.entries
      if (!Array.isArray(entries)) return []
      return entries.filter((x): x is string => typeof x === 'string')
    },
    async read(rel, offset, limit) {
      const body: RpcBody = { path: rel }
      if (offset != null) body.offset = offset
      if (limit != null) body.limit = limit
      const res = callProjectFsRpc('read', body)
      return typeof res.contents === 'string' ? res.contents : ''
    },
    async write(rel, contents) {
      callProjectFsRpc('write', { path: rel, contents })
    },
    async edit(rel, oldString, newString) {
      callProjectFsRpc('edit', {
        path: rel,
        old_string: oldString,
        new_string: newString,
      })
    },
    async delete(rel) {
      callProjectFsRpc('delete', { path: rel })
    },
    async rename(fromRel, toRel) {
      callProjectFsRpc('rename', { path: fromRel, to: toRel })
    },
    async runCommand(command, timeoutMs = 60_000): Promise<ProjectCommandResult> {
      const res = callProjectFsRpc('run_command', {
        command,
        timeoutMs,
      })
      return {
        exitCode: typeof res.exitCode === 'number' ? res.exitCode : 1,
        stdout: typeof res.stdout === 'string' ? res.stdout : '',
        stderr: typeof res.stderr === 'string' ? res.stderr : '',
      }
    },
  }
}
