import {
  AGENT_SYSTEM_PROMPT,
  VOXEL_AGENT_SYSTEM_PROMPT,
} from '../../systemPrompt.ts'
import { isEnglishAgentLocale } from '../agentLocale.ts'
import type { Locale } from '../../i18n/types.ts'
import { AGENT_SYSTEM_PROMPT_EN } from '../prompts/appAgent.en.ts'
import { VOXEL_AGENT_SYSTEM_PROMPT_EN } from '../prompts/voxelAgent.en.ts'
import { toolsForStudioMode } from '../tools/schemas.ts'
import type { AgentToolName } from '../tools/types.ts'
import {
  canonicalizeOfficialHarnessId,
  OFFICIAL_HARNESS_IDS,
  STUDIO_HARNESS_PACK_FORMAT,
  STUDIO_HARNESS_PACK_VERSION,
  type OfficialHarnessId,
  type StudioHarnessPack,
} from './types.ts'

function namesForMode(
  mode: 'app' | 'skin' | 'scene',
): AgentToolName[] {
  return toolsForStudioMode(mode, 'zh-CN', { includeExplore: true }).map(
    (t) => t.function.name as AgentToolName,
  )
}

/** Compact on-device packs (standalone). Community allowlist stays 8. */
export const OFFICIAL_COMPACT_TOOL_NAMES: AgentToolName[] = [
  'read_file',
  'write_file',
  'set_meta',
  'check_preview',
  'ask_user',
  'finish',
]

/** @deprecated use OFFICIAL_COMPACT_TOOL_NAMES */
export const OFFICIAL_PAGE_TOOL_NAMES = OFFICIAL_COMPACT_TOOL_NAMES

const CODING_PROMPT = `你是随造（Sepzok）项目助手：在用户选定的项目根目录里做日常改代码。
可以搜索、读取、修改、删除、重命名文件；在项目根执行命令并查看输出与退出码；用 show_diff 看本轮改动；需要时 fetch_web_page；可提问与结束。
路径与命令不得越出项目根；越界须失败可见。
不要教用户「先写创作计划」「先过预览」；不要当轻应用创作助手（不设应用图标、不做轻应用预览闸门）。`

const CODING_PROMPT_EN = `You are the Sepzok project coding assistant. Work only inside the user-chosen project root.
Search, read, edit, delete, and rename files; run commands in that root and report stdout/stderr/exit code; use show_diff for this turn's edits; fetch a web page when needed; ask or finish.
Paths and commands outside the project root must fail visibly.
Do not teach create-plan or light-app preview gates. Do not act as the light-app studio agent.`

export const OFFICIAL_CODING_TOOL_NAMES: AgentToolName[] = [
  'list_files',
  'read_file',
  'grep_file',
  'write_file',
  'edit_file',
  'delete_file',
  'rename_file',
  'run_command',
  'show_diff',
  'fetch_web_page',
  'search_harness_rules',
  'read_harness_rule',
  'ask_user',
  'finish',
]

const OFFICIAL_SYSTEM_PROMPT_EN: Partial<Record<OfficialHarnessId, string>> = {
  [OFFICIAL_HARNESS_IDS.coding]: CODING_PROMPT_EN,
  [OFFICIAL_HARNESS_IDS.app]: AGENT_SYSTEM_PROMPT_EN,
  [OFFICIAL_HARNESS_IDS.voxel]: VOXEL_AGENT_SYSTEM_PROMPT_EN,
}

function localizeOfficialPack(
  pack: StudioHarnessPack,
  locale?: Locale,
): StudioHarnessPack {
  if (!isEnglishAgentLocale(locale)) return pack
  const systemPrompt = OFFICIAL_SYSTEM_PROMPT_EN[pack.id as OfficialHarnessId]
  if (!systemPrompt) return pack
  if (pack.id === OFFICIAL_HARNESS_IDS.voxel) {
    const world = 'What happens in this world'
    return {
      ...pack,
      systemPrompt,
      emptyNotice: world,
      composerPlaceholder: world,
    }
  }
  return { ...pack, systemPrompt }
}

function officialPack(
  pack: Omit<StudioHarnessPack, 'format' | 'version' | 'official'>,
): StudioHarnessPack {
  return {
    format: STUDIO_HARNESS_PACK_FORMAT,
    version: STUDIO_HARNESS_PACK_VERSION,
    official: true,
    ...pack,
  }
}

/** Live packs only. Retired ids stay on OFFICIAL_HARNESS_IDS so callers compile, and resolve as missing. */
export const OFFICIAL_HARNESS_PACKS: Partial<
  Record<OfficialHarnessId, StudioHarnessPack>
> = {
  [OFFICIAL_HARNESS_IDS.coding]: officialPack({
    id: OFFICIAL_HARNESS_IDS.coding,
    title: '项目',
    domain: 'coding',
    workspace: 'project',
    systemPrompt: CODING_PROMPT,
    tools: [...OFFICIAL_CODING_TOOL_NAMES],
    loop: {
      requirePreview: false,
      requireTests: 'never',
      skipEndCheck: true,
    },
    emptyNotice: '选择项目文件夹后开始改代码',
    composerPlaceholder: 'chrome.project.composerPlaceholder',
  }),
  [OFFICIAL_HARNESS_IDS.app]: officialPack({
    id: OFFICIAL_HARNESS_IDS.app,
    title: '轻应用',
    domain: 'app',
    workspace: 'light-app',
    systemPrompt: AGENT_SYSTEM_PROMPT,
    tools: namesForMode('app'),
    loop: {
      requirePreview: true,
      requireTests: 'after_usable',
    },
  }),
  [OFFICIAL_HARNESS_IDS.voxel]: officialPack({
    id: OFFICIAL_HARNESS_IDS.voxel,
    title: '方块世界',
    domain: 'voxel',
    workspace: 'voxel',
    systemPrompt: VOXEL_AGENT_SYSTEM_PROMPT,
    tools: namesForMode('app'),
    loop: {
      requirePreview: true,
      requireTests: 'never',
    },
    emptyNotice: '说说这个世界里要发生什么',
    composerPlaceholder: '说说这个世界里要发生什么',
  }),
}

export function listOfficialHarnessPacks(): StudioHarnessPack[] {
  return Object.values(OFFICIAL_HARNESS_PACKS).filter(
    (pack): pack is StudioHarnessPack => pack != null,
  )
}

export function getOfficialHarnessPack(
  id: string,
): StudioHarnessPack | undefined {
  return OFFICIAL_HARNESS_PACKS[
    canonicalizeOfficialHarnessId(id) as OfficialHarnessId
  ]
}

export function localizeOfficialHarnessPack(
  pack: StudioHarnessPack,
  locale?: Locale,
): StudioHarnessPack {
  return localizeOfficialPack(pack, locale)
}

export function officialPackForStudioMode(
  mode: 'app' | 'skin' | 'scene',
  locale?: Locale,
): StudioHarnessPack {
  if (mode === 'skin' || mode === 'scene') {
    throw new Error(`官方包已去掉 ${mode}`)
  }
  const pack = OFFICIAL_HARNESS_PACKS[OFFICIAL_HARNESS_IDS.app]
  if (!pack) throw new Error('缺少官方轻应用包')
  return localizeOfficialPack(pack, locale)
}
