import type {
  AppFileMap,
  AppIcon,
  ChatMessage,
  PreferredOrientation,
} from '../../types.ts'
import { clipSeedAppName, clipRequestName, needsCreationName } from '../agent/tools/firstWriteReveal.ts'
import { newId } from '../id.ts'
import type { CreatePlan, CreatePlanSeedInput } from './createPlanTypes.ts'
import { MAX_GOAL, createPlanRegionGroups } from './createPlanTypes.ts'
import {
  sanitizeCreatePlanText,
  clip,
  stripCardPrefixes,
  stripAdoptPrefix,
  stripMakePrefWords,
  createPlanGoalAddsInfo,
} from './createPlanText.ts'
import {
  hasUsableCreatePlan,
  isCreatePlanConfirmed,
  isCreateExecuteRequested,
  mergePreservedCreatePlan,
  createPlanCardLines,
  markCreatePlanConfirmed,
} from './createPlanState.ts'
import { isCreatePlanEditionSealed, parseCreatePlanIconHex } from './createPlanIdentity.ts'
import { formatCreatePlanCard, isCreatePlanMessage } from './createPlanHints.ts'
import { openNextCreatePlanEdition } from './createPlanReceipts.ts'
import { persistCreatePlanFile } from './planSync.ts'

export function seedCreatePlan(input: CreatePlanSeedInput): CreatePlan | null {
  const recap = clip(
    stripMakePrefWords(
      stripAdoptPrefix(sanitizeCreatePlanText(input.recap || '')),
    ),
    MAX_GOAL,
  )
  const rawFirstLine = String(input.text || '').split(/\n/)[0] || ''
  const firstLine = stripMakePrefWords(
    stripAdoptPrefix(stripCardPrefixes(sanitizeCreatePlanText(rawFirstLine))),
  )
  const text = stripMakePrefWords(
    stripAdoptPrefix(stripCardPrefixes(sanitizeCreatePlanText(input.text || ''))),
  )
  const source = text || recap
  if (!source) return null
  const nameSeed = firstLine || source
  const afterColon = nameSeed.split(/[:：]/).pop()?.trim() || nameSeed
  const firstSent = afterColon.split(/[。.!！？?]/)[0]?.trim() || afterColon
  const name = clipSeedAppName(firstSent) || clipSeedAppName(source)
  const goal = clip(firstSent, MAX_GOAL) || name
  if (!goal) return null
  const now = Date.now()
  return {
    goal,
    items: [],
    ...(name ? { name } : {}),
    edition: 1,
    previewStatus: 'todo',
    revision: 1,
    updatedAt: now,
    seenRevision: 1,
    submittedRevision: 1,
  }
}

function hostSeedAppName(input: CreatePlanSeedInput): string {
  const plan = seedCreatePlan(input)
  if (plan?.name) return plan.name
  const raw = String(input.text || input.recap || '').trim()
  const firstClause = raw.split(/[，,、；;\n]/)[0]?.trim() || raw
  return (
    clipRequestName(firstClause) ||
    clipRequestName(plan?.goal || '') ||
    ''
  )
}

/**
 * Host start / adopt: stamp app.name only. Never write an empty checklist into
 * createPlan — that is not a plan document.
 */
export function seedCreatePlanOnApp<
  T extends { createPlan?: CreatePlan; messages?: ChatMessage[]; name?: string; nameIsAutomatic?: boolean },
>(app: T, input: CreatePlanSeedInput): T {
  if (app.createPlan) return app
  const label = hostSeedAppName(input)
  if (!label) return app
  const currentName = (app.name || '').trim()
  if (!needsCreationName(app)) return app
  if (currentName === label) return app
  return { ...app, name: label }
}

/** Typed create send on an empty starter enters execute. Idea discussion does not. */
export function shouldBeginCreateMakingOnSend(opts: {
  emptyStarter: boolean
  createPlan?: CreatePlan | null
  ideaDiscussActive?: boolean
  asIdea?: boolean
  asModify?: boolean
}): boolean {
  if (!opts.emptyStarter || opts.asIdea || opts.asModify) return false
  if (opts.ideaDiscussActive) return false
  if (isCreatePlanConfirmed(opts.createPlan) || isCreateExecuteRequested(opts.createPlan)) {
    return false
  }
  return true
}

