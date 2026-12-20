import type { AgentStudioMode } from './types.ts'
import type { AgentLocale } from '../agentLocale.ts'
import { localizeToolList } from './schemaLocale.ts'
import { FINISH_TOOL } from './finishTool.ts'
import { readAbsorbFlags } from '../kernel/absorbFlags.ts'
import { WORKSPACE_FILE_TOOLS } from './schemas/workspaceFileTools.ts'
import { APP_META_TOOLS } from './schemas/appMetaTools.ts'
import { ASSET_DRAW_TOOLS } from './schemas/assetDrawTools.ts'
import { WORKFLOW_TOOLS } from './schemas/workflowTools.ts'
import { DIRECTION_TOOLS } from './schemas/directionTools.ts'
import { HISTORY_TOOLS } from './schemas/historyTools.ts'
import { STORAGE_TOOLS } from './schemas/storageTools.ts'
import { WEB_TOOLS } from './schemas/webTools.ts'
import { PLAN_TOOLS } from './schemas/planTools.ts'
import { PREVIEW_TOOLS } from './schemas/previewTools.ts'
import { IDEA_TOOLS } from './schemas/ideaTools.ts'
import { USER_TOOLS } from './schemas/userTools.ts'

function withoutExploreUnlessOn<T extends { function: { name: string } }>(
  tools: T[],
  includeExplore?: boolean,
): T[] {
  const allow = includeExplore ?? readAbsorbFlags().explore
  if (allow) return tools
  return tools.filter((tool) => tool.function.name !== 'explore_readonly')
}

/** Tools that change workspace files or meta (not read/check/finish). */
export const WORKSPACE_MUTATING_TOOLS = new Set([
  'write_file',
  'edit_file',
  'delete_file',
  'set_meta',
  'set_icon',
  'update_task_brief',
  'update_create_plan',
  'update_app_spec',
  'sprite_build',
  'sprite_edit',
  'install_generated_sprite',
  'run_data_migration',
  'run_db_migration',
  'restore_app_version',
  'commit_app_version',
])

export const AGENT_TOOLS = [
  ...WORKSPACE_FILE_TOOLS,
  ...APP_META_TOOLS,
  ...ASSET_DRAW_TOOLS,
  ...WORKFLOW_TOOLS,
  ...DIRECTION_TOOLS,
  ...HISTORY_TOOLS,
  ...STORAGE_TOOLS,
  ...WEB_TOOLS,
  ...PLAN_TOOLS,
  ...PREVIEW_TOOLS,
  ...IDEA_TOOLS,
  ...USER_TOOLS,
  FINISH_TOOL,
]

/**
 * Installed host returns 未知工具 for these; neither side advertises them.
 * Studio cloud-fn tools were removed (no native impl; product path is sepzok.cloud.fn).
 */
const INSTALLED_ERROR_ONLY_TOOLS = new Set(['sprite_build', 'sprite_edit'])

function withoutPhoneRemoved<T extends { function: { name: string } }>(
  list: T[],
): T[] {
  return list.filter((tool) => !INSTALLED_ERROR_ONLY_TOOLS.has(tool.function.name))
}

const PAGE_TOOL_NAMES = new Set([
  'list_files',
  'read_file',
  'write_file',
  'edit_file',
  'set_meta',
  'check_preview',
  'ask_user',
  'finish',
])

const PAGE_TOOL_DESCRIPTIONS: Record<string, string> = {
  list_files: '列出工作区文件。',
  read_file: '读文件。大文件用 offset/limit。',
  write_file: '写或覆盖。覆盖前先 read。超长 append=true。成功回执含落地正文。',
  edit_file: '小段替换。改前先 read。',
  set_meta: 'name/description/themeColor/colorScheme。默认浅色。',
  check_preview: '预览检查。改完必用。',
  ask_user: '提问并显示。预览后 feedback；偏好用 plan 不暂停但仍显示。开工问带 then；点选项或输入与选项原文相同都会发出动作。',
  finish: '结束。summary 口语短句。',
}

/** Tools named by a harness pack; compact allowlists keep short descriptions. */
export function toolsForPack(
  pack: {
    tools: readonly string[]
    domain?: string
    workspace?: string
  },
  locale: AgentLocale = 'zh-CN',
  opts?: { includeExplore?: boolean },
) {
  const allow = new Set(pack.tools)
  const filtered = withoutPhoneRemoved(
    withoutExploreUnlessOn(
      AGENT_TOOLS.filter((t) => allow.has(t.function.name)),
      opts?.includeExplore,
    ),
  )
  const compact =
    filtered.length > 0 &&
    filtered.every((t) => PAGE_TOOL_NAMES.has(t.function.name))
  if (!compact) return localizeToolList(filtered, false, locale)
  return localizeToolList(
    filtered.map((t) => {
      const description = PAGE_TOOL_DESCRIPTIONS[t.function.name]
      if (!description) return t
      return {
        ...t,
        function: {
          ...t.function,
          description,
        },
      }
    }),
    true,
    locale,
  )
}

/** Project-root coding tools — only official.coding / project workspace. */
const PROJECT_CODING_TOOLS = new Set([
  'rename_file',
  'run_command',
  'show_diff',
])

/** Tools exposed to the LLM. Skin and scene studios are gone; every mode gets the light-app list. */
export function toolsForStudioMode(
  _mode: AgentStudioMode = 'app',
  locale: AgentLocale = 'zh-CN',
  opts?: { includeExplore?: boolean },
) {
  const finish = <T extends { function: { name: string } }>(list: T[]) =>
    withoutPhoneRemoved(withoutExploreUnlessOn(list, opts?.includeExplore))
  return finish(
    localizeToolList(
      AGENT_TOOLS.filter((t) => !PROJECT_CODING_TOOLS.has(t.function.name)),
      false,
      locale,
    ),
  )
}

