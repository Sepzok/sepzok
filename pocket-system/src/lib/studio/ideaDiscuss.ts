/**
 * Empty-create idea discussion: update the card, do not write files
 * until the user sends a making request. adopt_idea does not unlock writes.
 */
import type { ChatMessage } from '../../types.ts'
import {
  canonicalizeOfficialHarnessId,
  OFFICIAL_HARNESS_IDS,
} from '../agent/harnessPacks/types.ts'
import { isVoxelWorldApp } from '../voxel/identity.ts'
import {
  createMakePhase,
  isCreateExecuteRequested,
  isCreatePlanConfirmed,
  hasUsableCreatePlan,
  waitingForCreatePlanConfirm,
  type CreatePlan,
} from './createPlan.ts'
import { isEmptyStarterApp } from './emptyStarter.ts'
import { isPlanDocPath } from './planFiles.ts'
import { hydrateCreatePlanFromFiles } from './planSync.ts'
import {
  buildIdeaCardText,
  formatUseIdeaTranscript,
  hasIdeaAdoptAfter,
  ideaGoalFromCard,
  ideaTitleFromCard,
  isCompletedIdeaCard,
} from './createImIdeaCards.ts'
import { createChoiceMessage, createImResult } from './createImMessages.ts'

export const IDEA_DISCUSS_BLOCKED_TOOLS = new Set([
  'write_file',
  'edit_file',
  'delete_file',
  'set_meta',
  'set_icon',
  'check_preview',
])

export type IdeaDiscussCard = Pick<
  ChatMessage,
  'id' | 'role' | 'kind' | 'content'
>

export function latestCompletedIdea<T extends IdeaDiscussCard>(
  messages: readonly T[],
): T | undefined {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (isCompletedIdeaCard(messages[i])) return messages[i]
  }
  return undefined
}

export function isIdeaDiscussActive(opts: {
  files?: Record<string, string>
  /** Caller already checked the starter. Avoids handing the file map to the native loop. */
  starterEmpty?: boolean
  messages: readonly Pick<
    ChatMessage,
    'id' | 'role' | 'kind' | 'content' | 'choiceSource'
  >[]
  adoptedThisLoop?: boolean
}): boolean {
  if (opts.adoptedThisLoop) return false
  const empty =
    opts.starterEmpty === true ||
    (opts.files != null && isEmptyStarterApp(opts.files))
  if (!empty) return false
  const idea = latestCompletedIdea(opts.messages)
  if (!idea) return false
  return !hasIdeaAdoptAfter(opts.messages, idea.id)
}

/** Studio light-app create waits for Confirm. MiniCPM / voxel / other packs do not. */
export function isAppCreateWriteGatePack(harnessPackId?: string): boolean {
  if (!harnessPackId) return true
  return canonicalizeOfficialHarnessId(harnessPackId) === OFFICIAL_HARNESS_IDS.app
}

export function shouldBlockIdeaDiscussWrites(opts: {
  files: Record<string, string>
  messages: readonly Pick<
    ChatMessage,
    'id' | 'role' | 'kind' | 'content' | 'choiceSource'
  >[]
  adoptedThisLoop?: boolean
  toolName?: string
  /** Loop already decided discuss mode (native start body). */
  activeFlag?: boolean
  createPlan?: CreatePlan | null
  harnessPackId?: string
  path?: string
  /** Host already sent「按这份计划开始做」for this run. */
  hostMakeFromPrompt?: boolean
}): boolean {
  if (opts.toolName && !IDEA_DISCUSS_BLOCKED_TOOLS.has(opts.toolName)) {
    return false
  }
  if (
    opts.harnessPackId === OFFICIAL_HARNESS_IDS.voxel ||
    isVoxelWorldApp({ files: opts.files })
  ) {
    return false
  }
  const plan =
    hydrateCreatePlanFromFiles(opts.files, opts.createPlan) || opts.createPlan
  const started =
    opts.hostMakeFromPrompt === true ||
    isCreatePlanConfirmed(opts.createPlan) ||
    isCreateExecuteRequested(opts.createPlan) ||
    isCreatePlanConfirmed(plan) ||
    isCreateExecuteRequested(plan)
  const phase = createMakePhase({
    files: opts.files,
    plan,
    makeRequested: started,
  })
  if (phase === 'making') return false
  if (phase === 'built' && started && hasUsableCreatePlan(plan)) return false
  if (
    (opts.toolName === 'write_file' || opts.toolName === 'edit_file') &&
    isPlanDocPath(opts.path)
  ) {
    return false
  }
  if (opts.activeFlag) return true
  if (isIdeaDiscussActive(opts)) return true
  if (
    (phase === 'draft' || phase === 'ready') &&
    isAppCreateWriteGatePack(opts.harnessPackId)
  ) {
    return true
  }
  return false
}

