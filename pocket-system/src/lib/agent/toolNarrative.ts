/** Human-readable Agent tool progress lines for Studio chat. */

import { clipChatText, summarizeDataUrls } from '../durableStore/persistChat.ts'
import { t } from '../i18n/runtime.ts'
import {
  workspacePathFromArgs,
  workspaceQueryFromArgs,
} from './tools/paths.ts'
import { slimFileToolLogArgs } from './tools/fileToolShape.ts'
import { workspaceFileRoleLabel } from '../studio/workspaceFileRole.ts'
import { platformExampleDisplayLabel } from './platformExampleDisplay.ts'

export type ToolBubble = {
  narrative: string
  detail: string
}

function parseToolArgs(raw?: string): Record<string, unknown> {
  if (!raw?.trim()) return {}
  try {
    const value = JSON.parse(raw) as unknown
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value as Record<string, unknown>
    }
  } catch {
    /* keep empty */
  }
  return {}
}

function stringField(
  args: Record<string, unknown>,
  ...keys: string[]
): string {
  for (const key of keys) {
    const value = args[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

function pathLabel(args: Record<string, unknown>): string {
  return workspacePathFromArgs(args)
}

function fileRoleNarrative(
  path: string,
  phase: 'start' | 'end',
  verb: 'write' | 'edit' | 'read' | 'delete',
): string {
  const role = workspaceFileRoleLabel(path)
  if (!role) return ''
  return t(`studio.tool.${phase}.${verb}Role`, { role })
}

/** Short label for error bubbles (no English tool id). */
function toolActionLabel(toolName: string | undefined): string {
  switch (toolName || '') {
    case 'list_files':
      return t('studio.tool.action.listFiles')
    case 'read_file':
      return t('studio.tool.action.readFile')
    case 'grep_file':
      return t('studio.tool.action.grepFile')
    case 'explore_readonly':
      return '只读探索'
    case 'write_file':
      return t('studio.tool.action.writeFile')
    case 'edit_file':
      return t('studio.tool.action.editFile')
    case 'delete_file':
      return t('studio.tool.action.deleteFile')
    case 'run_command':
      return t('studio.tool.action.runCommand')
    case 'set_meta':
      return t('studio.tool.action.setMeta')
    case 'list_icons':
      return t('studio.tool.action.listIcons')
    case 'search_icons':
      return t('studio.tool.action.searchIcons')
    case 'set_icon':
      return t('studio.tool.action.setIcon')
    case 'list_platform_examples':
      return t('studio.tool.action.listPlatformExamples')
    case 'read_platform_example':
      return t('studio.tool.action.readPlatformExample')
    case 'list_asset_kits':
      return '列出美术资源模块'
    case 'ensure_asset_module':
      return '写入美术资源模块'
    case 'list_art_media':
      return '列出 Ops 美术资源'
    case 'ensure_art_media':
      return '写入 Ops 美术资源'
    case 'sprite_build':
      return '生成贴图'
    case 'sprite_edit':
      return '改贴图'
    case 'install_generated_sprite':
      return '安装生成贴图'
    case 'check_preview':
      return t('studio.tool.action.checkPreview')
    case 'run_tests':
      return t('studio.tool.action.runTests')
    case 'interact_preview':
      return t('studio.tool.action.interactPreview')
    case 'ask_user':
      return t('studio.tool.action.askUser')
    case 'suggest_idea':
      return t('studio.tool.action.suggestIdea')
    case 'list_direction_nodes':
      return '正在列方向词…'
    case 'expand_direction_node':
      return '正在展开方向词…'
    case 'update_idea':
      return t('studio.tool.action.updateIdea')
    case 'adopt_idea':
      return t('studio.tool.action.adoptIdea')
    case 'update_create_plan':
      return t('studio.tool.action.updateCreatePlan')
    case 'finish':
      return t('studio.tool.action.finish')
    case 'list_capabilities':
      return t('studio.tool.action.listCapabilities')
    case 'call_capability':
      return t('studio.tool.action.callCapability')
    case 'read_provider_docs':
      return t('studio.tool.action.readProviderDocs')
    case 'register_http_routes':
      return t('studio.tool.action.registerHttpRoutes')
    case 'request_http_gateway':
      return t('studio.tool.action.requestHttpGateway')
    case 'list_installed_apps':
      return t('studio.tool.action.listInstalledApps')
    case 'summarize_installed_app':
      return t('studio.tool.action.summarizeInstalledApp')
    case 'list_app_storage':
      return '查看应用记录'
    case 'read_app_storage':
      return '读取应用记录'
    case 'run_data_migration':
      return '升级应用记录'
    case 'run_db_migration':
      return '升级对象库'
    case 'list_app_versions':
      return '查看以前的版本'
    case 'restore_app_version':
      return '换回以前的版本'
    case 'commit_app_version':
      return '记下当前版本'
    case 'fetch_web_page':
      return '读取链接'
    default:
      return t('studio.tool.action.default')
  }
}

const FILE_BODY_ARG_RE =
  /"(?:contents|content|text|body|old_string|old_text|new_string|new_text)"\s*:/
const FILE_PATH_ARG_RE =
  /"(?:path|file|filename|filepath|file_path)"\s*:\s*"((?:\\.|[^"\\])*)"/

