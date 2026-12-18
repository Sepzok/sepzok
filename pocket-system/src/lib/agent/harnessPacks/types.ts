import type { AgentStudioMode, AgentToolName } from '../tools/types.ts'
import { harnessPackHostPluginId } from './hostPluginRegistry.ts'

import { STUDIO_HARNESS_PACK_FORMAT } from './format.assembled.ts'
export { STUDIO_HARNESS_PACK_FORMAT }
export const STUDIO_HARNESS_PACK_VERSION = 1 as const

import {
  OFFICIAL_HARNESS_IDS,
  LEGACY_STANDALONE_HARNESS_ID,
  LEGACY_SUITE_HARNESS_ID,
  canonicalizeOfficialHarnessId,
} from './officialIds.ts'
export * from './officialIds.ts'

export type OfficialHarnessId =
  (typeof OFFICIAL_HARNESS_IDS)[keyof typeof OFFICIAL_HARNESS_IDS]

export type StudioHarnessSurface =
  | 'coding'
  | 'app'
  | 'skin'
  | 'scene'
  | 'play'
  | 'p3d'
  | 'draw'
  | 'voxel'

export type StudioHarnessWorkspace =
  | 'project'
  | 'light-app'
  | 'play'
  | 'p3d'
  | 'draw'
  | 'voxel'
  | 'skin'
  | 'scene'

export type StudioHarnessDomain =
  | 'coding'
  | 'app'
  | 'play'
  | 'p3d'
  | 'draw'
  | 'voxel'
  | 'skin'
  | 'scene'
  | 'custom'

export type StudioHarnessRequireTests =
  | 'never'
  | 'if_present'
  | 'always'
  | 'after_usable'

export interface StudioHarnessLoop {
  maxTurns?: number
  contextCharBudget?: number
  historyRecent?: number
  enableThinking?: boolean
  requirePreview?: boolean
  requireTests?: StudioHarnessRequireTests
  requireScreenshotCompare?: boolean
  skipEndCheck?: boolean
  maxCheckPreview?: number | null
  maxRunTests?: number | null
  /**
   * official.suite only (legacy official.minicpm2b). Runtime ignores unless
   * isSuiteHarnessId. Community parse must not copy these fields.
   */
  shortCtx?: {
    fitBudgetToNctx?: boolean
    capToolReceipts?: boolean
    pairTrimHistory?: boolean
    compactOnPressure?: boolean
    discloseToolsByTurn?: boolean
  }
  /**
   * official.suite only. Runtime ignores unless isSuiteHarnessId.
   * Community parse must not copy this field.
   */
  salvageChatFiles?: boolean
}

export const PACK_EMPTY_NOTICE_MAX_CHARS = 160
export const PACK_COMPOSER_PLACEHOLDER_MAX_CHARS = 80

export interface StudioHarnessChrome {
  /** Opt into the official light-app example picker. Community default is off. */
  createGuide?: boolean
}

export interface StudioHarnessPack {
  format: typeof STUDIO_HARNESS_PACK_FORMAT
  version: typeof STUDIO_HARNESS_PACK_VERSION
  id: string
  title: string
  domain: StudioHarnessDomain
  workspace: StudioHarnessWorkspace
  systemPrompt: string
  tools: AgentToolName[]
  loop: StudioHarnessLoop
  official?: boolean
  emptyNotice?: string
  composerPlaceholder?: string
  chrome?: StudioHarnessChrome
}

export const STUDIO_HARNESS_SURFACES: StudioHarnessSurface[] = [
  'coding',
  'app',
  'skin',
  'scene',
  'play',
  'p3d',
  'draw',
  'voxel',
]

/**
 * Product「创作方式」与加号流程只露出这些官方包。
 * 其余官方包仍可被 resolve（端侧自动绑、旧钉选），但不进 shipping 名单。
 */
export const SHIPPING_OFFICIAL_HARNESS_IDS: readonly OfficialHarnessId[] = [
  OFFICIAL_HARNESS_IDS.coding,
  OFFICIAL_HARNESS_IDS.app,
]

/** Surfaces shown in settings routing. Full STUDIO_HARNESS_SURFACES stays for prefs/resolve. */
export const SHIPPING_STUDIO_HARNESS_SURFACES: readonly StudioHarnessSurface[] = [
  'coding',
  'app',
]

export function isShippingOfficialHarnessId(id: string): boolean {
  const canonical = canonicalizeOfficialHarnessId(id)
  return (SHIPPING_OFFICIAL_HARNESS_IDS as readonly string[]).includes(
    canonical,
  )
}

