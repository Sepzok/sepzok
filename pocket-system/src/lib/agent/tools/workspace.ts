import type { AppFileMap } from '../../../types.ts'
import type { CapabilityRequest } from '../../gateway/types.ts'
import {
  cloneDefaultHostTokens,
  validateHostTokens,
} from '../../hostTokens.ts'
import { MAX_RUN_TESTS_PER_RUN } from '../appTestRunner.ts'
import { MAX_INTERACT_PREVIEW_PER_RUN } from '../previewInteract.ts'
import type {
  CreateWorkspaceOptions,
  WorkspaceMeta,
  WorkspaceState,
} from './types.ts'

export {
  cleanPath,
  EMPTY_WORKSPACE_PATH_HINT,
  formatFileRead,
  parseFileToolArgs,
  workspacePathFromArgs,
  workspaceQueryFromArgs,
} from './paths.ts'
import { compactExternalAssetKitFiles } from '../../assetKits/stub.ts'
import { isEmptyStarterApp } from '../../studio/emptyStarter.ts'
import {
  isCreatePlanEditionSealed,
  openNextCreatePlanEdition,
} from '../../studio/createPlan.ts'
import { isPlanDocPath } from '../../studio/planFiles.ts'
import { persistCreatePlanFile } from '../../studio/planSync.ts'
import { cleanPath } from './paths.ts'

export function parseArgs<T extends Record<string, unknown>>(raw: string): T {
  try {
    return JSON.parse(raw || '{}') as T
  } catch {
    throw new Error(`工具参数不是合法 JSON：${raw.slice(0, 120)}`)
  }
}

export { normalizeAcceptScanArg } from '../../hostScan.ts'
export { normalizeAcceptKeyboardArg } from '../../speech/acceptKeyboard.ts'

export function normalizeAcceptShareArg(value: {
  mimeTypes?: unknown
}): { mimeTypes: string[] } {
  if (!Array.isArray(value.mimeTypes) || value.mimeTypes.length === 0) {
    throw new Error('acceptShare.mimeTypes 须为非空字符串数组')
  }
  const mimeTypes = value.mimeTypes.map((m) => String(m || '').trim().toLowerCase())
  if (mimeTypes.some((m) => !m || m === '*/*')) {
    throw new Error('acceptShare 不支持空 MIME 或裸 */*，请用 text/* / image/* 等')
  }
  return { mimeTypes }
}

export function normalizeRequestedCapabilitiesArg(
  raw: unknown,
): CapabilityRequest[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('requestedCapabilities 须为非空数组，或传 null 清除')
  }
  return raw.map((item, i) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`requestedCapabilities[${i}] 须为对象`)
    }
    const row = item as Record<string, unknown>
    const capabilities = row.capabilities
    if (!Array.isArray(capabilities) || !capabilities.length) {
      throw new Error(`requestedCapabilities[${i}].capabilities 须为非空字符串数组`)
    }
    const caps = capabilities.map((c) => String(c).trim()).filter(Boolean)
    if (!caps.length) {
      throw new Error(`requestedCapabilities[${i}].capabilities 无效`)
    }
    const connectionId =
      typeof row.connectionId === 'string' && row.connectionId.trim()
        ? row.connectionId.trim()
        : undefined
    const provider =
      typeof row.provider === 'string' && row.provider.trim()
        ? row.provider.trim()
        : undefined
    if (!connectionId && !provider) {
      throw new Error(
        `requestedCapabilities[${i}] 须提供 connectionId 或 provider`,
      )
    }
    const description =
      typeof row.description === 'string' ? row.description.trim() : undefined
    if (row.optional !== undefined && typeof row.optional !== 'boolean') {
      throw new Error(`requestedCapabilities[${i}].optional 须为 true 或省略`)
    }
    return {
      ...(connectionId ? { connectionId } : {}),
      ...(provider ? { provider } : {}),
      capabilities: caps,
      ...(description ? { description } : {}),
      ...(row.optional === true ? { optional: true as const } : {}),
    }
  })
}

