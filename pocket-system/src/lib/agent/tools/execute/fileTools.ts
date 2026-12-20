import { storeSchemaRepair } from '../../hostBridgeContract.ts'
import {
  assertClassicRuntime,
  assertScriptSyntax,
} from '../../syntaxGate.ts'
import {
  htmlIdMissingNote,
  htmlIdPreserveMessage,
  htmlIdsDroppedWhileReferenced,
  missingHtmlIds,
} from '../../htmlIdPreserve.ts'
import { OFFICIAL_HARNESS_IDS } from '../../harnessPacks/types.ts'
import { isVoxelWorldApp } from '../../../voxel/identity.ts'
import {
  isProtectedAssetKitWorkspacePath,
  protectedAssetKitWriteError,
} from '../../../assetKits/index.ts'
import type { ExecuteToolOptions, ToolCall, ToolResult, WorkspaceState } from '../types.ts'
import {
  cleanPath,
  formatFileRead,
  grepWorkspaceFiles,
  markMutated,
  noteTurnBodies,
} from '../workspace.ts'
import {
  invalidWorkspacePathReason,
  parseFileToolArgs,
  workspaceEditPairFromArgs,
  workspacePathFromArgs,
  workspaceQueryFromArgs,
  fileBodyWrongTypeReason,
  FILE_TOOL_OMITTED_STUB,
  isFileToolOmittedStub,
} from '../paths.ts'
import {
  editFileRejectMessage,
  inspectEditFileArgs,
  inspectWriteFileArgs,
  writeFileRejectMessage,
  writeFileSuccessReceipt,
} from '../fileToolShape.ts'
import { recoverTruncatedWriteFile } from '../../toolCallParse.ts'
import { isEnglishAgentLocale } from '../../agentLocale.ts'
import { applyFirstWriteReveal } from '../firstWriteReveal.ts'
import {
  allowsUnreadStarterOverwrite,
  emptyStarterEditRejectMessage,
  isEmptyStarterFile,
} from '../../../studio/emptyStarter.ts'
import {
  appendCreatePlanOpenItemsReceipt,
  createPlanDisplayIcon,
  createPlanEdition,
  createPlanIconChangeGate,
  createPlanIconPaintKey,
  hasUsableCreatePlan,
  userPromptAllowsIconChange,
} from '../../../studio/createPlan.ts'
import { isPlanDocPath, isPlanRunPath } from '../../../studio/planFiles.ts'
import {
  applyPlanDocumentToMeta,
  persistCreatePlanFile,
  planFileWriteError,
} from '../../../studio/planSync.ts'
import { emitModelPlanGate } from '../../../studio/studioEvents/emit.ts'
import {
  receiptAppendedSyntaxFail,
  receiptDeleted,
  receiptEdited,
  receiptMustAppendAfterTruncate,
  receiptWrotePartial,
} from '../toolReceipt.ts'

/** Light-app source the model writes. Generated sprites use install_* tools. */
export const WRITE_FILE_MAX_CHARS = 512_000
/** Inlined data URL inside a written file (HTML/JS). */
export const WRITE_FILE_DATA_URL_MAX_CHARS = 200_000

