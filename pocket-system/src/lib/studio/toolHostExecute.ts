/**
 * Same-page TypeScript executeTool helper for the web loop and unit tests.
 * The installed native loop must not boot a second isolate or call this.
 * Crossing payload is a path index + one-path RPC; result is a dirty patch.
 */
import { createWorkspace, type WorkspaceMeta } from '../agent/tools.ts'
import { executeAgentTool } from '../agent/tools/executeAgentTool.ts'
import { executeGatewayTool } from '../agent/kernel/gatewayTools.ts'
import { isGatewayTool } from '../gateway/tools.ts'
import { createLazyWorkspaceFiles } from './lazyWorkspaceFiles.ts'
import { isStudioToolHostBoot, STUDIO_TOOL_HOST_QUERY } from './toolHostBoot.ts'
import {
  parseWorkspaceIndex,
  workspaceDirtyPatch,
  type WorkspaceIndexEntry,
} from './workspaceCrossing.ts'

export { isStudioToolHostBoot, STUDIO_TOOL_HOST_QUERY }

function parseCapabilityLabels(
  raw: unknown,
): Record<string, { zh: string; en: string }> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const out: Record<string, { zh: string; en: string }> = {}
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue
    const zh = (value as Record<string, unknown>).zh
    const en = (value as Record<string, unknown>).en
    if (typeof zh !== 'string' || typeof en !== 'string') continue
    out[id] = { zh, en }
  }
  return Object.keys(out).length ? out : undefined
}

function parseCreateIdeaHint(
  raw: WorkspaceMeta['createIdeaHint'] | unknown,
): WorkspaceMeta['createIdeaHint'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const row = raw as Record<string, unknown>
  const excludeTitles = Array.isArray(row.excludeTitles)
    ? row.excludeTitles.filter((item): item is string => typeof item === 'string')
    : undefined
  const excludeGoals = Array.isArray(row.excludeGoals)
    ? row.excludeGoals.filter((item): item is string => typeof item === 'string')
    : undefined
  const freshnessPriorCount =
    typeof row.freshnessPriorCount === 'number' &&
    Number.isFinite(row.freshnessPriorCount)
      ? Math.max(0, Math.floor(row.freshnessPriorCount))
      : undefined
  const historyNotes = Array.isArray(row.historyNotes)
    ? row.historyNotes.filter((item): item is string => typeof item === 'string')
    : undefined
  const categoryIds = Array.isArray(row.categoryIds)
    ? row.categoryIds.filter((item): item is string => typeof item === 'string')
    : undefined
  const topicIds = Array.isArray(row.topicIds)
    ? row.topicIds.filter((item): item is string => typeof item === 'string')
    : undefined
  const capabilityIds = Array.isArray(row.capabilityIds)
    ? row.capabilityIds.filter((item): item is string => typeof item === 'string')
    : undefined
  const capabilityLabels = parseCapabilityLabels(row.capabilityLabels)
  const invokeActionKeys = Array.isArray(row.invokeActionKeys)
    ? row.invokeActionKeys.filter((item): item is string => typeof item === 'string')
    : undefined
  const sparkPicks = Array.isArray(row.sparkPicks)
    ? row.sparkPicks
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 6)
    : undefined
  return {
    categoryId: typeof row.categoryId === 'string' ? row.categoryId : undefined,
    topicId: typeof row.topicId === 'string' ? row.topicId : undefined,
    categoryIds,
    topicIds,
    capabilityIds,
    capabilityLabels,
    invokeActionKeys,
    ideaNotes: typeof row.ideaNotes === 'string' ? row.ideaNotes : undefined,
    sparkPicks,
    allowHeavy: typeof row.allowHeavy === 'boolean' ? row.allowHeavy : undefined,
    allowVoxel: typeof row.allowVoxel === 'boolean' ? row.allowVoxel : undefined,
    categoryCustom:
      typeof row.categoryCustom === 'string' ? row.categoryCustom : undefined,
    topicCustom: typeof row.topicCustom === 'string' ? row.topicCustom : undefined,
    excludeTitles,
    excludeGoals,
    freshnessPriorCount,
    historyNotes,
    prefHints: typeof row.prefHints === 'string' ? row.prefHints : undefined,
    actionHints: typeof row.actionHints === 'string' ? row.actionHints : undefined,
    form: typeof row.form === 'string' ? row.form : undefined,
    orientation: typeof row.orientation === 'string' ? row.orientation : undefined,
    projection: typeof row.projection === 'string' ? row.projection : undefined,
  }
}

export type ToolHostFileReader = (path: string) => string | null

