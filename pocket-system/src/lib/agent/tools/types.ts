import type {
  AppFileMap,
  AppIcon,
  AppQuickAction,
  HomeWidget,
  SkinShellNav,
} from '../../../types.ts'
import type { CapabilityRequest } from '../../gateway/types.ts'
import type { HostTokens } from '../../hostTokens.ts'
import type { AppTestSuite } from '../appTestRunner.ts'

export type AgentStudioMode = 'app' | 'skin' | 'scene'

export type AgentToolName =
  | 'list_files'
  | 'read_file'
  | 'grep_file'
  | 'explore_readonly'
  | 'write_file'
  | 'edit_file'
  | 'delete_file'
  | 'rename_file'
  | 'run_command'
  | 'show_diff'
  | 'set_meta'
  | 'list_icons'
  | 'search_icons'
  | 'set_icon'
  | 'list_platform_examples'
  | 'read_platform_example'
  | 'list_asset_kits'
  | 'ensure_asset_module'
  | 'list_art_media'
  | 'ensure_art_media'
  | 'sprite_build'
  | 'sprite_edit'
  | 'install_generated_sprite'
  | 'list_agent_workflows'
  | 'read_agent_workflow'
  | 'list_official_templates'
  | 'read_official_template_file'
  | 'search_harness_rules'
  | 'read_harness_rule'
  | 'list_direction_nodes'
  | 'expand_direction_node'
  | 'search_app_history'
  | 'read_app_history'
  | 'list_installed_apps'
  | 'summarize_installed_app'
  | 'list_app_storage'
  | 'read_app_storage'
  | 'run_data_migration'
  | 'run_db_migration'
  | 'list_app_versions'
  | 'restore_app_version'
  | 'commit_app_version'
  | 'fetch_web_page'
  | 'update_task_brief'
  | 'update_create_plan'
  | 'update_app_spec'
  | 'check_preview'
  | 'run_tests'
  | 'interact_preview'
  | 'ask_user'
  | 'suggest_idea'
  | 'update_idea'
  | 'adopt_idea'
  | 'finish'

/** Structured question waiting for the user (run ends; Studio awaits answer). */
export interface AwaitingUserAsk {
  question: string
  options?: string[]
  purpose: 'feedback' | 'choice' | 'plan'
  rows?: import('../askRows.ts').AskTableRow[]
  optionActions?: string[]
}

/** Non-blocking plan ask; loop continues. */
export interface LiveAsk {
  question: string
  options?: string[]
  purpose: 'plan'
  assumption: string
  rows?: import('../askRows.ts').AskTableRow[]
}

export const TASK_BRIEF_MAX_CHARS = 2_000