export const DEFAULT_SURFACE_HARNESS: Record<
  StudioHarnessSurface,
  OfficialHarnessId
> = {
  coding: OFFICIAL_HARNESS_IDS.coding,
  app: OFFICIAL_HARNESS_IDS.app,
  skin: OFFICIAL_HARNESS_IDS.skin,
  scene: OFFICIAL_HARNESS_IDS.scene,
  play: OFFICIAL_HARNESS_IDS.play,
  p3d: OFFICIAL_HARNESS_IDS.p3d,
  draw: OFFICIAL_HARNESS_IDS.draw,
  voxel: OFFICIAL_HARNESS_IDS.voxel,
}

export const COMMUNITY_WORKSPACES = new Set<StudioHarnessWorkspace>([
  'light-app',
  /** Same no-`entry` rule; tools must stay inside the project coding whitelist. */
  'project',
])

export const ON_DEVICE_PROMPT_MAX_CHARS = 1800
export const CLOUD_PROMPT_MAX_CHARS = 8000

export const PAGE_HARNESS_TOOL_NAMES: AgentToolName[] = [
  'list_files',
  'read_file',
  'write_file',
  'edit_file',
  'set_meta',
  'check_preview',
  'ask_user',
  'finish',
]

/** Community `workspace: project` — coding tools only; no light-app preview/plan gates. */
export const COMMUNITY_PROJECT_TOOL_NAMES: AgentToolName[] = [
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

export function isStandaloneHarnessId(id: string | undefined): boolean {
  return (
    id === OFFICIAL_HARNESS_IDS.standalone || id === LEGACY_STANDALONE_HARNESS_ID
  )
}

export function isSuiteHarnessId(id: string | undefined): boolean {
  return id === OFFICIAL_HARNESS_IDS.suite || id === LEGACY_SUITE_HARNESS_ID
}

export function isSlimWebpagePackId(id: string | undefined): boolean {
  return isStandaloneHarnessId(id) || isSuiteHarnessId(id)
}

/** @deprecated use isSlimWebpagePackId */
export function isMinicpmFamilyPackId(id: string | undefined): boolean {
  return isSlimWebpagePackId(id)
}

/** @deprecated use isSuiteHarnessId */
export function isMinicpm2bPackId(id: string | undefined): boolean {
  return isSuiteHarnessId(id)
}

export function isOfficialHarnessId(id: string): boolean {
  const canonical = canonicalizeOfficialHarnessId(id)
  return (
    canonical === OFFICIAL_HARNESS_IDS.coding ||
    canonical === OFFICIAL_HARNESS_IDS.app ||
    canonical === OFFICIAL_HARNESS_IDS.standalone ||
    canonical === OFFICIAL_HARNESS_IDS.suite ||
    canonical === OFFICIAL_HARNESS_IDS.skin ||
    canonical === OFFICIAL_HARNESS_IDS.scene ||
    canonical === OFFICIAL_HARNESS_IDS.play ||
    canonical === OFFICIAL_HARNESS_IDS.p3d ||
    canonical === OFFICIAL_HARNESS_IDS.draw ||
    canonical === OFFICIAL_HARNESS_IDS.voxel
  )
}

export function studioModeFromPack(pack: StudioHarnessPack): AgentStudioMode {
  if (pack.workspace === 'skin' || pack.domain === 'skin') return 'skin'
  if (pack.workspace === 'scene' || pack.domain === 'scene') return 'scene'
  return 'app'
}

export function isSlimOnDevicePack(pack: StudioHarnessPack): boolean {
  if (pack.systemPrompt.length > ON_DEVICE_PROMPT_MAX_CHARS) return false
  if (pack.tools.includes('run_tests')) return false
  if (pack.tools.includes('search_harness_rules')) return false
  return pack.tools.every((name) => PAGE_HARNESS_TOOL_NAMES.includes(name))
}

function defaultOfficialHarnessHostPlugin(harnessId: string): string | undefined {
  const entry = Object.entries(OFFICIAL_HARNESS_IDS).find(
    ([, value]) => value === harnessId,
  )
  if (!entry) return undefined
  const [key] = entry
  return `harness-pack-${key}`
}

export function pluginIdForHarnessPack(id: string): string {
  const canonical = canonicalizeOfficialHarnessId(id)
  const registered = harnessPackHostPluginId(canonical)
  if (registered) return registered
  const derived = defaultOfficialHarnessHostPlugin(canonical)
  if (derived) return derived
  return `harness-pack:${canonical}`
}