const DATA_URL_IN_FILE_RE = /data:[^\s"'<>]*;base64,[A-Za-z0-9+/=\s]+/gi

function isVoxelFileWorkspace(workspace: WorkspaceState): boolean {
  return (
    workspace.harnessPackId === OFFICIAL_HARNESS_IDS.voxel ||
    isVoxelWorldApp({
      files: workspace.files,
      requestedCapabilities: workspace.meta.requestedCapabilities || undefined,
    })
  )
}

function rejectIfHtmlDroppedReferencedIds(
  before: Record<string, string>,
  path: string,
  nextBody: string,
  locale?: string,
): void {
  const dropped = htmlIdsDroppedWhileReferenced(before, path, nextBody)
  if (dropped.length === 0) return
  throw new Error(htmlIdPreserveMessage(dropped, locale))
}

/** Put the missing-id reminder on the first line so a long file body does not hide it. */
function withMissingHtmlIdNote(
  receipt: string,
  files: Record<string, string>,
  locale?: string,
): string {
  const note = htmlIdMissingNote(missingHtmlIds(files), locale)
  if (!note) return receipt
  const nl = receipt.indexOf('\n')
  if (nl < 0) return `${receipt}\n${note}`
  return `${receipt.slice(0, nl)}\n${note}${receipt.slice(nl)}`
}

function fileToolSuccess(
  workspace: WorkspaceState,
  call: ToolCall,
  content: string,
  isError?: boolean,
): ToolResult {
  return {
    toolCallId: call.id,
    name: call.name,
    content: isError
      ? content
      : appendCreatePlanOpenItemsReceipt(content, workspace.meta.createPlan, {
          previewPassed:
            workspace.lastPreviewCheckOk || workspace.lastPreviewUnsupported,
          locale: workspace.locale === 'en' ? 'en' : 'zh-CN',
        }),
    ...(isError ? { isError: true } : {}),
  }
}

export function assertWorkspaceFileBudget(path: string, text: string): void {
  const body = String(text || '')
  if (body.length > WRITE_FILE_MAX_CHARS) {
    throw new Error(
      `文件 ${path} 太大（${body.length} 字符，上限 ${WRITE_FILE_MAX_CHARS}）。请拆成多个文件，不要把大图写成 data URL。`,
    )
  }
  const blobs = body.match(DATA_URL_IN_FILE_RE)
  if (!blobs) return
  for (const blob of blobs) {
    if (blob.length <= WRITE_FILE_DATA_URL_MAX_CHARS) continue
    throw new Error(
      `文件 ${path} 里的 data URL 太大（${blob.length} 字符，上限 ${WRITE_FILE_DATA_URL_MAX_CHARS}）。请用图标目录或拆出资源，不要把整图嵌进页面。`,
    )
  }
}

function nearbySnippet(src: string, target: string, radius = 2): string {
  const idx = src.indexOf(target)
  if (idx < 0) {
    const lines = src.split('\n').slice(0, 8)
    return lines.map((l, i) => `${i + 1}|${l}`).join('\n')
  }
  const before = src.slice(0, idx)
  const startLine = before.split('\n').length
  const all = src.split('\n')
  const from = Math.max(0, startLine - 1 - radius)
  const to = Math.min(all.length - 1, startLine - 1 + radius + target.split('\n').length)
  return all
    .slice(from, to + 1)
    .map((l, i) => `${from + i + 1}|${l}`)
    .join('\n')
}

function assertNotProtectedAssetKit(path: string, action: 'write' | 'edit' | 'delete'): void {
  if (isProtectedAssetKitWorkspacePath(path)) {
    throw new Error(protectedAssetKitWriteError(path, action))
  }
}

function assertReadBeforeModify(workspace: WorkspaceState, path: string, action: string): void {
  if (!workspace.readPaths.has(path)) {
    throw new Error(
      `修改前须先 read_file（${action} ${path}）。请先 read_file path="${path}"。`,
    )
  }
}

export function execListFiles(workspace: WorkspaceState, call: ToolCall): ToolResult {
  const name = call.name
  const paths = Object.keys(workspace.files).sort()
  const lines = paths.map((p) => {
    const bytes = new TextEncoder().encode(workspace.files[p]).length
    const hint = bytes >= 8192 ? '\t→ 建议 grep_file 或 read_file offset' : ''
    return `${p}\t${bytes}B${hint}`
  })
  return {
    toolCallId: call.id,
    name,
    content:
      lines.length > 0
        ? `共 ${lines.length} 个文件：\n${lines.join('\n')}\n入口：${workspace.meta.entry}\n名称：${workspace.meta.name}`
        : '工作区为空。请用 write_file 创建 index.html 等文件。',
  }
}

export function execReadFile(workspace: WorkspaceState, call: ToolCall): ToolResult {
  const name = call.name
  const args = parseFileToolArgs(call.arguments)
  const path = workspacePathFromArgs(args)
  const emptyPath = invalidWorkspacePathReason(path)
  if (emptyPath) {
    return {
      toolCallId: call.id,
      name,
      content: emptyPath,
      isError: true,
    }
  }
  const p = cleanPath(path)
  if (!(p in workspace.files)) {
    throw new Error(`文件不存在：${p}。可用 list_files 查看。`)
  }
  workspace.readPaths.add(p)
  const offset = typeof args.offset === 'number' ? args.offset : undefined
  const limit = typeof args.limit === 'number' ? args.limit : undefined
  return {
    toolCallId: call.id,
    name,
    content: formatFileRead(p, workspace.files[p], { offset, limit }),
  }
}

export function execGrepFile(workspace: WorkspaceState, call: ToolCall): ToolResult {
  const name = call.name
  const args = parseFileToolArgs(call.arguments)
  const path = workspacePathFromArgs(args)
  return {
    toolCallId: call.id,
    name,
    content: grepWorkspaceFiles(workspace.files, workspaceQueryFromArgs(args), {
      path: path || undefined,
      regex: Boolean(args.regex),
    }),
  }
}

export function execWriteFile(
  workspace: WorkspaceState,
  call: ToolCall,
  options?: ExecuteToolOptions,
): ToolResult {
  let args: Record<string, unknown>
  let recoveredPartial = false
  try {
    args = parseFileToolArgs(call.arguments)
  } catch {
    const recovered = recoverTruncatedWriteFile(
      typeof call.arguments === 'string' ? call.arguments : '',
    )
    if (!recovered) {
      throw new Error(
        writeFileRejectMessage(inspectWriteFileArgs(call.arguments), workspace.locale),
      )
    }
    args = { path: recovered.path, contents: recovered.content }
    recoveredPartial = true
  }
  const shape = inspectWriteFileArgs(args)
  const wrongType = fileBodyWrongTypeReason(args)
  if (wrongType) {
    throw new Error(wrongType)
  }
  if (shape.rejectKind) {
    throw new Error(writeFileRejectMessage(shape, workspace.locale))
  }
  const content = shape.bodyText
  if (content === null) {
    throw new Error(writeFileRejectMessage(shape, workspace.locale))
  }
  if (isFileToolOmittedStub(content)) {
    throw new Error(writeFileRejectMessage({ ...shape, rejectKind: 'compressed_stub' }, workspace.locale))
  }
  const append = args.append
  const p = cleanPath(workspacePathFromArgs(args))
  assertNotProtectedAssetKit(p, 'write')
  const current = workspace.files[p]
  const existed = typeof current === 'string'
  const isAppend = Boolean(append)
  const isPartial = options?.partialWrite === true || recoveredPartial
  if (isPartial && existed) {
    throw new Error(
      isEnglishAgentLocale(workspace.locale)
        ? `Output was truncated; did not overwrite existing ${p} (original kept). read_file then edit_file for a local change, or put new logic in a new file; do not rewrite the whole file, and do not append this fragment.`
        : `输出被截断，未覆盖已有文件 ${p}（原文已保留）。请 read_file 后用 edit_file 局部修改，或把新增逻辑拆到新文件；不要整文件重写，也不要 append 这段半截内容。`,
    )
  }
  if (
    !isPartial &&
    !isAppend &&
    workspace.needsTruncatedAppend.has(p)
  ) {
    throw new Error(receiptMustAppendAfterTruncate(p, workspace.locale))
  }
  if (existed && !isPartial) {
    if (!allowsUnreadStarterOverwrite(workspace.harnessPackId, p, current || '')) {
      assertReadBeforeModify(workspace, p, isAppend ? '追加' : '覆盖')
    }
  }
  const next = isAppend && existed ? workspace.files[p] + content : content
  assertWorkspaceFileBudget(p, next)
  const voxel = isVoxelFileWorkspace(workspace)
  assertClassicRuntime(p, next, voxel)
  const locale = workspace.locale === 'en' ? 'en' : 'zh-CN'
  if (!isPartial) {
    rejectIfHtmlDroppedReferencedIds(workspace.files, p, next, locale)
    try {
      assertScriptSyntax(p, next, voxel)
    } catch (err) {
      if (!isAppend) throw err
      workspace.files[p] = next
      workspace.readPaths.add(p)
      markMutated(workspace, p)
      noteTurnBodies(workspace, p, existed ? current : null, next)
      const reason = err instanceof Error ? err.message : String(err)
      workspace.needsTruncatedAppend.add(p)
      return fileToolSuccess(
        workspace,
        call,
        receiptAppendedSyntaxFail(p, reason, workspace.locale),
      )
    }
  }
  const planErr = applyWrittenPlanDocument(workspace, p, next)
  if (planErr) {
    throw new Error(planErr)
  }
  workspace.files[p] = next
  workspace.readPaths.add(p)
  markMutated(workspace, p)
  noteTurnBodies(workspace, p, existed ? current : null, next)
  if (!isPartial) {
    applyFirstWriteReveal(workspace, p)
  }
  if (isPartial) {
    workspace.needsTruncatedAppend.add(p)
    return fileToolSuccess(
      workspace,
      call,
      receiptWrotePartial(p, next.length, workspace.locale),
    )
  }
  if (isAppend) {
    workspace.needsTruncatedAppend.delete(p)
  }
  const hint = p === 'db-schema.json' && !workspace.startedUsable
    ? storeSchemaRepair(next, locale)
    : null
  return fileToolSuccess(
    workspace,
    call,
    (hint ? hint + '\n' : '') + withMissingHtmlIdNote(
      writeFileSuccessReceipt(p, next, {
        append: isAppend,
        existed,
        locale: workspace.locale,
      }),
      workspace.files,
      locale,
    ),
  )
}

export function execEditFile(workspace: WorkspaceState, call: ToolCall): ToolResult {
  const args = parseFileToolArgs(call.arguments)
  const pair = workspaceEditPairFromArgs(args)
  if (!pair) {
    throw new Error(editFileRejectMessage(inspectEditFileArgs(args), workspace.locale))
  }
  if (isFileToolOmittedStub(pair.oldText) || isFileToolOmittedStub(pair.newText)) {
    throw new Error(FILE_TOOL_OMITTED_STUB)
  }
  const replace_all = args.replace_all
  const p = cleanPath(workspacePathFromArgs(args))
  if (!(p in workspace.files)) {
    throw new Error(`文件不存在：${p}`)
  }
  assertNotProtectedAssetKit(p, 'edit')
  const src = workspace.files[p]
  const locale = workspace.locale === 'en' ? 'en' : 'zh-CN'
  if (isEmptyStarterFile(p, src)) {
    throw new Error(emptyStarterEditRejectMessage(p, locale))
  }
  assertReadBeforeModify(workspace, p, 'edit')
  const old_text = pair.oldText
  const new_text = pair.newText
  const count = src.split(old_text).length - 1
  if (count === 0) {
    throw new Error(
      `old_string 在 ${p} 中未找到。请先 read_file 确认内容后再 edit。\n附近内容：\n${nearbySnippet(src, old_text.slice(0, 40))}`,
    )
  }
  if (!replace_all && count > 1) {
    throw new Error(
      `old_string 在 ${p} 中出现 ${count} 次，必须唯一。请扩大上下文，或设 replace_all=true。\n附近：\n${nearbySnippet(src, old_text)}`,
    )
  }
  const next = replace_all
    ? src.split(old_text).join(new_text)
    : src.replace(old_text, new_text)
  assertWorkspaceFileBudget(p, next)
  assertScriptSyntax(p, next, isVoxelFileWorkspace(workspace))
  rejectIfHtmlDroppedReferencedIds(workspace.files, p, next, locale)
  const planErr = applyWrittenPlanDocument(workspace, p, next)
  if (planErr) {
    throw new Error(planErr)
  }
  workspace.files[p] = next
  workspace.needsTruncatedAppend.delete(p)
  markMutated(workspace, p)
  noteTurnBodies(workspace, p, src, next)
  return fileToolSuccess(
    workspace,
    call,
    withMissingHtmlIdNote(
      receiptEdited(p, replace_all ? count : 1, workspace.locale),
      workspace.files,
      locale,
    ),
  )
}

export function execDeleteFile(workspace: WorkspaceState, call: ToolCall): ToolResult {
  const name = call.name
  const args = parseFileToolArgs(call.arguments)
  const p = cleanPath(workspacePathFromArgs(args))
  if (!(p in workspace.files)) {
    throw new Error(`文件不存在：${p}`)
  }
  assertNotProtectedAssetKit(p, 'delete')
  if (p === workspace.meta.entry || p === 'index.html') {
    const htmlCount = Object.keys(workspace.files).filter((f) =>
      f.endsWith('.html'),
    ).length
    if (htmlCount <= 1) {
      throw new Error('不能删除唯一的 HTML 入口文件。')
    }
  }
  const before = workspace.files[p]
  delete workspace.files[p]
  workspace.readPaths.delete(p)
  workspace.needsTruncatedAppend.delete(p)
  markMutated(workspace, p)
  noteTurnBodies(workspace, p, before, null)
  return {
    toolCallId: call.id,
    name,
    content: receiptDeleted(p, workspace.locale),
  }
}

function applyWrittenPlanDocument(
  workspace: WorkspaceState,
  path: string,
  body: string,
): string | null {
  if (!isPlanDocPath(path)) return null
  const locale = workspace.locale === 'en' ? 'en' : 'zh-CN'
  const current = workspace.meta.createPlan
  const hadUsablePlan = hasUsableCreatePlan(current)
  const err = planFileWriteError(path, body, current, locale, [
    current?.name,
    current?.goal,
    workspace.meta.name,
    workspace.meta.createIdeaHint?.ideaNotes,
  ])
  if (err) return err
  const applied = applyPlanDocumentToMeta({
    path,
    body,
    createPlan: current,
    appSpec: workspace.meta.appSpec,
  })
  if (applied.createPlan) {
    let nextPlan = applied.createPlan
    const lockedIcon = createPlanDisplayIcon(current, workspace.meta.icon)
    const iconChanged =
      createPlanIconPaintKey(lockedIcon) !==
      createPlanIconPaintKey(nextPlan.icon)
    const iconGate = iconChanged
      ? createPlanIconChangeGate(lockedIcon, nextPlan.icon ?? null, {
          allow: userPromptAllowsIconChange(workspace.lastUserPrompt),
          locale,
          iconOnly: false,
        })
      : null
    if (iconGate?.strip && lockedIcon) {
      nextPlan = { ...nextPlan, icon: lockedIcon }
    }
    if (
      isPlanRunPath(path) &&
      current &&
      createPlanEdition(nextPlan) > createPlanEdition(current)
    ) {
      workspace.files = persistCreatePlanFile(workspace.files, current)
    }
    workspace.meta.createPlan = nextPlan
    if (nextPlan.name) workspace.meta.name = nextPlan.name
    if (nextPlan.description) {
      workspace.meta.description = nextPlan.description
    }
    if (nextPlan.icon) workspace.meta.icon = nextPlan.icon
    if (iconGate?.strip && lockedIcon && isPlanRunPath(path)) {
      workspace.files = persistCreatePlanFile(workspace.files, nextPlan, current)
    }
    if (isPlanRunPath(path) && hasUsableCreatePlan(nextPlan)) {
      emitModelPlanGate(hadUsablePlan, { createPlan: nextPlan })
    }
  }
  if (applied.appSpec) workspace.meta.appSpec = applied.appSpec
  return null
}
