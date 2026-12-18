import type { ChatMessage } from '../../types.ts'
import { ideaAppActionKey } from '../createGuide/ideaAppActions.ts'
import type { CreatePlanInvokeAction } from '../createGuide/ideaAppActions.ts'
import type { CreatePlanHintScope, CreatePlan } from './createPlanTypes.ts'
import { createPlanGoalAddsInfo, collapseCreatePlanCardText } from './createPlanText.ts'
import {
  hasUsableCreatePlan,
  isCreatePlanConfirmed,
  isCreateExecuteRequested,
  isCreateExecuting,
  createPlanCardLines,
} from './createPlanState.ts'
import { APP_ICON_PAINT_PRESETS } from '../appIcons/paintPresets.ts'
import { createPlanEdition, isCreatePlanIconReady } from './createPlanIdentity.ts'
import { formatCreatePlanTickExample, formatCreatePlanItemsLine } from './createPlanReceipts.ts'

function mergeHintInvokeActions(
  plan: CreatePlan | null | undefined,
  scope?: CreatePlanHintScope,
): CreatePlanInvokeAction[] {
  const merged = new Map<string, CreatePlanInvokeAction>()
  for (const row of plan?.invokeActions ?? []) {
    merged.set(ideaAppActionKey(row.connectionId, row.name), row)
  }
  for (const row of scope?.invokeActions ?? []) {
    const key = ideaAppActionKey(row.connectionId, row.name)
    const prev = merged.get(key)
    merged.set(key, {
      connectionId: row.connectionId,
      name: row.name,
      label: row.label || prev?.label,
    })
  }
  return [...merged.values()]
}

function formatActionScopeHintLines(
  plan: CreatePlan | null | undefined,
  locale: 'zh-CN' | 'en',
  scope?: CreatePlanHintScope,
): string[] {
  const en = locale === 'en'
  const provide = Boolean(plan?.provideActions) || Boolean(scope?.provideActions)
  const invoke = mergeHintInvokeActions(plan, scope)
  const lines: string[] = []
  if (provide) {
    lines.push(
      en
        ? 'Callable is on. Keep a checkable item for exposing actions (set_meta quickActions) and pass provideActions:true.'
        : '已勾可供调用。计划里保留一条暴露动作的验收句（set_meta quickActions），并传 provideActions:true。',
    )
  }
  if (invoke.length) {
    const listed = invoke
      .map((row) => row.label || `${row.connectionId}.${row.name}`)
      .join(en ? '; ' : '；')
    lines.push(
      en
        ? `Invoke actions: ${listed}. Keep checkable items, pass invokeActions, and call sepzok.capability.invoke in app JS. set_meta requestedCapabilities alone is not done.`
        : `要调用的动作：${listed}。计划里写成验收句，传 invokeActions，应用 JS 里必须 sepzok.capability.invoke。只 set_meta requestedCapabilities 不算做完。`,
    )
  }
  const extra = scope?.actionHints?.trim()
  if (extra && invoke.every((row) => !row.label?.trim())) {
    lines.push(extra)
  }
  return lines
}

export function formatCreateIterateSteerHint(
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  return locale === 'en'
    ? 'The idea, plan, and files already exist. Steer them toward the purpose, capabilities, connections, and preferences in the user message. Do not call suggest_idea or replace the whole app.'
    : '点子、计划和代码已经有了。按用户消息里的用途、能力、联动、偏好改现有工作。不要 suggest_idea，不要整份推倒重来。'
}

function formatExecutingThinPlanHint(
  plan: CreatePlan,
  locale: 'zh-CN' | 'en',
  scope?: CreatePlanHintScope,
): string {
  const en = locale === 'en'
  const cardLines = createPlanCardLines(plan)
  const current = formatCreatePlanItemsLine(plan)
  const showGoal = createPlanGoalAddsInfo(plan.goal, cardLines)
  const edition = createPlanEdition(plan)
  const head = en
    ? showGoal
      ? `\n\nCurrent task plan is plans/${edition}.md. Goal: ${plan.goal}. Items: ${current}.`
      : `\n\nCurrent task plan is plans/${edition}.md. Items: ${current}.`
    : showGoal
      ? `\n\n当前任务计划是 plans/${edition}.md。目标：${plan.goal}。项：${current}。`
      : `\n\n当前任务计划是 plans/${edition}.md。项：${current}。`
  const follow = en
    ? 'The user asked to start, but checkable steps are missing. Write plans/1.md (or update_create_plan with at least two checkable steps plus name/icon), then stop. The host sends the making prompt next — do not write a second plan. Do not ask_user whether to start. Do not write app files yet.'
    : '用户要开始做，但还没有能勾的验收句。先写 plans/1.md（或 update_create_plan，至少两条能勾的步骤，加上名称/图标），然后停下。宿主接着发出开工提示，不要再写第二份计划。不要 ask_user 问要不要开始。先不要写应用文件。'
  const extra = formatActionScopeHintLines(plan, locale, scope)
  return extra.length ? `${head}\n${extra.join('\n')}\n${follow}` : `${head}\n${follow}`
}