/**
 * Sealed plan + explicit modify send → blank next edition before the agent run.
 * Do not open on every agent turn for a built app (Q&A would wipe the sealed
 * checklist). Typed remakes still open via markMutated on the first app write.
 */
export function shouldOpenNextCreatePlanEditionOnModifySend(opts: {
  asModify?: boolean
  createPlan?: CreatePlan | null
}): boolean {
  if (!isCreatePlanEditionSealed(opts.createPlan)) return false
  return Boolean(opts.asModify)
}

export function openNextSealedCreatePlanOnApp<
  T extends { files?: AppFileMap; createPlan?: CreatePlan },
>(app: T): T {
  const plan = app.createPlan
  if (!plan || !isCreatePlanEditionSealed(plan)) return app
  const next = openNextCreatePlanEdition(plan)
  if (next === plan) return app
  const files = persistCreatePlanFile(app.files || {}, next, plan)
  return { ...app, files, createPlan: next }
}

/** Stamp a name if needed, then confirm when the plan is already usable. */
export function beginCreateMakingOnApp<
  T extends {
    createPlan?: CreatePlan
    name: string
    description?: string
    icon?: AppIcon | null
    preferredOrientation?: PreferredOrientation
  },
>(app: T, text: string, at = Date.now()): T {
  const named = app.createPlan ? app : seedCreatePlanOnApp(app, { text })
  return confirmCreatePlanOnApp(named, at)
}

/**
 * 「就用这个」writes a plan for this idea. Confirm / 开始制作 enter execute.
 * An idea card is not a start-making chip.
 */
export function shouldHostMakeCreatePlan(opts: {
  ideaContent?: string
  alreadyConfirmed?: boolean
  alreadyExecuting?: boolean
  adoptIdea?: boolean
}): boolean {
  if (opts.alreadyConfirmed || opts.alreadyExecuting) return true
  if (opts.adoptIdea) return false
  return !opts.ideaContent?.trim()
}

/** Adopt an idea: clear an unconfirmed plan; stamp name only (no thin createPlan). */
export function seedOrRefreshUnconfirmedPlanFromIdea<
  T extends { createPlan?: CreatePlan; messages?: ChatMessage[]; name?: string; nameIsAutomatic?: boolean },
>(app: T, ideaContent: string): T {
  const current = app.createPlan
  if (
    current &&
    (isCreatePlanConfirmed(current) || isCreateExecuteRequested(current))
  ) {
    return app
  }
  let next: T = current ? { ...app, createPlan: undefined } : app
  const label = hostSeedAppName({ text: ideaContent })
  if (
    label &&
    ((current && next.nameIsAutomatic !== false) || needsCreationName(next))
  ) {
    next = { ...next, name: label }
  }
  return next
}

export function applyCreatePlanIdentityToApp<
  T extends {
    name: string
    nameIsAutomatic?: boolean
    description?: string
    icon?: AppIcon | null
  },
>(app: T, plan: CreatePlan | null | undefined): T {
  if (!plan) return app
  let next = app
  if (next.nameIsAutomatic !== false && plan.name && plan.name !== next.name) next = { ...next, name: plan.name }
  if (
    plan.description !== undefined &&
    plan.description !== (next.description || '')
  ) {
    next = { ...next, description: plan.description }
  }
  const nextIcon = plan.icon
  if (nextIcon?.id) {
    const sameId = nextIcon.id === next.icon?.id
    const sameColor = (nextIcon.color || '') === (next.icon?.color || '')
    const sameBackground =
      (nextIcon.background || '') === (next.icon?.background || '')
    if (!sameId || !sameColor || !sameBackground) {
      next = {
        ...next,
        icon: {
          kind: 'catalog',
          id: nextIcon.id,
          ...(parseCreatePlanIconHex(nextIcon.color) ? { color: nextIcon.color } : {}),
          ...(parseCreatePlanIconHex(nextIcon.background)
            ? { background: nextIcon.background }
            : {}),
        },
      }
    }
  }
  return next
}

export function applyCreatePrefOrientationOnApp<
  T extends { preferredOrientation?: PreferredOrientation },
>(app: T, orientation: unknown): T {
  if (orientation !== 'portrait' && orientation !== 'landscape') return app
  if (app.preferredOrientation === orientation) return app
  return { ...app, preferredOrientation: orientation }
}

export function confirmCreatePlanOnApp<
  T extends {
    createPlan?: CreatePlan
    name: string
    description?: string
    icon?: AppIcon | null
    preferredOrientation?: PreferredOrientation
  },