export function createWorkspace(
  files: AppFileMap,
  meta: WorkspaceMeta,
  options?: CreateWorkspaceOptions,
): WorkspaceState {
  const studioMode =
    meta.studioMode === 'skin' || meta.studioMode === 'scene'
      ? meta.studioMode
      : 'app'
  return {
    files:
      options?.reuseFiles === true
        ? files
        : compactExternalAssetKitFiles({ ...files }),
    meta: {
      ...meta,
      studioMode,
      hostTokens:
        studioMode === 'skin'
          ? meta.hostTokens
            ? validateHostTokens(meta.hostTokens)
            : cloneDefaultHostTokens()
          : meta.hostTokens,
      nav: studioMode === 'skin' ? meta.nav : undefined,
      colorScheme:
        studioMode === 'skin'
          ? (meta.colorScheme ?? 'light')
          : (meta.colorScheme ?? undefined),
      themeColor:
        studioMode === 'skin'
          ? (meta.themeColor ?? '#f7f1e8')
          : (meta.themeColor ?? undefined),
      category: meta.category ?? undefined,
    },
    finished: false,
    finishSummary: '',
    finishNextSteps: undefined,
    awaitingUser: null,
    liveAsk: null,
    readPaths: new Set(),
    needsTruncatedAppend: new Set(),
    checkPreviewCount: 0,
    maxCheckPreviewPerRun:
      options?.maxCheckPreviewPerRun !== undefined
        ? options.maxCheckPreviewPerRun
        : null,
    lastPreviewCheckOk: false,
    lastPreviewUnsupported: false,
    lastPreviewHost: '',
    runTestsCount: 0,
    maxRunTestsPerRun:
      options?.maxRunTestsPerRun !== undefined
        ? options.maxRunTestsPerRun
        : MAX_RUN_TESTS_PER_RUN,
    lastRunTestsOk: false,
    lastRunTestsUnsupported: false,
    lastRunTestsSuite: undefined,
    interactPreviewCount: 0,
    maxInteractPreviewPerRun:
      options?.maxInteractPreviewPerRun !== undefined
        ? options.maxInteractPreviewPerRun
        : MAX_INTERACT_PREVIEW_PER_RUN,
    interactPreviewScreenshotCount: 0,
    mutatedThisRun: false,
    currentAppId: options?.currentAppId?.trim() || '',
    requireTests:
      options?.requireTests ??
      (studioMode === 'app' ? 'if_present' : 'never'),
    startedUsable:
      options?.startedUsable ??
      (studioMode === 'app' ? !isEmptyStarterApp(files) : false),
    requirePreview:
      options?.requirePreview ??
      (studioMode === 'scene' ? false : true),
    locale: options?.locale === 'en' ? 'en' : 'zh-CN',
    harnessPackId: options?.harnessPackId?.trim() || '',
    ideaDiscussActive: false,
    writeHeldForPlanStart: false,
    ideaDiscussAdopted: false,
    hostMakeFromPrompt: false,
    lastUserPrompt: options?.lastUserPrompt?.trim() || '',
    projectRootLabel: options?.projectRootLabel?.trim() || '',
    emitCreatePlan: false,
    turnDiffPaths: [],
    turnDiffBefore: {},
    turnDiffAfter: {},
  }
}