export interface WorkspaceMeta {
  nameIsAutomatic?: boolean
  name: string
  description: string
  entry: string
  /** System share opt-in; null clears; omit leaves unchanged on set_meta */
  acceptShare?: { mimeTypes: string[] } | null
  acceptScan?: { prefixes: string[] } | null
  /** System keyboard eligibility. null clears; omit leaves unchanged. */
  acceptKeyboard?: true | null
  /**
   * Home-list shortcut actions. null / [] clears; omit leaves unchanged.
   */
  quickActions?: AppQuickAction[] | null
  /**
   * Scene / host-mailbox identity. null clears; omit leaves unchanged.
   */
  packageKey?: string | null
  packageVersion?: string | null
  /**
   * Writeback Environment binding. Host-owned; not set via set_meta.
   * Default `local` when omitted.
   */
  binding?: { envId: import('../../environment/ids').EnvIdString } | null
  /**
   * Typed input/output ports. null / [] clears; omit leaves unchanged.
   */
  ports?: import('../../../types.ts').PocketApp['ports'] | null
  /**
   * Home-dashboard widget. null clears; omit leaves unchanged.
   */
  homeWidget?: HomeWidget | null
  /**
   * Declared gateway capabilities for first-run grant UX.
   * null clears; omit leaves unchanged on set_meta.
   */
  recordContractVersion?: 1
  recordDeclaration?: 'managed' | 'explicit' | 'cleared'
  requestedCapabilities?: CapabilityRequest[] | null
  /**
   * Host force-orientation while RunView is open (game-style).
   * null clears to follow device; omit leaves unchanged on set_meta.
   */
  preferredOrientation?: 'any' | 'landscape' | 'portrait' | null
  /**
   * Library category label. null clears; omit leaves unchanged on set_meta.
   * Short Chinese name; normalized like Library UI.
   */
  category?: string | null
  /** Catalog icon; null clears; omit leaves unchanged on set_icon */
  icon?: AppIcon | null
  /** Skin Studio only */
  studioMode?: AgentStudioMode
  /**
   * Host status bar / meta theme (light apps + skin).
   * null clears (follow skin); omit leaves unchanged on set_meta.
   */
  colorScheme?: 'light' | 'dark' | null
  themeColor?: string | null
  hostTokens?: HostTokens
  /** Optional host bottom tabs (skin studio). null clears to default. */
  nav?: SkinShellNav | null
  /**
   * 长任务计划（目标/已完成/待做）；随 app 持久化。
   * null/空串清除。
   */
  taskBrief?: string | null
  /**
   * User-facing create plan. Host-owned; Agent updates via update_create_plan.
   * null clears. Not light-app export meta.
   */
  createPlan?: import('../../studio/createPlan.ts').CreatePlan | null
  /**
   * Remake blueprint. Host-owned; Agent updates via update_app_spec.
   */
  appSpec?: import('../../studio/appSpec.ts').AppSpec | null
  /**
   * Host-only: create-IM draft snapshot for suggest_idea.
   * Not light-app meta; do not persist from set_meta.
   */
  createIdeaHint?: {
    categoryId?: string
    topicId?: string
    categoryIds?: string[]
    topicIds?: string[]
    capabilityIds?: string[]
    /** Titles for generation-plugin ids in capabilityIds (native has no static row for them). */
    capabilityLabels?: Record<string, { zh: string; en: string }>
    invokeActionKeys?: string[]
    ideaNotes?: string
    sparkPicks?: string[]
    allowHeavy?: boolean
    allowVoxel?: boolean
    categoryCustom?: string
    topicCustom?: string
    excludeTitles?: string[]
    excludeGoals?: string[]
    freshnessPriorCount?: number
    historyNotes?: string[]
    prefHints?: string
    actionHints?: string
    form?: string
    orientation?: string
    projection?: string
  }
}

export interface WorkspaceState {
  files: AppFileMap
  meta: WorkspaceMeta
  finished: boolean
  finishSummary: string
  /** Optional model-authored follow-ups after a successful finish(); never host-filled. */
  finishNextSteps?: string[]
  /** When set, run should pause for user input (not finished). */
  awaitingUser: AwaitingUserAsk | null
  /** Non-blocking plan ask; does not pause the run. */
  liveAsk: LiveAsk | null
  /** 本轮会话内已成功 read_file 的路径（含新建后视为已读） */
  readPaths: Set<string>
  /**
   * Paths that landed a truncated write_file prefix. Cleared by a syntax-ok
   * append, a successful edit_file, or delete_file. Until then, write_file
   * without append=true is refused.
   */
  needsTruncatedAppend: Set<string>
  /** 本轮已调用 check_preview 次数（含显式上限后的拒绝） */
  checkPreviewCount: number
  /**
   * 本 run check_preview 次数上限；null = 不限。
   * 默认不限；harness pack 可显式设数字。
   */
  maxCheckPreviewPerRun: number | null
  /** 最近一次 check_preview 是否通过（无运行时 error） */
  lastPreviewCheckOk: boolean
  /** 最近一次 check_preview 因无 DOM 等环境不可用 */
  lastPreviewUnsupported: boolean
  /** Which preview host last check_preview used. */
  lastPreviewHost: 'run' | 'voxel' | ''
  /** 本轮已调用 run_tests 次数（含达上限后的拒绝） */
  runTestsCount: number
  /** 本 run run_tests 次数上限；null = 不限 */
  maxRunTestsPerRun: number | null
  /** 本轮已调用 interact_preview 次数（含达上限后的拒绝） */
  interactPreviewCount: number
  /** 本 run interact_preview 次数上限；null = 不限 */
  maxInteractPreviewPerRun: number | null
  /** 本轮 interact_preview 已回传的截图数 */
  interactPreviewScreenshotCount: number
  /** 最近一次 run_tests 是否通过（须非 empty，且覆盖现有 suite） */
  lastRunTestsOk: boolean
  /** 最近一次 run_tests 因无 DOM 等环境不可用 */
  lastRunTestsUnsupported: boolean
  /** 最近一次成功/完成的 run_tests suite（用于 finish 覆盖检查） */
  lastRunTestsSuite: AppTestSuite | undefined
  /** 本轮是否改过工作区文件/元数据（纯问答 finish 豁免预览门禁） */
  mutatedThisRun: boolean
  /**
   * Current Studio app id (for self-ref guard on summarize_installed_app).
   * Empty when unknown / skin-only.
   */
  currentAppId: string
  requireTests: 'never' | 'if_present' | 'always' | 'after_usable'
  /**
   * Snapshot at loop start: workspace was already a usable app (not blank starter).
   * after_usable uses this, not files at finish time.
   */
  startedUsable: boolean
  requirePreview: boolean
  /** Agent-facing copy locale for this run. Tests default zh-CN. */
  locale: import('../../i18n/types.ts').Locale
  /** Official / community harness id for this run. Empty in most unit tests. */
  harnessPackId: string
  /** Empty-create idea discussion: still revising the card. */
  ideaDiscussActive: boolean
  /** A write was held because the usable plan still waits for start (not an error). */
  writeHeldForPlanStart: boolean
  /** A sealed edition deferred an app write. Plan and test updates cannot replace it. */
  pendingEditionWrites?: Set<string>
  /** This loop already called adopt_idea. */
  ideaDiscussAdopted: boolean
  /** This run's user prompt is the host start-making text. */
  hostMakeFromPrompt: boolean
  /** This run's raw user prompt (icon-change unlock; not sent to the model). */
  lastUserPrompt: string
  /**
   * When set, file / command tools use the project FS backend under this label
   * (project coding). Empty = light-app in-memory `files` map.
   */
  projectRootLabel: string
  /** After sealed-plan app-file mutation: emit createPlan on next tool_end. */
  emitCreatePlan: boolean
  /** Paths mutated this turn for show_diff (project or light-app). */
  turnDiffPaths: string[]
  /** First body this turn, then the latest body. Missing key means the write did not record text. */
  turnDiffBefore: Record<string, string | null>
  turnDiffAfter: Record<string, string | null>
}