export type ToolHostExecutePayload = {
  name: string
  arguments?: string
  callId?: string
  fileIndex?: WorkspaceIndexEntry[] | { files?: WorkspaceIndexEntry[] }
  readFile?: ToolHostFileReader
  /** Forbidden. Present only so the runtime can reject old full-map callers. */
  files?: unknown
  meta?: Partial<WorkspaceMeta> & {
    requirePreview?: boolean
    requireTests?: 'never' | 'if_present' | 'always' | 'after_usable'
    startedUsable?: boolean
    currentAppId?: string
  }
}

export type ToolHostExecuteResult = {
  content: string
  isError: boolean
  dirtyPaths: string[]
  deletedPaths: string[]
  chars: Record<string, number>
  entry: string
  name: string
  description: string
  taskBrief: string | null
  mutatedThisRun: boolean
  lastPreviewCheckOk: boolean
  images?: string[]
}

function hostWorkspaceRpc(): {
  get: (path: string) => string | null
  set: (path: string, body: string) => void
  delete: (path: string) => void
  list: () => string[]
} | null {
  const host = (window as Window & {
    StudioToolHost?: {
      workspaceGet?: (path: string) => string
      workspaceSet?: (path: string, body: string) => void
      workspaceDelete?: (path: string) => void
      workspaceList?: () => string
    }
  }).StudioToolHost
  if (!host?.workspaceGet) return null
  return {
    get: (path) => {
      const body = host.workspaceGet?.(path)
      return typeof body === 'string' ? body : null
    },
    set: (path, body) => {
      host.workspaceSet?.(path, body)
    },
    delete: (path) => {
      host.workspaceDelete?.(path)
    },
    list: () => {
      try {
        const raw = host.workspaceList?.() || '[]'
        const parsed = JSON.parse(raw) as unknown
        return Array.isArray(parsed)
          ? parsed.filter((item): item is string => typeof item === 'string')
          : []
      } catch {
        return []
      }
    },
  }
}

export async function runToolHostExecute(
  payload: ToolHostExecutePayload,
): Promise<ToolHostExecuteResult> {
  if ('files' in payload && payload.files != null) {
    throw new Error('ToolHost 不得传入 files 全文')
  }
  const metaIn = payload.meta || {}
  const index = parseWorkspaceIndex(payload.fileIndex).files
  const rpc = typeof window !== 'undefined' ? hostWorkspaceRpc() : null
  const read =
    payload.readFile ||
    (rpc ? (path: string) => rpc.get(path) : () => null)
  const lazy = createLazyWorkspaceFiles(index, read)
  const workspace = createWorkspace(
    isGatewayTool(payload.name) ? {} : lazy.files,
    {
      name: typeof metaIn.name === 'string' ? metaIn.name : '',
      description: typeof metaIn.description === 'string' ? metaIn.description : '',
      entry: typeof metaIn.entry === 'string' && metaIn.entry ? metaIn.entry : 'index.html',
      createIdeaHint: parseCreateIdeaHint(metaIn.createIdeaHint),
      studioMode: metaIn.studioMode,
      taskBrief: metaIn.taskBrief,
    },
    {
      requirePreview: metaIn.requirePreview,
      requireTests: metaIn.requireTests,
      currentAppId: metaIn.currentAppId,
      reuseFiles: !isGatewayTool(payload.name),
    },
  )
  const call = {
    id: payload.callId || 'tool-host',
    name: payload.name,
    arguments: payload.arguments || '{}',
  }
  const result = isGatewayTool(call.name)
    ? await executeGatewayTool(call)
    : await executeAgentTool(workspace, call)
  if (rpc) {
    for (const path of lazy.dirtyPaths) {
      if (lazy.deletedPaths.has(path)) {
        rpc.delete(path)
        continue
      }
      const body = workspace.files[path]
      if (typeof body === 'string') rpc.set(path, body)
    }
  }
  const patch = workspaceDirtyPatch(
    workspace.files,
    lazy.dirtyPaths,
    lazy.deletedPaths,
  )
  const images =
    'images' in result && Array.isArray(result.images)
      ? result.images.filter((url): url is string => typeof url === 'string')
      : []
  return {
    content: result.content,
    isError: result.isError === true,
    dirtyPaths: patch.dirtyPaths,
    deletedPaths: patch.deletedPaths,
    chars: patch.chars,
    entry: workspace.meta.entry || 'index.html',
    name: workspace.meta.name || '',
    description: workspace.meta.description || '',
    taskBrief: workspace.meta.taskBrief ?? null,
    mutatedThisRun: workspace.mutatedThisRun,
    lastPreviewCheckOk: workspace.lastPreviewCheckOk,
    ...(images.length ? { images } : {}),
  }
}

export async function installStudioToolHost(): Promise<void> {
  throw new Error(
    'Studio ToolHost isolate is removed. Use the native loop or the same-page web loop.',
  )
}
