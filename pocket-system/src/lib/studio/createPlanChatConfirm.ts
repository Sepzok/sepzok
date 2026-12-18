import type { AppFileMap } from '../../types.ts'
import { PVOX_FILE, voxelAppHasOverlay } from '../voxel/identity.ts'
import { filesWithoutPrefabStarterOverlay } from './emptyStarter.ts'
import { formatUseIdeaTranscript } from './createImIdeaCards.ts'
import type { CreatePlan } from './createPlanTypes.ts'
import { createMakePhase } from './createPlanState.ts'

export type CreatePlanChatConfirmCopy = {
  question: string
  start: string
  keep: string
}

export function createPlanChatConfirmAsk(
  locale: 'zh-CN' | 'en' = 'zh-CN',
  opts?: { hasPlan?: boolean },
): CreatePlanChatConfirmCopy {
  const hasPlan = opts?.hasPlan !== false
  if (locale === 'en') {
    return {
      question: hasPlan ? 'Start making from this plan?' : 'Start making now?',
      start: 'Start',
      keep: 'Keep editing',
    }
  }
  return {
    question: hasPlan ? '按这份计划开始做？' : '现在开始做？',
    start: '开始做',
    keep: '再改改',
  }
}

function foldCreatePlanChatConfirmText(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, '')
    .replace(/[。.!！?？,，]+$/g, '')
    .toLowerCase()
}

const CREATE_PLAN_CHAT_CONFIRM_INTENTS = [
  '确定',
  '可以了',
  '就这样',
  '按这份计划开始做',
  '按改过的清单继续做',
  '开始做',
  '开始制作',
  '按这个做',
  'confirm',
  'ok',
  'start',
  'start making',
  'use this',
  'start from this plan',
  'apply this plan',
].map(foldCreatePlanChatConfirmText)

/** Typed composer confirm. Plan-page Confirm and the idea-bar chip stay buttons. */
export function isCreatePlanChatConfirmIntent(text: string): boolean {
  const folded = foldCreatePlanChatConfirmText(text)
  if (!folded) return false
  return CREATE_PLAN_CHAT_CONFIRM_INTENTS.includes(folded)
}

export function isCreatePlanChatConfirmAsk(ask: {
  question?: string
  options?: string[]
} | null | undefined): boolean {
  const options = ask?.options
  if (Array.isArray(options) && options.length >= 2) {
    const folded = options.map((row) => foldCreatePlanChatConfirmText(row))
    const starts = [
      createPlanChatConfirmAsk('zh-CN').start,
      createPlanChatConfirmAsk('en').start,
    ].map(foldCreatePlanChatConfirmText)
    const keeps = [
      createPlanChatConfirmAsk('zh-CN').keep,
      createPlanChatConfirmAsk('en').keep,
    ].map(foldCreatePlanChatConfirmText)
    const hasStart = folded.some((row) => starts.includes(row))
    const hasKeep = folded.some((row) => keeps.includes(row))
    if (hasStart && hasKeep) return true
  }
  const q = ask?.question?.trim()
  if (!q) return false
  const questions = [
    createPlanChatConfirmAsk('zh-CN', { hasPlan: true }).question,
    createPlanChatConfirmAsk('zh-CN', { hasPlan: false }).question,
    createPlanChatConfirmAsk('en', { hasPlan: true }).question,
    createPlanChatConfirmAsk('en', { hasPlan: false }).question,
  ]
  return questions.includes(q)
}

export function resolveCreatePlanChatConfirmAskAnswer(
  ask: { question?: string; options?: string[] } | null | undefined,
  answer: string,
  _chipId?: string,
): 'start' | 'keep' | null {
  if (!isCreatePlanChatConfirmAsk(ask)) return null
  const folded = foldCreatePlanChatConfirmText(answer)
  if (!folded) return null
  const zh = createPlanChatConfirmAsk('zh-CN')
  const en = createPlanChatConfirmAsk('en')
  const starts = [zh.start, en.start, ...CREATE_PLAN_CHAT_CONFIRM_INTENTS]
  const keeps = [zh.keep, en.keep, '再改改', 'keepediting', 'not yet']
  if (starts.some((row) => foldCreatePlanChatConfirmText(row) === folded)) {
    return 'start'
  }
  if (keeps.some((row) => foldCreatePlanChatConfirmText(row) === folded)) {
    return 'keep'
  }
  return null
}

/** Visible transcript after Confirm — not the Agent start prompt. */
export function formatCreatePlanConfirmChoice(
  submitting: boolean,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  if (locale === 'en') return submitting ? 'Apply this plan' : 'Start from this plan'
  return submitting ? '按改过的清单继续做' : '按这份计划开始做'
}

export function formatCreatePlanWriteFirstChoice(
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  return locale === 'en' ? 'Write the task plan first' : '请先写出任务计划'
}

/** One user bubble for Confirm: adopt + write-plan / start-from-plan. */
export function formatCreatePlanConfirmTranscript(opts: {
  adoptTitle?: string
  usable: boolean
  submitting?: boolean
  executing?: boolean
  locale?: 'zh-CN' | 'en'
}): string {
  const locale = opts.locale ?? 'zh-CN'
  const choice = opts.usable
    ? formatCreatePlanConfirmChoice(Boolean(opts.submitting), locale)
    : opts.executing
      ? locale === 'en'
        ? 'Start making'
        : '开始做'
      : ''
  const title = opts.adoptTitle?.trim() ?? ''
  if (!title) return choice || (locale === 'en' ? 'Start making' : '开始做')
  const adopt = formatUseIdeaTranscript(
    locale === 'en' ? 'Start making' : '开始制作',
    title,
    locale,
  )
  return choice ? `${adopt}\n${choice}` : adopt
}

/** Empty starter, usable plan on the card, user has not tapped Confirm. */
export function waitingForCreatePlanConfirm(
  files: AppFileMap | null | undefined,
  plan: CreatePlan | null | undefined,
): boolean {
  return unconfirmedEmptyStarterFinishMessage(files, plan) != null
}

/** Empty-starter create: finish is not a substitute for Confirm. */
export function unconfirmedEmptyStarterFinishMessage(
  files: AppFileMap | null | undefined,
  plan: CreatePlan | null | undefined,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string | null {
  if (typeof files?.[PVOX_FILE] === 'string') return null
  if (
    voxelAppHasOverlay({
      files: filesWithoutPrefabStarterOverlay({ ...(files || {}) }),
    })
  ) {
    return null
  }
  if (createMakePhase({ files, plan }) !== 'ready') return null
  return locale === 'en'
    ? 'The plan is on the card. The user has not sent a making request yet. Do not finish by describing the plan in chat.'
    : '计划在卡片上。用户尚未发出要做的需求。不要把计划写在对话里当作完成。'
}