function fileToolPathFromArgsJson(trimmed: string): string {
  const match = trimmed.match(FILE_PATH_ARG_RE)
  return match?.[1] ? match[1].replace(/\\"/g, '"') : ''
}

/** write_file / edit_file keep path only — never the file body or a chars field. */
function summarizeToolArgs(
  toolName: string | undefined,
  toolArgs: string | undefined,
  isError?: boolean,
): string {
  const trimmed = (toolArgs || '').trim()
  if (!trimmed) return ''
  if (toolName === 'write_file' || toolName === 'edit_file') {
    const slim = slimFileToolLogArgs(toolName, trimmed, { isError })
    if (isError) {
      return JSON.stringify(slim)
    }
    if (FILE_BODY_ARG_RE.test(trimmed) || slim.path) {
      return slim.path ? JSON.stringify({ path: slim.path }) : ''
    }
    const path = fileToolPathFromArgsJson(trimmed)
    return path ? JSON.stringify({ path }) : ''
  }
  return clipChatText(summarizeDataUrls(trimmed))
}

function formatToolDetailBlock(
  toolName: string | undefined,
  toolArgs: string | undefined,
  bodyLabel: string | null,
  body: string | undefined,
  isError?: boolean,
): string {
  const lines = [t('studio.tool.detail.tool', { name: toolName || 'tool' })]
  const args = summarizeToolArgs(toolName, toolArgs, isError)
  if (args) lines.push(t('studio.tool.detail.args', { args }))
  if (bodyLabel) {
    const text = clipChatText(summarizeDataUrls((body || '').trim()))
    lines.push(text ? `${bodyLabel}\n${text}` : bodyLabel)
  }
  return clipChatText(lines.join('\n'))
}

/** Primary narrative for tool_start. */
export function toolStartNarrative(
  toolName: string | undefined,
  toolArgs?: string,
): string {
  const name = toolName || 'tool'
  const args = parseToolArgs(toolArgs)
  const path = pathLabel(args)

  switch (name) {
    case 'list_files':
      return t('studio.tool.start.listFiles')
    case 'read_file':
      return fileRoleNarrative(path, 'start', 'read') || t('studio.tool.start.readFile')
    case 'grep_file': {
      const query = workspaceQueryFromArgs(args)
      const role = workspaceFileRoleLabel(path)
      if (role && query) {
        return t('studio.tool.start.grepPathQuery', { path: role, query })
      }
      if (query) return t('studio.tool.start.grepQuery', { query })
      if (role) return t('studio.tool.start.grepPath', { path: role })
      return t('studio.tool.start.grepFile')
    }
    case 'explore_readonly':
      return '只读探索'
    case 'write_file':
      return fileRoleNarrative(path, 'start', 'write') || t('studio.tool.start.writeFile')
    case 'edit_file':
      return fileRoleNarrative(path, 'start', 'edit') || t('studio.tool.start.editFile')
    case 'delete_file':
      return fileRoleNarrative(path, 'start', 'delete') || t('studio.tool.start.deleteFile')
    case 'run_command':
      return t('studio.tool.start.runCommand')
    case 'set_meta':
      return t('studio.tool.start.setMeta')
    case 'list_icons':
      return t('studio.tool.start.listIcons')
    case 'search_icons': {
      const query = stringField(args, 'query')
      return query
        ? t('studio.tool.start.searchIconsQuery', { query })
        : t('studio.tool.start.searchIcons')
    }
    case 'set_icon': {
      if (args.clear === true) return t('studio.tool.start.clearIcon')
      const id = stringField(args, 'id', 'iconId', 'icon')
      return id
        ? t('studio.tool.start.setIconId', { id })
        : t('studio.tool.start.setIcon')
    }
    case 'list_platform_examples':
      return t('studio.tool.start.listPlatformExamples')
    case 'read_platform_example': {
      const id = stringField(args, 'id')
      const label = id ? platformExampleDisplayLabel(id) : ''
      return label
        ? t('studio.tool.start.readPlatformExampleId', { id: label })
        : t('studio.tool.start.readPlatformExample')
    }
    case 'list_asset_kits':
      return '正在列出美术资源模块…'
    case 'ensure_asset_module': {
      const id = stringField(args, 'id')
      return id ? `正在写入美术模块 ${id}…` : '正在写入美术模块…'
    }
    case 'list_art_media':
      return '正在列出 Ops 美术资源…'
    case 'ensure_art_media': {
      const id = stringField(args, 'id')
      return id ? `正在写入 Ops 美术 ${id}…` : '正在写入 Ops 美术…'
    }
    case 'sprite_build':
      return '正在生成贴图…'
    case 'sprite_edit':
      return '正在改贴图…'
    case 'install_generated_sprite':
      return '正在安装生成贴图…'
    case 'check_preview':
      return t('studio.tool.start.checkPreview')
    case 'run_tests':
      return t('studio.tool.start.runTests')
    case 'interact_preview':
      return t('studio.tool.start.interactPreview')
    case 'ask_user':
      return t('studio.tool.start.askUser')
    case 'suggest_idea':
      return t('studio.tool.start.suggestIdea')
    case 'list_direction_nodes':
      return '正在列方向词…'
    case 'expand_direction_node':
      return '正在展开方向词…'
    case 'update_idea':
      return t('studio.tool.start.updateIdea')
    case 'adopt_idea':
      return t('studio.tool.start.adoptIdea')
    case 'update_create_plan':
      return t('studio.tool.start.updateCreatePlan')
    case 'finish':
      return t('studio.tool.start.finish')
    case 'list_capabilities':
      return t('studio.tool.start.listCapabilities')
    case 'call_capability': {
      const route = stringField(args, 'routeName', 'name', 'capability')
      return route
        ? t('studio.tool.start.callCapabilityRoute', { route })
        : t('studio.tool.start.callCapability')
    }
    case 'read_provider_docs':
      return t('studio.tool.start.readProviderDocs')
    case 'register_http_routes':
      return t('studio.tool.start.registerHttpRoutes')
    case 'request_http_gateway':
      return t('studio.tool.start.requestHttpGateway')
    case 'list_installed_apps':
      return t('studio.tool.start.listInstalledApps')
    case 'summarize_installed_app': {
      const id = stringField(args, 'targetAppId')
      return id
        ? t('studio.tool.start.summarizeInstalledAppId', { id })
        : t('studio.tool.start.summarizeInstalledApp')
    }
    case 'list_app_storage':
      return '正在查看应用记录…'
    case 'read_app_storage':
      return '正在读取应用记录…'
    case 'run_data_migration':
      return '正在升级应用记录…'
    case 'run_db_migration':
      return '正在升级对象库…'
    case 'list_app_versions':
      return '正在查看以前的版本…'
    case 'restore_app_version':
      return '正在换回以前的版本…'
    case 'commit_app_version':
      return '正在记下当前版本…'
    case 'fetch_web_page':
      return '正在读取链接…'
    default:
      return t('studio.tool.start.default', { name })
  }
}

function toolFailHint(toolResult: string | undefined): string {
  const line =
    (toolResult ?? '')
      .split('\n')
      .map((row) => row.trim())
      .find(Boolean) ?? ''
  const one = line.replace(/\s+/g, ' ')
  if (!one) return ''
  return one.length > 48 ? `${one.slice(0, 48)}…` : one
}

/** Primary narrative for tool_end. */
export function toolEndNarrative(
  toolName: string | undefined,
  _toolResult: string | undefined,
  isError?: boolean,
  toolArgs?: string,
): string {
  if (isError) {
    // In-loop rejects are retries, not the end of the run. The run-level
    // status stays studio.createIm.status.failed. The retry line names why.
    const hint = toolFailHint(_toolResult)
    const label = toolActionLabel(toolName)
    if (!hint) return t('studio.tool.fail', { label })
    return t('studio.tool.failWithHint', { label, hint })
  }

  const name = toolName || 'tool'
  const args = parseToolArgs(toolArgs)
  const path = pathLabel(args)

  switch (name) {
    case 'list_files':
      return t('studio.tool.end.listFiles')
    case 'read_file':
      return fileRoleNarrative(path, 'end', 'read') || t('studio.tool.end.readFile')
    case 'grep_file': {
      const role = workspaceFileRoleLabel(path)
      return role
        ? t('studio.tool.end.grepPath', { path: role })
        : t('studio.tool.end.grepDone')
    }
    case 'explore_readonly':
      return '只读探索完成'
    case 'write_file':
      return fileRoleNarrative(path, 'end', 'write') || t('studio.tool.end.writeFile')
    case 'edit_file':
      return fileRoleNarrative(path, 'end', 'edit') || t('studio.tool.end.editFile')
    case 'delete_file':
      return fileRoleNarrative(path, 'end', 'delete') || t('studio.tool.end.deleteFile')
    case 'run_command':
      return t('studio.tool.end.runCommand')
    case 'set_meta':
      return t('studio.tool.end.setMeta')
    case 'list_icons':
      return t('studio.tool.end.listIcons')
    case 'search_icons': {
      const query = stringField(args, 'query')
      return query
        ? t('studio.tool.end.searchIconsQuery', { query })
        : t('studio.tool.end.searchIcons')
    }
    case 'set_icon': {
      if (args.clear === true) return t('studio.tool.end.clearIcon')
      const id = stringField(args, 'id', 'iconId', 'icon')
      return id
        ? t('studio.tool.end.setIconId', { id })
        : t('studio.tool.end.setIcon')
    }
    case 'list_platform_examples':
      return t('studio.tool.end.listPlatformExamples')
    case 'read_platform_example': {
      const id = stringField(args, 'id')
      const label = id ? platformExampleDisplayLabel(id) : ''
      return label
        ? t('studio.tool.end.readPlatformExampleId', { id: label })
        : t('studio.tool.end.readPlatformExample')
    }
    case 'list_asset_kits':
      return '已列出美术资源模块'
    case 'ensure_asset_module': {
      const id = stringField(args, 'id')
      return id ? `已确保美术模块 ${id}` : '已确保美术模块'
    }
    case 'list_art_media':
      return '已列出 Ops 美术资源'
    case 'ensure_art_media': {
      const id = stringField(args, 'id')
      return id ? `已确保 Ops 美术 ${id}` : '已确保 Ops 美术'
    }
    case 'sprite_build':
      return '已生成贴图'
    case 'sprite_edit':
      return '已改贴图'
    case 'install_generated_sprite':
      return '已安装生成贴图'
    case 'check_preview':
      return t('studio.tool.end.checkPreview')
    case 'run_tests':
      return t('studio.tool.end.runTests')
    case 'interact_preview':
      return t('studio.tool.end.interactPreview')
    case 'ask_user':
      return t('studio.tool.end.askUser')
    case 'suggest_idea':
      return t('studio.tool.end.suggestIdea')
    case 'list_direction_nodes':
      return '已列出方向词'
    case 'expand_direction_node':
      return '已展开方向词'
    case 'update_idea':
      return t('studio.tool.end.updateIdea')
    case 'adopt_idea':
      return t('studio.tool.end.adoptIdea')
    case 'update_create_plan':
      return t('studio.tool.end.updateCreatePlan')
    case 'finish':
      return t('studio.tool.end.finish')
    case 'list_capabilities':
      return t('studio.tool.end.listCapabilities')
    case 'call_capability':
      return t('studio.tool.end.callCapability')
    case 'read_provider_docs':
      return t('studio.tool.end.readProviderDocs')
    case 'register_http_routes':
      return t('studio.tool.end.registerHttpRoutes')
    case 'request_http_gateway':
      return t('studio.tool.end.requestHttpGateway')
    case 'list_installed_apps':
      return t('studio.tool.end.listInstalledApps')
    case 'summarize_installed_app': {
      const id = stringField(args, 'targetAppId')
      return id
        ? t('studio.tool.end.summarizeInstalledAppId', { id })
        : t('studio.tool.end.summarizeInstalledApp')
    }
    case 'list_app_storage':
      return '已列出应用记录'
    case 'read_app_storage':
      return '已读取应用记录'
    case 'run_data_migration':
      return '已处理应用记录'
    case 'run_db_migration':
      return '已处理对象库'
    case 'list_app_versions':
      return '已列出以前的版本'
    case 'restore_app_version':
      return '已换回以前的版本'
    case 'commit_app_version':
      return '已记下当前版本'
    case 'fetch_web_page':
      return '已读取链接'
    default:
      return t('studio.tool.end.default', { name })
  }
}

/** Chat bubble: narrative + technical detail for modal. */
export function formatToolStartMessage(
  toolName: string | undefined,
  toolArgs?: string,
): ToolBubble {
  return {
    narrative: toolStartNarrative(toolName, toolArgs),
    detail: formatToolDetailBlock(toolName, toolArgs, null, undefined, false),
  }
}

export function formatToolEndMessage(
  toolName: string | undefined,
  toolResult: string | undefined,
  isError?: boolean,
  toolArgs?: string,
): ToolBubble {
  return {
    narrative: toolEndNarrative(toolName, toolResult, isError, toolArgs),
    detail: formatToolDetailBlock(
      toolName,
      toolArgs,
      isError ? t('studio.tool.detail.error') : t('studio.tool.detail.result'),
      toolResult,
      isError,
    ),
  }
}

/**
 * Split legacy tool bubbles that embedded raw lines after the narrative.
 * Returns null when content has no technical section to peel off.
 */
export function splitLegacyToolContent(content: string): ToolBubble | null {
  const markers = ['\n→ ', '\n✓ ', '\n✗ ']
  let idx = -1
  for (const marker of markers) {
    const at = content.indexOf(marker)
    if (at >= 0 && (idx < 0 || at < idx)) idx = at
  }
  if (idx < 0) return null
  const narrative = content.slice(0, idx).trim()
  const detail = content.slice(idx + 1).trim()
  if (!narrative || !detail) return null
  return { narrative, detail }
}

/** Resolve display narrative + optional detail for a stored tool message. */
export function resolveToolBubbleDisplay(
  content: string,
  detail?: string,
): ToolBubble {
  const stored = (detail || '').trim()
  if (stored) {
    return { narrative: content, detail: stored }
  }
  return splitLegacyToolContent(content) ?? { narrative: content, detail: '' }
}

export type ToolBubbleTone = 'err' | 'tool' | 'ok'

/** English in-progress narratives from studio.tool.start.* (gerunds). */
const EN_IN_PROGRESS_RE =
  /^(Viewing|Reading|Searching|Writing|Editing|Deleting|Updating|Clearing|Setting|Running|Listing|Calling|Summarizing|Finishing)\b/

function isToolRetryNarrative(head: string): boolean {
  return (
    head.includes('，再试一次') ||
    head.startsWith('正在重试：') ||
    /^Trying \S.* again\b/.test(head)
  )
}

export function toolBubbleTone(content: string): ToolBubbleTone {
  const head = content.trim()
  if (
    head.startsWith('失败') ||
    head.startsWith('Failed:') ||
    head.includes('\n失败') ||
    head.includes('\nFailed:') ||
    isToolRetryNarrative(head)
  ) {
    return 'err'
  }
  if (head.startsWith('正在') || EN_IN_PROGRESS_RE.test(head)) {
    return 'tool'
  }
  return 'ok'
}
