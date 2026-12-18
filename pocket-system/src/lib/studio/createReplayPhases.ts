import type { AgentRunResult } from '../agent/kernel/types.ts'
import type { AppFileMap } from '../../types'
import type {
  CreateReplayFixture,
  CreateReplayToolPhase,
  CreateReplayCompletion,
  CreateReplayPhase,
} from './createReplay.ts'
import { createMakePhase, hasUsableCreatePlan, type CreatePlan } from './createPlan.ts'
import { isEmptyStarterApp } from './emptyStarter.ts'
import {
  CREATE_FILL_ITERATE_INSTRUCTION_ZH,
  CREATE_FILL_ITERATE_INSTRUCTION_EN,
} from './createNoteQueue.ts'
import { stripUserVisibleLangLine } from '../agent/userVisibleLang.ts'

const FILL_ITERATE_INSTRUCTION = CREATE_FILL_ITERATE_INSTRUCTION_ZH

export function assertBuildPhase(
  files: AppFileMap,
  result: AgentRunResult,
): void {
  const html = files['index.html'] || ''
  const js = files['main.js'] || ''
  if (!html.includes('记花销')) {
    throw new Error('build missing title 记花销')
  }
  if (!html.includes('还没有记录')) {
    throw new Error('build missing empty state')
  }
  if (!/localStorage/.test(js)) {
    throw new Error('build main.js missing localStorage')
  }
  if (!/pocket\.expense/.test(js)) {
    throw new Error('build main.js missing storage prefix')
  }
  if (!/unshift|push/.test(js)) {
    throw new Error('build main.js missing add-row')
  }
  if (result.endReason === 'awaiting_user') {
    throw new Error('build must finish without pausing for feedback')
  }
}

export function assertLayoutPhase(
  files: AppFileMap,
  result: AgentRunResult,
): void {
  assertBuildPhase(files, result)
}

export function assertLayoutIteratePhase(
  files: AppFileMap,
  result: AgentRunResult,
): void {
  assertBuildPhase(files, result)
  const css = files['styles.css'] || ''
  if (!css.includes('1.75rem')) {
    throw new Error('plan iterate missing larger title size')
  }
}

export function assertFillPhase(files: AppFileMap, result: AgentRunResult): void {
  assertBuildPhase(files, result)
}

export function assertFillIteratePhase(
  files: AppFileMap,
  result: AgentRunResult,
): void {
  assertBuildPhase(files, result)
  const css = files['styles.css'] || ''
  if (!css.includes('1.65rem')) {
    throw new Error('fill iterate missing larger sum size')
  }
}

function messageText(content: unknown): string {
  return typeof content === 'string' ? content : JSON.stringify(content ?? null)
}

function hasWorkspaceHintMarker(text: string): boolean {
  return REPLAY_WORKSPACE_HINT_MARKERS.some((marker) => text.includes(marker))
}

/**
 * Current run's opening user prompt.
 * Mid-run loop nudges (length-continue, finish-nudge, empty-write reminder) are
 * appended as `role: 'user'` without a workspace hint block; skip them so the
 * replay phase stays locked to the run's real user prompt.
 */
export function lastUserContent(
  messages: ReadonlyArray<{ role?: string; content?: unknown }> | undefined,
): string {
  const users = (messages ?? [])
    .filter((row) => row.role === 'user')
    .map((row) => messageText(row.content))
  for (let i = users.length - 1; i >= 0; i -= 1) {
    if (hasWorkspaceHintMarker(users[i])) return users[i]
  }
  return users[users.length - 1] ?? 'null'
}

/**
 * True when the request opens a new user turn (its last message is the user's),
 * as opposed to a tool-result continuation inside the same run. A chained run
 * can repeat the previous prompt verbatim, so the content fingerprint alone
 * cannot tell the two apart.
 */
export function requestOpensUserTurn(
  messages: ReadonlyArray<{ role?: string }> | undefined,
): boolean {
  return messages?.at(-1)?.role === 'user'
}

