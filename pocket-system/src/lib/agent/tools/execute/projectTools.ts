import {
  getProjectFsBackend,
  getProjectRootLabel,
  projectDelete,
  projectEdit,
  projectGrep,
  projectList,
  projectRead,
  projectRename,
  projectRunCommand,
  projectWrite,
  ProjectFsError,
} from '../../projectFs.ts'
import type { ToolCall, ToolResult, WorkspaceState } from '../types.ts'
import { formatTurnDiff, markMutated, noteTurnBodies } from '../workspace.ts'
import { parseFileToolArgs } from '../paths.ts'

async function readProjectBody(path: string): Promise<string | null> {
  try {
    return await projectRead(path)
  } catch {
    return null
  }
}

/** Coding session tagged with a project root (even if the FS backend was cleared). */
function isProjectWorkspace(workspace: WorkspaceState): boolean {
  return Boolean(workspace.projectRootLabel?.trim())
}

function missingProjectBackend(call: ToolCall): ToolResult {
  return {
    toolCallId: call.id,
    name: call.name,
    content: '还没有选择项目文件夹；项目对话不能改轻应用正文',
    isError: true,
  }
}

export async function execProjectAwareListFiles(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult | null> {
  if (!isProjectWorkspace(workspace)) return null
  if (!getProjectFsBackend()) return missingProjectBackend(call)
  const args = parseFileToolArgs(call.arguments)
  const dir = typeof args.path === 'string' ? args.path : '.'
  try {
    const names = await projectList(dir)
    return {
      toolCallId: call.id,
      name: call.name,
      content: names.length
        ? `项目根 ${getProjectRootLabel()}\n${names.join('\n')}`
        : `项目根 ${getProjectRootLabel()}\n（空目录）`,
    }
  } catch (err) {
    return {
      toolCallId: call.id,
      name: call.name,
      content: err instanceof Error ? err.message : String(err),
      isError: true,
    }
  }
}

export async function execProjectAwareReadFile(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult | null> {
  if (!isProjectWorkspace(workspace)) return null
  if (!getProjectFsBackend()) return missingProjectBackend(call)
  const args = parseFileToolArgs(call.arguments)
  const path = String(args.path || '')
  try {
    const text = await projectRead(
      path,
      typeof args.offset === 'number' ? args.offset : undefined,
      typeof args.limit === 'number' ? args.limit : undefined,
    )
    workspace.readPaths.add(path)
    return { toolCallId: call.id, name: call.name, content: text }
  } catch (err) {
    return {
      toolCallId: call.id,
      name: call.name,
      content: err instanceof Error ? err.message : String(err),
      isError: true,
    }
  }
}

export async function execProjectAwareWriteFile(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult | null> {
  if (!isProjectWorkspace(workspace)) return null
  if (!getProjectFsBackend()) return missingProjectBackend(call)
  const args = parseFileToolArgs(call.arguments)
  const path = String(args.path || '')
  const contents = String(args.contents ?? '')
  try {
    const before = await readProjectBody(path)
    await projectWrite(path, contents)
    markMutated(workspace, path)
    noteTurnBodies(workspace, path, before, contents)
    workspace.readPaths.add(path)
    return {
      toolCallId: call.id,
      name: call.name,
      content: `已写入 ${path}（${contents.length} 字符）`,
    }
  } catch (err) {
    return {
      toolCallId: call.id,
      name: call.name,
      content: err instanceof Error ? err.message : String(err),
      isError: true,
    }
  }
}

export async function execProjectAwareEditFile(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult | null> {
  if (!isProjectWorkspace(workspace)) return null
  if (!getProjectFsBackend()) return missingProjectBackend(call)
  const args = parseFileToolArgs(call.arguments)
  const path = String(args.path || '')
  const oldString = String(args.old_string ?? args.oldString ?? '')
  const newString = String(args.new_string ?? args.newString ?? '')
  try {
    const before = await readProjectBody(path)
    await projectEdit(path, oldString, newString)
    markMutated(workspace, path)
    noteTurnBodies(workspace, path, before, await readProjectBody(path))
    return {
      toolCallId: call.id,
      name: call.name,
      content: `已修改 ${path}`,
    }
  } catch (err) {
    return {
      toolCallId: call.id,
      name: call.name,
      content: err instanceof Error ? err.message : String(err),
      isError: true,
    }
  }
}

export async function execProjectAwareDeleteFile(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult | null> {
  if (!isProjectWorkspace(workspace)) return null
  if (!getProjectFsBackend()) return missingProjectBackend(call)
  const args = parseFileToolArgs(call.arguments)
  const path = String(args.path || '')
  try {
    const before = await readProjectBody(path)
    await projectDelete(path)
    markMutated(workspace, path)
    noteTurnBodies(workspace, path, before, null)
    return {
      toolCallId: call.id,
      name: call.name,
      content: `已删除 ${path}`,
    }
  } catch (err) {
    return {
      toolCallId: call.id,
      name: call.name,
      content: err instanceof Error ? err.message : String(err),
      isError: true,
    }
  }
}

export async function execProjectAwareGrepFile(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult | null> {
  if (!isProjectWorkspace(workspace)) return null
  if (!getProjectFsBackend()) return missingProjectBackend(call)
  let args: Record<string, unknown>
  try {
    args = JSON.parse(call.arguments || '{}') as Record<string, unknown>
  } catch {
    return {
      toolCallId: call.id,
      name: call.name,
      content: '参数不是合法 JSON',
      isError: true,
    }
  }
  const pattern = String(args.pattern || args.query || '').trim()
  if (!pattern) {
    return {
      toolCallId: call.id,
      name: call.name,
      content: 'pattern 不能为空',
      isError: true,
    }
  }
  try {
    const hits = await projectGrep(pattern)
    return {
      toolCallId: call.id,
      name: call.name,
      content: hits.length ? hits.join('\n') : '没有匹配',
    }
  } catch (err) {
    return {
      toolCallId: call.id,
      name: call.name,
      content: err instanceof Error ? err.message : String(err),
      isError: true,
    }
  }
}

export async function execRenameFile(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  let args: Record<string, unknown>
  try {
    args = JSON.parse(call.arguments || '{}') as Record<string, unknown>
  } catch {
    return {
      toolCallId: call.id,
      name: call.name,
      content: '参数不是合法 JSON',
      isError: true,
    }
  }
  const path = String(args.path || '')
  const to = String(args.to || '')
  if (!isProjectWorkspace(workspace)) {
    return {
      toolCallId: call.id,
      name: call.name,
      content: 'rename_file 仅用于项目工作区',
      isError: true,
    }
  }
  if (!getProjectFsBackend()) return missingProjectBackend(call)
  try {
    const before = await readProjectBody(path)
    await projectRename(path, to)
    markMutated(workspace)
    noteTurnBodies(workspace, path, before, null)
    noteTurnBodies(workspace, to, null, await readProjectBody(to))
    return {
      toolCallId: call.id,
      name: call.name,
      content: `已重命名 ${path} → ${to}`,
    }
  } catch (err) {
    return {
      toolCallId: call.id,
      name: call.name,
      content: err instanceof Error ? err.message : String(err),
      isError: true,
    }
  }
}

export async function execRunCommand(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  let args: Record<string, unknown>
  try {
    args = JSON.parse(call.arguments || '{}') as Record<string, unknown>
  } catch {
    return {
      toolCallId: call.id,
      name: call.name,
      content: '参数不是合法 JSON',
      isError: true,
    }
  }
  if (!isProjectWorkspace(workspace)) {
    return {
      toolCallId: call.id,
      name: call.name,
      content: 'run_command 仅用于项目工作区；还没有选择项目文件夹',
      isError: true,
    }
  }
  if (!getProjectFsBackend()) return missingProjectBackend(call)
  try {
    const result = await projectRunCommand(String(args.command || ''))
    return {
      toolCallId: call.id,
      name: call.name,
      content: [
        `exit ${result.exitCode}`,
        result.stdout ? `stdout:\n${result.stdout}` : 'stdout:（空）',
        result.stderr ? `stderr:\n${result.stderr}` : 'stderr:（空）',
      ].join('\n'),
      isError: result.exitCode !== 0,
    }
  } catch (err) {
    const msg =
      err instanceof ProjectFsError
        ? err.message
        : err instanceof Error
          ? err.message
          : String(err)
    return {
      toolCallId: call.id,
      name: call.name,
      content: msg,
      isError: true,
    }
  }
}

export async function execShowDiff(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const paths = workspace.turnDiffPaths
  if (!paths.length) {
    return {
      toolCallId: call.id,
      name: call.name,
      content: '本轮尚无文件改动',
    }
  }
  return {
    toolCallId: call.id,
    name: call.name,
    content: formatTurnDiff(workspace),
  }
}