export function markMutated(workspace: WorkspaceState, path?: string): void {
  if (path && isPlanDocPath(path)) return
  if (path && workspace.pendingEditionWrites?.size) {
    workspace.pendingEditionWrites.delete(path.trim().replace(/^\.\//, '').replace(/^\/+/, ''))
  }
  workspace.mutatedThisRun = true
  const plan = workspace.meta.createPlan
  if (
    plan &&
    !plan.editionRewritePending &&
    isCreatePlanEditionSealed(plan)
  ) {
    const next = openNextCreatePlanEdition(plan)
    workspace.files = persistCreatePlanFile(workspace.files, next, plan)
    workspace.meta.createPlan = next
    workspace.emitCreatePlan = true
  }
}

/** Record the first body and the latest body for show_diff. Later edits keep the first before. */
export function noteTurnBodies(
  workspace: WorkspaceState,
  path: string,
  before: string | null,
  after: string | null,
): void {
  const trimmed = path.trim()
  if (!trimmed) return
  if (!(trimmed in workspace.turnDiffBefore)) workspace.turnDiffBefore[trimmed] = before
  workspace.turnDiffAfter[trimmed] = after
  if (!workspace.turnDiffPaths.includes(trimmed)) workspace.turnDiffPaths.push(trimmed)
}

export function formatTurnDiff(workspace: WorkspaceState): string {
  const paths = workspace.turnDiffPaths
  if (!paths.length) return '本轮尚无文件改动'
  const blocks = paths.map((path) => {
    const body = lineDiff(workspace.turnDiffBefore[path], workspace.turnDiffAfter[path])
    return `--- ${path}\n${body}`
  })
  return `本轮改动（${paths.length}）\n${blocks.join('\n')}`
}

function clipDiffLine(line: string): string {
  if (line.length <= 200) return line
  return `${line.slice(0, 200)}…（${line.length} 字符）`
}

function lineDiff(before: string | null | undefined, after: string | null | undefined): string {
  if (before == null && after == null) return '（未记下正文）'
  const left = before == null ? [] : before.split('\n')
  const right = after == null ? [] : after.split('\n')
  const out: string[] = []
  const count = Math.max(left.length, right.length)
  for (let i = 0; i < count && out.length < 80; i++) {
    const removed = i < left.length ? left[i] : undefined
    const added = i < right.length ? right[i] : undefined
    if (removed === added) continue
    if (removed !== undefined) out.push(`- ${clipDiffLine(removed)}`)
    if (added !== undefined) out.push(`+ ${clipDiffLine(added)}`)
  }
  return out.length ? out.join('\n') : '（正文未变）'
}

export function grepWorkspaceFiles(
  files: AppFileMap,
  query: string,
  options?: { path?: string; regex?: boolean; contextLines?: number; maxMatches?: number },
): string {
  if (!query) throw new Error('query 不能为空')
  const contextLines = options?.contextLines ?? 2
  const maxMatches = options?.maxMatches ?? 40
  let pattern: RegExp
  try {
    if (options?.regex) {
      pattern = new RegExp(query, 'g')
    } else {
      pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')
    }
  } catch {
    throw new Error(`无效正则：${query}`)
  }

  const paths = options?.path
    ? [cleanPath(options.path)]
    : Object.keys(files).sort()

  const blocks: string[] = []
  let matches = 0

  for (const p of paths) {
    if (!(p in files)) {
      if (options?.path) throw new Error(`文件不存在：${p}`)
      continue
    }
    const lines = files[p].split('\n')
    for (let i = 0; i < lines.length; i++) {
      pattern.lastIndex = 0
      if (!pattern.test(lines[i])) continue
      matches++
      const from = Math.max(0, i - contextLines)
      const to = Math.min(lines.length - 1, i + contextLines)
      const snippet = []
      for (let j = from; j <= to; j++) {
        const mark = j === i ? '>' : ' '
        snippet.push(`${mark}${j + 1}|${lines[j]}`)
      }
      blocks.push(`${p}:${i + 1}\n${snippet.join('\n')}`)
      if (matches >= maxMatches) {
        blocks.push(`… 已达 ${maxMatches} 条匹配上限，请缩小 query 或指定 path`)
        return `共 ${matches}+ 处匹配：\n\n${blocks.join('\n\n')}`
      }
    }
  }

  if (!matches) {
    return `未找到匹配：${options?.regex ? '/' + query + '/' : JSON.stringify(query)}`
  }
  return `共 ${matches} 处匹配：\n\n${blocks.join('\n\n')}`
}