export function userMessageFingerprint(
  messages: ReadonlyArray<{ role?: string; content?: unknown }> | undefined,
): string {
  return lastUserContent(messages)
}

const REPLAY_WORKSPACE_HINT_MARKERS = [
  '【工作区提示】',
  '[Workspace]',
  '【独立网页】',
  '[Skin workspace]',
  '【皮肤工作区】',
  '【场景工作区】',
  '[Scene workspace]',
]

/** User turn only — workHint / locale suffix must not pick the tool phase. */
export function replayUserIntent(userContent: string): string {
  let cut = stripUserVisibleLangLine(userContent)
  for (const marker of REPLAY_WORKSPACE_HINT_MARKERS) {
    const idx = cut.indexOf(marker)
    if (idx >= 0) cut = cut.slice(0, idx)
  }
  return cut.trim()
}

/** Host autofix injects this; must not consume plan/layout fixture turns. */
export function isCreateReplayAutofixUserPrompt(userContent: string): boolean {
  const intent = replayUserIntent(userContent)
  return (
    intent.includes('预览运行出错') ||
    intent.includes('Preview crashed') ||
    /edit_file\s*\/\s*write_file/.test(intent)
  )
}

export function pickCreateReplayToolPhase(
  userContent: string,
): CreateReplayToolPhase {
  const intent = replayUserIntent(userContent)
  // Unusable-plan start prompt includes「先不要写应用文件」; that substring
  // must not steal layoutIterate (writes CSS on an empty app).
  if (
    intent.includes('任务计划还不能勾') ||
    intent.includes('先写 plans/1.md')
  ) {
    return 'plan'
  }
  if (
    intent.includes('按这份计划开始做') ||
    intent.includes('按改过的清单继续做') ||
    intent.includes('Start from this plan') ||
    intent.includes('Apply this plan')
  ) {
    return 'layout'
  }
  if (
    intent.includes(FILL_ITERATE_INSTRUCTION) ||
    intent.includes(CREATE_FILL_ITERATE_INSTRUCTION_EN) ||
    /合计大一点|Larger total/i.test(intent)
  ) {
    return 'fillIterate'
  }
  if (
    intent.includes('请按这些意见改') ||
    intent.includes('先不要') ||
    intent.includes('先做') ||
    intent.includes('标题大一点') ||
    intent.includes('用户改了这版要有的清单')
  ) {
    return 'layoutIterate'
  }
  return 'plan'
}

/** Layout / iterate replay must not run while the plan card is still waiting for host make. */
export function replayToolPhaseNeedsHostMakeFirst(
  files: AppFileMap,
  plan: CreatePlan | null | undefined,
  userContent: string,
): boolean {
  if (!isEmptyStarterApp(files)) return false
  if (!hasUsableCreatePlan(plan)) return false
  if (createMakePhase({ files, plan }) !== 'ready') return false
  return pickCreateReplayToolPhase(userContent) !== 'plan'
}

/** Plan replay on an empty starter must not read files that are not there yet. */
export function sanitizePlanPhaseForEmptyStarter(
  phase: CreateReplayPhase,
  files: AppFileMap,
): CreateReplayPhase {
  if (!isEmptyStarterApp(files)) return phase
  let changed = false
  const completions = phase.completions
    .map((completion) => {
      const tools = completion.tools.filter((tool) => {
        if (tool.name !== 'read_file') return true
        const path = tool.arguments?.path
        if (typeof path !== 'string' || !path.trim()) return true
        if (Object.prototype.hasOwnProperty.call(files, path)) return true
        changed = true
        return false
      })
      if (tools.length !== completion.tools.length) changed = true
      return { ...completion, tools }
    })
    .filter((completion) => {
      if (!completion.tools.length) {
        changed = true
        return false
      }
      return true
    })
  if (!changed) return phase
  return { completions }
}