>(app: T, at = Date.now()): T {
  const plan = app.createPlan
  if (!plan) return app
  if (!hasUsableCreatePlan(plan)) return app
  const marked = markCreatePlanConfirmed(plan, at)
  const withPlan = applyCreatePlanOnApp(app, marked)
  return stampAppUpdatedAt(applyCreatePlanIdentityToApp(withPlan, marked), at)
}

function stampAppUpdatedAt<T>(app: T, at: number): T {
  if (!app || typeof app !== 'object') return app
  const rec = app as T & { updatedAt?: number }
  if (typeof rec.updatedAt !== 'number' || rec.updatedAt >= at) return app
  return { ...app, updatedAt: at }
}

export function createPlanSubmitPending(
  plan: CreatePlan | null | undefined,
): boolean {
  if (!hasUsableCreatePlan(plan) || !plan) return false
  return (plan.submittedRevision ?? plan.revision) < plan.revision
}

export function markCreatePlanSubmitted(plan: CreatePlan): CreatePlan {
  if ((plan.submittedRevision ?? 0) >= plan.revision) return plan
  return { ...plan, submittedRevision: plan.revision }
}

function formatCreatePlanStructureLines(plan: CreatePlan): string[] {
  const groups = createPlanRegionGroups(plan)
  const structure = groups.map((group) => ({
    id: group.id,
    title: group.title,
    items: group.items.map((row) => ({
      id: row.id,
      label: row.label,
      status: row.status,
      ...(row.skipReason ? { skipReason: row.skipReason } : {}),
      ...(row.needs?.length
        ? {
            needs: row.needs.map((need) => ({
              label: need.label,
              kind: need.kind,
              ...(need.opinions?.length
                ? { opinions: need.opinions.map((op) => op.label) }
                : {}),
            })),
          }
        : {}),
      ...(row.opinions?.length
        ? { opinions: row.opinions.map((op) => op.label) }
        : {}),
    })),
    ...(group.opinions?.length
      ? { opinions: group.opinions.map((op) => op.label) }
      : {}),
  }))
  const lines = [`分组：${JSON.stringify(structure)}`]
  if (plan.opinions?.length) {
    lines.push(`应用信息意见：${JSON.stringify(plan.opinions.map((op) => op.label))}`)
  }
  return lines
}

export function formatCreatePlanSubmitPrompt(
  plan: CreatePlan | null | undefined,
): string {
  if (!hasUsableCreatePlan(plan) || !plan) return ''
  const cardLines = createPlanCardLines(plan)
  const showGoal = createPlanGoalAddsInfo(plan.goal, cardLines)
  const lines = [
    '用户改了这版要有的清单，请按这份做，不要沿用改前的项。',
    ...(showGoal ? [`目标：${plan.goal}`] : []),
    ...formatCreatePlanStructureLines(plan),
  ]
  if (plan.name) lines.push(`名称：${plan.name}`)
  if (plan.description) lines.push(`简介：${plan.description}`)
  if (plan.icon?.id) {
    const color = parseCreatePlanIconHex(plan.icon.color)
    const background = parseCreatePlanIconHex(plan.icon.background)
    lines.push(
      color && background
        ? `图标：${plan.icon.id} ${color} / ${background}`
        : `图标：${plan.icon.id}`,
    )
  }
  if (plan.outOfScope?.length) {
    lines.push(`这一版先不做：${plan.outOfScope.join('、')}`)
  }
  return lines.join('\n')
}

export function formatCreatePlanWriteFirstPrompt(
  plan: CreatePlan | null | undefined,
): string {
  const goal = plan?.goal?.trim() || ''
  const goalLine = goal ? `目标：${goal}` : ''
  return [
    '先写出任务计划（plans/1.md 或 update_create_plan），用户发出明确需求后立刻开始做。',
    goalLine,
  ]
    .filter(Boolean)
    .join('\n')
}