const HOST_MAKE_HINT_MARKERS = [
  '【工作区提示】',
  '[Workspace]',
  '【独立网页】',
  '[Skin workspace]',
  '【皮肤工作区】',
  '【场景工作区】',
  '[Scene workspace]',
  '【用户可见语言】',
  '[User-visible language]',
]

/** Host start text, before the workspace hint. Unusable prompts stay closed. */
export function isHostMakePrompt(userPrompt: string): boolean {
  let intent = userPrompt
  for (const marker of HOST_MAKE_HINT_MARKERS) {
    const idx = intent.indexOf(marker)
    if (idx >= 0) intent = intent.slice(0, idx)
  }
  intent = intent.trim()
  if (intent.includes('先写 plans/1.md') || intent.includes('任务计划还不能勾')) {
    return false
  }
  return intent.includes('按这份计划开始做')
}

export function ideaDiscussWriteBlockMessage(locale: 'zh-CN' | 'en'): string {
  return locale === 'en'
    ? 'Empty app: write plans/1.md (or update_create_plan with at least two checkable steps). Do not write app files. When the plan is usable, stop — the host starts making from your preference. Do not ask_user whether to start. adopt_idea does not replace a making request.'
    : '空应用先写 plans/1.md（或 update_create_plan，至少两条能勾的步骤）。不要写应用文件。计划可勾后停下，由宿主按偏好自动开始做。不要 ask_user 问要不要开始。adopt_idea 不能代替用户发出要做的需求。'
}

/** Plan is usable and waits for the host start: a held write is not a failure. */
export function ideaDiscussWriteHeldMessage(locale: 'zh-CN' | 'en'): string {
  return locale === 'en'
    ? 'The plan is on the card and waits for the user to start. This write was held, not applied. End this turn now; the host starts making from the plan, then you write app files.'
    : '计划已在卡片上，等用户开始。这次写入已暂缓，没有生效。本轮到此结束，宿主开始做之后再写应用文件。'
}

/** After Confirm on an empty app, do not pause to ask whether to start. */
export function shouldBlockAskAfterCreatePlanConfirm(opts: {
  files: Record<string, string>
  createPlan?: CreatePlan | null
}): boolean {
  return (
    createMakePhase({ files: opts.files, plan: opts.createPlan }) === 'making'
  )
}

export function createPlanConfirmedAskBlockMessage(
  locale: 'zh-CN' | 'en',
): string {
  return locale === 'en'
    ? 'The user already sent a making request. Write app files now (index.html). Do not ask whether to start. If they want to change the main path, call ask_user(purpose=choice) with then ["studio.app.modify","studio.ask.dismiss"].'
    : '用户已经发出需求。立刻写应用文件（index.html），不要再问要不要开始。若要换主路径，调用 ask_user(purpose=choice)，then: ["studio.app.modify","studio.ask.dismiss"]。'
}

/**
 * Which asks a free-text turn may raise.
 * Unconfirmed usable plan: none — host preference owns start.
 * Confirmed but still the empty starter: only a main-path change (studio.app.modify).
 * Plan/feedback asks do not stand in for those buttons.
 */
export function hostAskBlockedByPhase(opts: {
  purpose: string
  optionActions?: readonly string[]
  waitingUnconfirmed: boolean
  confirmedEmpty: boolean
}): boolean {
  if (!opts.waitingUnconfirmed && !opts.confirmedEmpty) return false
  if (opts.purpose === 'plan' || opts.purpose === 'feedback') return true
  // Host auto-start preference is the confirm path; start-make chips block it.
  if (opts.waitingUnconfirmed) return true
  return !(opts.optionActions ?? []).includes('studio.app.modify')
}

/**
 * Start-making ask while the plan is still unconfirmed.
 * Other asks stay blocked so discussion turns do not nag.
 */
export function isCreateStartMakeAsk(
  optionActions: readonly string[] | undefined,
  purpose: string,
): boolean {
  if (purpose === 'plan' || purpose === 'feedback') return false
  return Boolean(optionActions?.includes('studio.app.make'))
}

/** Quoted plan edits wait on the card, not an ask to start making. */
export function shouldBlockAskWhileWaitingCreatePlanConfirm(opts: {
  files: Record<string, string>
  createPlan?: CreatePlan | null
}): boolean {
  return waitingForCreatePlanConfirm(opts.files, opts.createPlan)
}