export interface ToolCall {
  id: string
  name: string
  arguments: string
}

export interface ToolResult {
  toolCallId: string
  name: string
  content: string
  isError?: boolean
  /** data:image/* URLs for multimodal tool results (e.g. run_tests screenshots) */
  images?: string[]
}

export type CreateWorkspaceOptions = {
  /** null / 省略 = 不限 */
  maxCheckPreviewPerRun?: number | null
  /** null = 不限；省略则默认 MAX_RUN_TESTS_PER_RUN */
  maxRunTestsPerRun?: number | null
  /** null = 不限；省略则默认 MAX_INTERACT_PREVIEW_PER_RUN */
  maxInteractPreviewPerRun?: number | null
  /** Current Studio app id for cross-app summarize self-ref guard */
  currentAppId?: string
  /** Finish gate: never / only if tests exist / always write+run / after first usable version. */
  requireTests?: 'never' | 'if_present' | 'always' | 'after_usable'
  /** Loop-start snapshot; omit to derive from files (not empty starter). */
  startedUsable?: boolean
  requirePreview?: boolean
  /** Keep the given files map (lazy / proxy). Do not clone or walk every path. */
  reuseFiles?: boolean
  /** Agent-facing copy locale. Omit = zh-CN (stable for unit tests). */
  locale?: import('../../i18n/types.ts').Locale
  /** Official / community harness id. Omit = empty (non-MiniCPM gates stay off). */
  harnessPackId?: string
  /** Project coding root label; enables project FS file tools when backend is set. */
  projectRootLabel?: string
  /** This run's user prompt for host-side gates (e.g. icon change unlock). */
  lastUserPrompt?: string
}

export type ExecuteToolOptions = {
  allowHeavyProjects?: boolean
  /** Host-only: land a truncated write_file prefix. Never accept this from model args. */
  partialWrite?: boolean
  /** Transcript for the empty-create idea-discuss write gate. */
  transcript?: readonly import('../../../types.ts').ChatMessage[]
  /** Tests: inject page fetch. Production uses Sepzok cloud /v1/web-page. */
  fetchWebPage?: (url: string) => Promise<{
    url: string
    finalUrl?: string
    title?: string
    description?: string
    text?: string
    truncated?: boolean
  }>
}

export type PlatformOpts = { allowHeavy: boolean }