export function formatCreatePlanStartPrompt(
  plan: CreatePlan | null | undefined,
): string {
  if (!plan || !hasUsableCreatePlan(plan)) {
    const goal = plan?.goal?.trim() || ''
    const goalLine = goal ? `目标：${goal}` : ''
    return [
      '用户要开始做，但任务计划还不能勾。',
      goalLine,
      '先写 plans/1.md（或 update_create_plan）至少两条能勾的步骤，加上名称/图标，然后停下。宿主接着发出开工提示，不要再写第二份计划。不要 ask_user 问要不要开始。先不要写应用文件。',
    ]
      .filter(Boolean)
      .join('\n')
  }
  const cardLines = createPlanCardLines(plan)
  const showGoal = createPlanGoalAddsInfo(plan.goal, cardLines)
  const lines = [
    '按这份计划开始做。',
    '用户已经发出需求。立刻写应用文件，不要 ask_user 再确认计划或问要不要开始。',
    ...(showGoal ? [`目标：${plan.goal}`] : []),
    ...formatCreatePlanStructureLines(plan),
  ]
  if (plan.name) lines.push(`名称：${plan.name}`)
  if (plan.description) lines.push(`简介：${plan.description}`)
  if (plan.icon?.id) {
    const color = parseCreatePlanIconHex(plan.icon.color)
    const background = parseCreatePlanIconHex(plan.icon.background)
    lines.push(
      color && background
        ? `图标：${plan.icon.id} ${color} / ${background}`
        : `图标：${plan.icon.id}`,
    )
  }
  if (plan.outOfScope?.length) {
    lines.push(`这一版先不做：${plan.outOfScope.join('、')}`)
  }
  lines.push('按工作区 plans 里当前任务计划正文做，不要把占位改成计划。')
  return lines.join('\n')
}

export function createPlanIdentityBlockMessage(
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  return locale === 'en'
    ? 'App name, description, and icon belong on the plan. Call update_create_plan. Do not use set_meta or set_icon for them.'
    : '应用名称、简介和图标写在计划上。请用 update_create_plan，不要用 set_meta 或 set_icon 改这些。'
}

export function formatCreatePlanSubmitLog(
  plan: CreatePlan | null | undefined,
  summary: string,
): string {
  const line = summary.trim()
  const body = formatCreatePlanCard(plan)
  if (!body) return line
  if (!line) return body
  return `${body}\n${line}`
}

export function appendCreatePlanSubmitLog(
  messages: readonly ChatMessage[],
  plan: CreatePlan | null | undefined,
  summary: string,
): ChatMessage[] {
  const content = formatCreatePlanSubmitLog(plan, summary)
  if (!content) return messages as ChatMessage[]
  return [
    ...messages,
    {
      id: newId('msg'),
      role: 'system',
      content,
      createdAt: Date.now(),
      kind: 'status',
    },
  ]
}

export function applyCreatePlanSubmitOnApp<
  T extends { createPlan?: CreatePlan; messages?: ChatMessage[] },
>(app: T, summary: string): T {
  const plan = app.createPlan
  if (!plan || !createPlanSubmitPending(plan)) return app
  const marked = markCreatePlanSubmitted(plan)
  const withPlan = applyCreatePlanOnApp(app, marked)
  const messages = appendCreatePlanSubmitLog(
    withPlan.messages ?? [],
    marked,
    summary,
  )
  if (
    marked === app.createPlan &&
    messages === app.messages
  ) {
    return app
  }
  return { ...withPlan, createPlan: marked, messages }
}

export function upsertCreatePlanMessage(
  messages: readonly ChatMessage[],
  plan: CreatePlan | null | undefined,
): ChatMessage[] {
  const idx = messages.findIndex((row) => isCreatePlanMessage(row))
  if (!hasUsableCreatePlan(plan) || !plan) {
    if (idx < 0) return messages as ChatMessage[]
    return messages.filter((_, i) => i !== idx)
  }
  const content = formatCreatePlanCard(plan)
  if (idx >= 0) {
    const cur = messages[idx]
    if (cur.content === content) return messages as ChatMessage[]
    const next = messages.slice()
    next[idx] = { ...cur, role: 'system', kind: 'plan', content }
    return next
  }
  return [
    ...messages,
    {
      id: newId('msg'),
      role: 'system',
      content,
      createdAt: Date.now(),
      kind: 'plan',
    },
  ]
}

export function applyCreatePlanOnApp<
  T extends { createPlan?: CreatePlan; messages?: ChatMessage[] },
>(app: T, plan: CreatePlan | null | undefined): T {
  // Missing / null = no update (never clear a usable checklist via omission).
  if (!plan) return app
  if (plan === app.createPlan) return app
  const next = mergePreservedCreatePlan(app.createPlan, plan)
  if (!next || next === app.createPlan) return app
  return { ...app, createPlan: next }
}