export function formatCreatePlanHint(
  plan: CreatePlan | null | undefined,
  locale: 'zh-CN' | 'en' = 'zh-CN',
  scope?: CreatePlanHintScope,
): string {
  const en = locale === 'en'
  if (!hasUsableCreatePlan(plan) || !plan) {
    if (plan && isCreateExecuting(plan)) {
      return formatExecutingThinPlanHint(plan, locale, scope)
    }
    const paint = APP_ICON_PAINT_PRESETS[0]!
    const exampleIcon = `"icon":{"id":"wallet","color":"${paint.color}","background":"${paint.background}"}`
    const lead = en
      ? `\n\nThe user-visible task plan is not written yet. Write plans/1.md (or call update_create_plan with at least two checkable steps plus name/icon). Every app needs a catalog icon with color and background from list_icons paintPresets. Do not write app files until the user sends a making request. Example {"plan":["log an expense","show the total"],"name":"Expenses",${exampleIcon}}.`
      : `\n\n用户可见任务计划尚未写下。先写 plans/1.md（或 update_create_plan，至少两条能勾的步骤，加上名称/图标）。每个应用都要有目录图标，并设好图标颜色和背景色（先 list_icons 看 paintPresets）。用户发出要做的需求后再写应用文件。参数例 {"plan":["记一笔","看合计"],"name":"记花销",${exampleIcon}}。`
    const extra = formatActionScopeHintLines(plan, locale, scope)
    return extra.length ? `${lead}\n${extra.join('\n')}` : lead
  }
  const cardLines = createPlanCardLines(plan)
  const current = formatCreatePlanItemsLine(plan)
  const showGoal = createPlanGoalAddsInfo(plan.goal, cardLines)
  const edition = createPlanEdition(plan)
  const nameNote = plan.name
    ? en
      ? `Name ${plan.name} is set — do not set it again unless the user wants a change.`
      : `名称「${plan.name}」已有，用户要改再设。`
    : ''
  const iconNote = isCreatePlanIconReady(plan.icon)
    ? en
      ? `Icon ${plan.icon?.id} is set — do not set it again unless the user wants a change.`
      : `图标 ${plan.icon?.id} 已有，用户要改再设。`
    : en
      ? 'Every app needs a catalog icon with color (#rrggbb) and background (#rrggbb). Set update_create_plan.icon; do not skip.'
      : '每个应用都要有目录图标，并设好图标颜色和背景色（均为 #rrggbb）。请用 update_create_plan.icon，不要跳过。'
  const lines = [
    en
      ? showGoal
        ? `\n\nCurrent task plan is plans/${edition}.md. Goal: ${plan.goal}. Items: ${current}.`
        : `\n\nCurrent task plan is plans/${edition}.md. Items: ${current}.`
      : showGoal
        ? `\n\n当前任务计划是 plans/${edition}.md。目标：${plan.goal}。项：${current}。`
        : `\n\n当前任务计划是 plans/${edition}.md。项：${current}。`,
  ]
  if (nameNote) lines.push(nameNote)
  if (iconNote) lines.push(iconNote)
  lines.push(...formatActionScopeHintLines(plan, locale, scope))
  lines.push(formatCreateIterateSteerHint(locale))
  if (plan.outOfScope?.length) {
    lines.push(
      en
        ? `Not in this version: ${plan.outOfScope.join(', ')}`
        : `这一版先不做：${plan.outOfScope.join('、')}`,
    )
  }
  if (!isCreatePlanConfirmed(plan) && !isCreateExecuteRequested(plan)) {
    lines.push(
      en
        ? 'This plan is not confirmed. If the user comments on an item, call update_create_plan for that id and stop. Do not write app files. Do not ask_user whether to start — the host starts making from your preference. Do not ask on a discussion turn.'
        : '计划还没确定。用户在改某一条：用 update_create_plan 改那一条（按 id），然后停，不要写应用文件。不要 ask_user 问要不要开始，宿主会按偏好自动开始做。还在讨论时不要主动问。',
    )
    return lines.join('\n')
  }
  const example = formatCreatePlanTickExample(plan, locale)
  if (example) lines.push(example)
  lines.push(
    en
      ? 'Tick by id, or by the same label if you do not have the id: {"items":[{"label":"Log an entry","status":"done"}]}. After writing files, tick done or skipped as you go (skipped needs skipReason). Finish is blocked while items are still todo/doing. Use update_create_plan; do not call update_task_brief as a second plan.'
      : '按 id 勾，不知道 id 就用同一句原文：{"items":[{"label":"记一笔","status":"done"}]}。写过文件后做成一条就勾完成，做不到勾跳过并写 skipReason；预览由 check_preview 勾。todo/doing 未关不能 finish。只用 update_create_plan，不要另写一份任务计划。',
  )
  return lines.join('\n')
}

export function createPlanItemPrompt(
  action: 'drop' | 'focus',
  label: string,
): string {
  const name = label.trim()
  if (action === 'drop') return `先不要「${name}」`
  return `先做「${name}」`
}

export function formatCreatePlanCard(
  plan: CreatePlan | null | undefined,
  fallback?: string,
): string {
  const fromPlan = createPlanCardLines(plan).join('\n')
  if (fromPlan) return fromPlan
  return collapseCreatePlanCardText(fallback || '')
}

export function isCreatePlanMessage(
  message: Pick<ChatMessage, 'kind'> | null | undefined,
): boolean {
  return message?.kind === 'plan'
}