export function phaseCompletions(
  fixture: CreateReplayFixture,
  phase: CreateReplayToolPhase,
): CreateReplayCompletion[] {
  return fixture[phase].completions
}

export function brainstormBoardJson(fixture: CreateReplayFixture): string {
  const board = fixture.noTools.brainstorm
  if (!board?.parts?.length || !board.mixes?.length) {
    throw new Error('create-replay: fixture missing noTools.brainstorm')
  }
  return JSON.stringify({ parts: board.parts, mixes: board.mixes })
}

export function brainstormIdeasJson(fixture: CreateReplayFixture): string {
  const board = fixture.noTools.brainstorm
  if (!board?.mixes?.length) {
    throw new Error('create-replay: fixture missing noTools.brainstorm mixes')
  }
  return JSON.stringify({
    ideas: board.mixes.map((row) => ({ mix: row.mix, idea: row.idea })),
  })
}

export function noToolsJson(fixture: CreateReplayFixture, phase: string, ideaIndex: number): string {
  if (phase === 'intent') return JSON.stringify(fixture.noTools.intent)
  if (phase === 'idea') {
    const ideas = fixture.noTools.ideas
    const next = ideas[Math.min(ideaIndex, Math.max(0, ideas.length - 1))]
    if (!next) throw new Error('create-replay: no idea in fixture')
    return JSON.stringify(next)
  }
  if (phase === 'brainstorm') return brainstormBoardJson(fixture)
  if (phase === 'brainstorm_mix' || phase === 'brainstorm_rewrite') {
    return brainstormIdeasJson(fixture)
  }
  return JSON.stringify(fixture.noTools.brief)
}

/**
 * generateLlmPickIdea uses CREATE_IDEA_SYSTEM (phase `idea`) but parses
 * `{ title, goal, mix }` with mix tokens from the user menu. Plain fixture
 * `{ title, goal }` fails that parser and leaves the idea spot empty.
 */
export function ideaJsonForLlmPick(
  fixture: CreateReplayFixture,
  ideaIndex: number,
  messages:
    | ReadonlyArray<{ role?: string; content?: unknown }>
    | undefined,
): string | null {
  const user = messages?.find((m) => m.role === 'user')
  const text = typeof user?.content === 'string' ? user.content : ''
  if (!text) return null
  const zhMenu = text.match(
    /候选方向词（只能从这里选，不要编新词）：([^\n]+)/,
  )
  const enMenu = text.match(
    /Candidate direction words \(pick only from this list; do not invent words\): ([^\n]+)/,
  )
  const menuLine = (zhMenu?.[1] || enMenu?.[1] || '').trim()
  if (!menuLine) return null
  const zh = Boolean(zhMenu)
  const menu = menuLine
    .split(zh ? '、' : ',')
    .map((row) => row.trim())
    .filter(Boolean)
  if (!menu.length) return null
  const zhAnchors = text.match(/固定方向词（必须出现在 mix 里）：([^\n]+)/)
  const enAnchors = text.match(
    /Fixed direction words \(must appear in mix\): ([^\n]+)/,
  )
  const anchorLine = (zhAnchors?.[1] || enAnchors?.[1] || '').trim()
  const anchors = anchorLine
    ? anchorLine
        .split(zhAnchors ? '、' : ',')
        .map((row) => row.trim())
        .filter((row) => menu.includes(row))
    : []
  const ideas = fixture.noTools.ideas
  const next = ideas[Math.min(ideaIndex, Math.max(0, ideas.length - 1))]
  if (!next) return null
  const bits = anchors.length
    ? anchors
    : menu.slice(0, Math.min(2, menu.length))
  if (!bits.length) return null
  return JSON.stringify({
    title: next.title,
    goal: next.goal,
    mix: bits.join('+'),
  })
}

export function isFixtureSource(
  source: CreateReplayFixture | CreateReplayCompletion[],
): source is CreateReplayFixture {
  return !Array.isArray(source)
}