export function unconfirmedPlanAskBlockMessage(
  locale: 'zh-CN' | 'en',
): string {
  return locale === 'en'
    ? 'The plan is on the card. Revise one item with update_create_plan, then stop. The host starts making from your preference — do not ask_user whether to start.'
    : '计划已写在卡片上。改某一条用 update_create_plan 后停。宿主会按偏好自动开始做，不要 ask_user 问要不要开始。'
}

export type IdeaCardWrite =
  | { action: 'upsert'; id: string; message: ChatMessage }
  | { action: 'append'; message: ChatMessage }

/** Always upsert the latest completed idea card. Never last-visible-row. */
export function planIdeaCardWrite(
  messages: readonly ChatMessage[],
  title: string,
  goal: string,
): IdeaCardWrite {
  const content = buildIdeaCardText(title, goal)
  const latest = latestCompletedIdea(messages)
  if (latest) {
    return {
      action: 'upsert',
      id: latest.id,
      message: { ...latest, content },
    }
  }
  return { action: 'append', message: createImResult('idea', content) }
}

export function applyIdeaCardWrite(
  messages: readonly ChatMessage[],
  title: string,
  goal: string,
): ChatMessage[] {
  const planned = planIdeaCardWrite(messages, title, goal)
  if (planned.action === 'upsert') {
    return messages.map((row) =>
      row.id === planned.id ? planned.message : row,
    )
  }
  return [...messages, planned.message]
}

export function buildIdeaDiscussHint(
  ideaContent: string,
  locale: 'zh-CN' | 'en',
): string {
  const title = ideaTitleFromCard(ideaContent)
  const goal = ideaGoalFromCard(ideaContent)
  if (locale === 'en') {
    return [
      'Current idea (still discussing — do not write files):',
      title,
      goal,
      'Revise with update_idea. To build this idea, write plans/1.md (or update_create_plan with two checkable steps). When that plan is usable, stop — the host starts making from your preference. Do not ask_user whether to start. Do not write app files first. For a brand-new idea, suggest_idea.',
    ]
      .filter(Boolean)
      .join('\n')
  }
  return [
    '当前想法（还在讨论，不要写文件）：',
    title,
    goal,
    '改想法用 update_idea。要做这条就先写计划（plans/1.md 或 update_create_plan，至少两条能勾步骤）。计划可勾后停下，由宿主按偏好自动开始做；不要 ask_user 问要不要开始，不要先写应用文件。adopt_idea 不能代替发出需求。换一条全新想法才 suggest_idea。',
  ]
    .filter(Boolean)
    .join('\n')
}

export const IDEA_DISCUSS_HINT_HEAD_ZH = '当前想法（还在讨论，不要写文件）：'
/** In-flight chats may still start with the previous wording. */
const IDEA_DISCUSS_HINT_HEAD_ZH_LEGACY = '当前点子（还在讨论，不要写文件）：'
export const IDEA_DISCUSS_HINT_HEAD_EN =
  'Current idea (still discussing — do not write files):'

export function isIdeaDiscussHint(content: string): boolean {
  const text = content.trim()
  return (
    text.startsWith(IDEA_DISCUSS_HINT_HEAD_ZH) ||
    text.startsWith(IDEA_DISCUSS_HINT_HEAD_ZH_LEGACY) ||
    text.startsWith(IDEA_DISCUSS_HINT_HEAD_EN)
  )
}

/** Append the discuss hint so the following current user turn sits after it. */
export function appendIdeaDiscussHint<T extends { role: string; content: unknown }>(
  messages: T[],
  hint: string,
): T[] {
  const block = hint.trim()
  if (!block) return messages
  const without = messages.filter(
    (row) => !(typeof row.content === 'string' && isIdeaDiscussHint(row.content)),
  )
  return [...without, { role: 'user', content: block } as T]
}

export function planAdoptIdeaPersist(opts: {
  ideaContent: string
  locale: 'zh-CN' | 'en'
}): ChatMessage {
  const title = ideaTitleFromCard(opts.ideaContent)
  return createChoiceMessage({
    content: formatUseIdeaTranscript(
      opts.locale === 'en' ? 'Start making' : '开始制作',
      title,
      opts.locale,
    ),
    source: 'idea',
  })
}

export function suggestIdeaBlockedByPlanMessage(
  locale: 'zh-CN' | 'en',
): string {
  return locale === 'en'
    ? 'A plan already exists. Change the existing idea, plan, and files (update_create_plan / edit_file). Do not suggest_idea.'
    : '已经有计划。请改现有点子、计划和文件（update_create_plan / edit_file）。不要 suggest_idea。'
}
